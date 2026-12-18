const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { TextEncoder } = require('node:util');

const context = {
  window: {
    getActiveAccountUid: () => 'uid-test',
    getSyncOutboxStats: async () => ({ uid: 'uid-test', pending: 1, total: 1 }),
    getSyncBaseline: async () => ({ uid: 'uid-test', snapshot: { id: 'land-1', name: 'Base' }, remoteVersion: 'v7', remoteUpdatedAt: '2026-12-18T00:00:00.000Z', confirmedAt: '2026-12-18T00:00:01.000Z' })
  },
  TextEncoder,
  btoa: value => Buffer.from(value, 'binary').toString('base64')
};
vm.runInNewContext(fs.readFileSync('www/js/cloud-sync.js', 'utf8'), context);
const sync = context.window.ArkejaCloudSync;

test('validates an upsert for the active UID', () => {
  assert.equal(sync.validateChange({
    uid: 'uid-test', store: 'lands', recordId: 'land-1',
    operation: 'upsert', payload: { id: 'land-1', name: 'Lahan A' }
  }, 'uid-test'), true);
});

test('rejects a payload whose primary key differs from the outbox record ID', () => {
  assert.throws(() => sync.validateChange({
    uid: 'uid-test', store: 'lands', recordId: 'land-1',
    operation: 'upsert', payload: { id: 'land-2', name: 'Lahan A' }
  }, 'uid-test'), /ID payload tidak cocok/);
});

test('rejects a change belonging to another UID', () => {
  assert.throws(() => sync.validateChange({
    uid: 'uid-other', store: 'lands', recordId: 'land-1',
    operation: 'upsert', payload: { id: 'land-1' }
  }, 'uid-test'), /UID antrean tidak cocok/);
});

test('rejects internal and non-business stores', () => {
  assert.throws(() => sync.validateChange({
    uid: 'uid-test', store: 'sync_outbox', recordId: 'x',
    operation: 'delete', payload: null
  }, 'uid-test'), /Store tidak diizinkan/);
});

test('accepts a payload-free delete tombstone only', () => {
  assert.equal(sync.validateChange({
    uid: 'uid-test', store: 'lands', recordId: 'land-1',
    operation: 'delete', payload: null
  }, 'uid-test'), true);
  assert.throws(() => sync.validateChange({
    uid: 'uid-test', store: 'lands', recordId: 'land-1',
    operation: 'delete', payload: { id: 'land-1' }
  }, 'uid-test'), /tidak boleh membawa payload/);
});

test('rejects oversized records', () => {
  assert.throws(() => sync.validateChange({
    uid: 'uid-test', store: 'lands', recordId: 'land-1',
    operation: 'upsert', payload: { id: 'land-1', text: 'x'.repeat(910 * 1024) }
  }, 'uid-test'), /terlalu besar/);
});

test('document IDs are deterministic and URL-safe', () => {
  const id = sync.documentId('lands', 'lahan/01');
  assert.equal(id, sync.documentId('lands', 'lahan/01'));
  assert.match(id, /^[A-Za-z0-9_-]+$/);
});

test('audits a consistent multi-store dataset', () => {
  const result = sync.auditRelations({
    lands: [{ id: 'land-1' }],
    commodities: [{ id: 'crop-1' }],
    seasons: [{ id: 'season-1', landId: 'land-1', commodityId: 'crop-1' }],
    activities: [{ id: 'activity-1', seasonId: 'season-1' }]
  });
  assert.equal(result.valid, true);
  assert.equal(result.count, 0);
});

test('reports orphaned references without modifying the dataset', () => {
  const data = {
    lands: [{ id: 'land-1' }],
    seasons: [{ id: 'season-1', landId: 'missing-land' }],
    activities: [{ id: 'activity-1', seasonId: 'missing-season' }]
  };
  const before = JSON.stringify(data);
  const result = sync.auditRelations(data);
  assert.equal(result.valid, false);
  assert.equal(result.count, 2);
  assert.equal(JSON.stringify(data), before);
});

test('rejects duplicate IDs in a cloud dataset', () => {
  assert.throws(() => sync.auditRelations({
    lands: [{ id: 'land-1' }, { id: 'land-1' }]
  }), /ID ganda/);
});

test('three-way classifier identifies unchanged records', () => {
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', name: 'A' }, { id: 'x', name: 'A' }, { id: 'x', name: 'A' }
  )), JSON.stringify({ state: 'in_sync', action: 'no_op' }));
});

test('three-way classifier accepts a remote-only change', () => {
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', name: 'A' }, { id: 'x', name: 'A' }, { id: 'x', name: 'B' }
  )), JSON.stringify({ state: 'remote_only', action: 'apply_remote' }));
});

test('three-way classifier accepts a local-only change', () => {
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', name: 'A' }, { id: 'x', name: 'B' }, { id: 'x', name: 'A' }
  )), JSON.stringify({ state: 'local_only', action: 'upload_local' }));
});

test('three-way classifier never overwrites concurrent edits', () => {
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', name: 'A' }, { id: 'x', name: 'Local' }, { id: 'x', name: 'Cloud' }
  )), JSON.stringify({ state: 'concurrent_conflict', action: 'manual_resolution' }));
});

test('three-way classifier detects delete-versus-edit conflicts', () => {
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', name: 'A' }, null, { id: 'x', name: 'Edited in cloud' }
  )), JSON.stringify({ state: 'concurrent_conflict', action: 'manual_resolution' }));
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', name: 'A' }, null, null
  )), JSON.stringify({ state: 'in_sync', action: 'no_op' }));
});

test('three-way comparison ignores object property order', () => {
  assert.equal(JSON.stringify(sync.classifyConflict(
    { id: 'x', a: 1, b: 2 }, { b: 2, id: 'x', a: 1 }, { a: 1, b: 2, id: 'x' }
  )), JSON.stringify({ state: 'in_sync', action: 'no_op' }));
});

test('compares local and remote records with the persisted UID baseline', async () => {
  const result = await sync.compareWithBaseline(
    'lands', 'land-1',
    { id: 'land-1', name: 'Base' },
    { id: 'land-1', name: 'Changed in cloud' }
  );
  assert.equal(result.state, 'remote_only');
  assert.equal(result.action, 'apply_remote');
  assert.equal(result.baseline.remoteVersion, 'v7');
});

test('requires full reconciliation when no baseline exists', async () => {
  context.window.getSyncBaseline = async () => null;
  const result = await sync.compareWithBaseline('lands', 'new-land', null, { id: 'new-land' });
  assert.equal(result.state, 'baseline_missing');
  assert.equal(result.action, 'full_reconciliation_required');
});

test('rejects a persisted baseline owned by another UID', async () => {
  context.window.getSyncBaseline = async () => ({
    uid: 'uid-other', snapshot: { id: 'land-1' }, remoteVersion: 'v1'
  });
  await assert.rejects(
    sync.compareWithBaseline('lands', 'land-1', { id: 'land-1' }, { id: 'land-1' }),
    /UID tidak cocok/
  );
});

test('database schema contains internal baseline store and preserves v5 backups', () => {
  const database = fs.readFileSync('www/js/database.js', 'utf8');
  assert.match(database, /const DB_VERSION = 6;/);
  assert.match(database, /sync_baseline:\s*\{\s*keyPath:'id'/);
  assert.match(database, /supportedBackupSchemaVersions = \[3, 4, 5, DB_VERSION\]/);
  assert.match(database, /'sync_outbox','sync_sequence','sync_baseline'/);
});

test('cloud writes remain disabled', async () => {
  assert.equal(sync.enabled, false);
  const status = await sync.inspect();
  assert.equal(status.firestoreWritesEnabled, false);
  assert.equal(status.uid, 'uid-test');
});


test('initial reconciliation plans local-only and cloud-only records without mutation', () => {
  const result = sync.planInitialReconciliation({
    uid: 'uid-test',
    localData: { lands: [{ id: 'local-1', name: 'Lokal' }] },
    remoteData: { lands: [{ id: 'cloud-1', name: 'Cloud' }] },
    completeStores: ['lands']
  });
  assert.equal(result.dryRun, true);
  assert.equal(result.mutated, false);
  assert.equal(result.firestoreWritesEnabled, false);
  assert.equal(JSON.stringify(result.actions.filter(x => x.store === 'lands').map(x => [x.recordId, x.action]).sort()), JSON.stringify([['cloud-1', 'download_remote'], ['local-1', 'upload_local']]));
});

test('initial reconciliation treats identical records as no-op and changed same-ID records as conflict', () => {
  const result = sync.planInitialReconciliation({
    uid: 'uid-test',
    localData: { lands: [{ id: 'same', name: 'Same' }, { id: 'changed', name: 'Local' }] },
    remoteData: { lands: [{ id: 'same', name: 'Same' }, { id: 'changed', name: 'Cloud' }] },
    completeStores: ['lands']
  });
  const landActions = result.actions.filter(x => x.store === 'lands');
  assert.equal(landActions.find(x => x.recordId === 'same').action, 'no_op');
  assert.equal(landActions.find(x => x.recordId === 'changed').action, 'manual_resolution');
});

test('incomplete cloud snapshot never produces upload or download decisions', () => {
  const result = sync.planInitialReconciliation({
    uid: 'uid-test',
    localData: { lands: [{ id: 'local-1' }] },
    remoteData: { lands: [] },
    completeStores: []
  });
  assert.equal(result.actions.find(x => x.store === 'lands').action, 'wait_for_complete_snapshot');
  assert.equal(result.counts.upload_local, 0);
  assert.equal(result.counts.download_remote, 0);
});

test('initial reconciliation rejects another UID and duplicate IDs', () => {
  assert.throws(() => sync.planInitialReconciliation({
    uid: 'uid-other', localData: {}, remoteData: {}, completeStores: []
  }), /UID tidak cocok/);
  assert.throws(() => sync.planInitialReconciliation({
    uid: 'uid-test',
    localData: { lands: [{ id: 'dup' }, { id: 'dup' }] },
    remoteData: {}, completeStores: ['lands']
  }), /ID lokal ganda/);
});

test('remote tombstones are not mistaken for missing cloud records', () => {
  const result = sync.planInitialReconciliation({
    uid: 'uid-test',
    localData: { lands: [{ id: 'deleted' }] },
    remoteData: {},
    remoteTombstones: { lands: [{ uid: 'uid-test', store: 'lands', recordId: 'deleted' }] },
    completeStores: ['lands']
  });
  assert.equal(result.actions.find(x => x.store === 'lands' && x.recordId === 'deleted').action, 'manual_resolution');
});


test('database exposes an atomic, UID-guarded cloud apply path without outbox writes', () => {
  const database = fs.readFileSync('www/js/database.js', 'utf8');
  assert.match(database, /async function applyCloudRecordsSafely\(input=\{\}\)/);
  assert.match(database, /Penerapan cloud ditolak: UID tidak cocok/);
  assert.match(database, /isAccountDatabaseReady\(uid\)/);
  assert.match(database, /account_owner_uid/);
  assert.match(database, /baselinePending\.push/);
  assert.match(database, /baselinesWritten:baselinePending\.length/);
  assert.match(database, /db\.transaction\(names,'readwrite'\)/);
  assert.match(database, /Konflik data:/);
  assert.match(database, /auditBackupRelations\(\{data:merged\}\)/);
  assert.match(database, /baselineStore\.put\(/);
  assert.match(database, /window\.applyCloudRecordsSafely=applyCloudRecordsSafely/);
  const start = database.indexOf('async function applyCloudRecordsSafely');
  const end = database.indexOf('async function put(store, obj, options={})', start);
  const implementation = database.slice(start, end);
  assert.doesNotMatch(implementation, /enqueueSyncChangeInTransaction/);
  assert.match(implementation, /if\(existing\)/);
});

test('fresh account readiness is granted only for an empty, unclaimed legacy source and empty UID database', () => {
  const database = fs.readFileSync('www/js/database.js', 'utf8');
  assert.match(database, /async function markFreshAccountDatabaseReady\(uid\)/);
  assert.match(database, /preview\.totalRows!==0/);
  assert.match(database, /preview\.legacyPreferenceKeys\.length!==0/);
  assert.match(database, /preview\.hasLegacyDemoData/);
  assert.match(database, /preview\.sourceOwner \|\| preview\.claimedBy/);
  assert.match(database, /preview\.targetOwner!==value \|\| preview\.targetHasData/);
  assert.match(database, /reason:'no_legacy_data_required'/);
  assert.match(database, /await markFreshAccountDatabaseReady\(activeAccountUid\)/);
});


async function executeFreshReadiness(preview){
  const writes=[];
  const db={transaction(names,mode){
    assert.deepEqual(Array.from(names),['meta']);
    assert.equal(mode,'readwrite');
    const tx={objectStore(name){
      assert.equal(name,'meta');
      return {put(value){writes.push(value);}};
    }};
    setImmediate(()=>tx.oncomplete?.());
    return tx;
  }};
  const source=fs.readFileSync('www/js/database.js','utf8');
  const start=source.indexOf('async function markFreshAccountDatabaseReady(uid)');
  const end=source.indexOf('/**',start);
  assert.ok(start>=0&&end>start,'fresh readiness function exists');
  const sandbox={
    activeAccountUid:'uid-fresh',
    isAccountDatabaseReady:async()=>false,
    inspectLegacyAccountMigration:async()=>preview,
    openDB:async()=>db,
    Date
  };
  vm.runInNewContext(source.slice(start,end)+';this.run=markFreshAccountDatabaseReady;',sandbox);
  const result=await sandbox.run('uid-fresh');
  return {result,writes};
}

test('fresh account readiness writes verified metadata only for a truly empty legacy source', async () => {
  const preview={
    canMigrate:true,sourceOwner:null,claimedBy:null,totalRows:0,
    legacyPreferenceKeys:[],hasLegacyDemoData:false,unsupportedLegacyPreferenceKeys:[],
    targetOwner:'uid-fresh',targetHasData:false
  };
  const {result,writes}=await executeFreshReadiness(preview);
  assert.equal(result,true);
  assert.equal(writes.find(x=>x.key==='account_legacy_migration_verified')?.value,true);
  assert.equal(writes.find(x=>x.key==='legacy_migration_status')?.value?.reason,'no_legacy_data_required');
});

test('fresh account readiness refuses to bypass existing legacy data', async () => {
  const preview={
    canMigrate:true,sourceOwner:null,claimedBy:null,totalRows:2,
    legacyPreferenceKeys:[],hasLegacyDemoData:false,unsupportedLegacyPreferenceKeys:[],
    targetOwner:'uid-fresh',targetHasData:false
  };
  const {result,writes}=await executeFreshReadiness(preview);
  assert.equal(result,false);
  assert.equal(writes.length,0);
});


test('cloud outbox uploader is explicitly gated until emulator and multi-account security tests pass', async () => {
  await assert.rejects(sync.syncPendingChanges(), /Security Rules dan multi-akun belum lulus/);
});

test('cloud pagination reader rejects UID mismatch and incomplete cursor sequences', async () => {
  context.window.ArkejaGoogleAuthBridge = {
    getSyncIdentity: async () => ({ uid: 'uid-test' }),
    listSyncRecords: async () => ({ uid: 'uid-other', records: [], hasMore: false })
  };
  await assert.rejects(sync.readAllPages(), /UID tidak cocok/);
});

test('cloud pagination reader returns a complete snapshot only after the final page', async () => {
  const calls=[];
  context.window.ArkejaGoogleAuthBridge = {
    getSyncIdentity: async () => ({ uid: 'uid-test' }),
    listSyncRecords: async ({pageToken}) => {
      calls.push(pageToken);
      return pageToken
        ? {uid:'uid-test',records:[{store:'lands',recordId:'b',operation:'delete',payload:null,revision:2}],hasMore:false}
        : {uid:'uid-test',records:[{store:'lands',recordId:'a',operation:'upsert',payload:{id:'a'},revision:1}],hasMore:true,nextPageToken:'cursor-1'};
    }
  };
  const result=await sync.readAllPages(1);
  assert.equal(result.snapshotComplete,true);
  assert.equal(result.mutated,false);
  assert.equal(result.pages,2);
  assert.equal(result.records.length,2);
  assert.deepEqual(calls,[null,'cursor-1']);
});

test('auto sync scheduler is wired to startup, reconnect, auth, focus and visibility events', () => {
  const source=fs.readFileSync('www/js/cloud-sync.js','utf8');
  assert.match(source,/function startAutoSync\(\)/);
  assert.match(source,/addEventListener\('online'/);
  assert.match(source,/addEventListener\('arkeja:auth-state-changed'/);
  assert.match(source,/visibilitychange/);
  assert.match(source,/periodic-recovery/);
  assert.match(source,/status:'security_gate_closed'/);
});

test('revision conflicts are quarantined instead of retried as network failures', () => {
  const database=fs.readFileSync('www/js/database.js','utf8');
  assert.match(database,/async function markSyncChangeConflict\(/);
  assert.match(database,/row\.status='conflict'/);
  assert.match(database,/async function listSyncConflicts\(/);
  assert.match(database,/conflicts:rows\.filter\(x=>x\.status==='conflict'\)\.length/);
  const cloud=fs.readFileSync('www/js/cloud-sync.js','utf8');
  assert.match(cloud,/window\.markSyncChangeConflict\(change\.id,error,leaseToken/);
});

test('conflicted outbox records are excluded from automatic retry claims', () => {
  const database=fs.readFileSync('www/js/database.js','utf8');
  const start=database.indexOf('async function claimPendingSyncChanges');
  const end=database.indexOf('async function acknowledgeSyncChanges',start);
  const claim=database.slice(start,end);
  assert.match(claim,/x\.status==='pending'/);
  assert.doesNotMatch(claim,/x\.status==='conflict'/);
});


test('legacy migration backup snapshots the legacy DB, never the active UID database', () => {
  const database=fs.readFileSync('www/js/database.js','utf8');
  const start=database.indexOf('async function backupLegacyDatabaseAll()');
  const end=database.indexOf('async function backupAll()',start);
  assert.ok(start>=0&&end>start,'legacy backup helper exists');
  const helper=database.slice(start,end);
  assert.match(helper,/openNamedDatabase\(DB_NAME\)/);
  assert.match(helper,/readAllStoresFromDB\(legacy\)/);
  assert.doesNotMatch(helper,/openDB\(\)/);
  assert.match(helper,/backupDigestInput\(payload\)/);
  const settings=fs.readFileSync('www/js/settings.js','utf8');
  assert.match(settings,/const backup=await backupLegacyDatabaseAll\(\)/);
});

test('restore rejects dangling relations before opening or mutating the active database', () => {
  const database=fs.readFileSync('www/js/database.js','utf8');
  const start=database.indexOf('async function restoreAll(payload)');
  assert.ok(start>=0,'restoreAll exists');
  const implementation=database.slice(start);
  const audit=implementation.indexOf('auditBackupRelations(payload)');
  const open=implementation.indexOf('const db = await openDB()');
  const transaction=implementation.indexOf("db.transaction(names, 'readwrite')");
  assert.ok(audit>=0&&open>audit&&transaction>audit,'relation audit must run before DB access and write transaction');
  assert.match(implementation,/Restore ditolak: ditemukan .*relasi data tidak valid/);
});
