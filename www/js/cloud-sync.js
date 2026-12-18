/* ARKEJA FARM — Cloud Sync boundary (Tahap 3C)
 * This module validates account-scoped outbox envelopes and reports readiness.
 * It deliberately performs NO network writes until Firestore adapter and rules
 * have passed the security/integration tests.
 */
(function(){
  'use strict';

  const BUSINESS_STORES = new Set([
    'commodities','varieties','fertilizers','pesticides','zpts','lands','seasons',
    'sops','sop_items','activities','monitorings','pests','incidences','irrigations',
    'harvests','costs','revenues','inventory','inv_tx','nutrition_hist','mixed_recipes'
  ]);
  const MAX_RECORD_BYTES = 900 * 1024;
  const RECORD_KEY_PATH = Object.freeze({
    commodities:'id', varieties:'id', fertilizers:'id', pesticides:'id', zpts:'id',
    lands:'id', seasons:'id', sops:'id', sop_items:'id', activities:'id',
    monitorings:'id', pests:'id', incidences:'id', irrigations:'id', harvests:'id',
    costs:'id', revenues:'id', inventory:'id', inv_tx:'id', nutrition_hist:'id', mixed_recipes:'id'
  });

  function validateChange(change, expectedUid){
    if(!change || typeof change!=='object') throw new Error('Perubahan sinkronisasi tidak valid.');
    if(typeof expectedUid!=='string' || !expectedUid) throw new Error('Akun Firebase belum aktif.');
    if(change.uid!==expectedUid) throw new Error('Perubahan ditolak: UID antrean tidak cocok dengan akun aktif.');
    if(!BUSINESS_STORES.has(change.store)) throw new Error('Store tidak diizinkan untuk sinkronisasi: '+String(change.store));
    if(typeof change.recordId!=='string' || !change.recordId || change.recordId.length>512)
      throw new Error('ID record sinkronisasi tidak valid.');
    if(!['upsert','delete'].includes(change.operation)) throw new Error('Operasi sinkronisasi tidak dikenal.');
    if(change.operation==='upsert'){
      if(!change.payload || typeof change.payload!=='object' || Array.isArray(change.payload))
        throw new Error('Payload record sinkronisasi tidak valid.');
      const keyPath=RECORD_KEY_PATH[change.store];
      if(!keyPath || change.payload[keyPath]===undefined || change.payload[keyPath]===null || String(change.payload[keyPath])!==change.recordId)
        throw new Error('ID payload tidak cocok dengan ID record antrean.');
      const serialized=JSON.stringify(change.payload);
      if(new TextEncoder().encode(serialized).length>MAX_RECORD_BYTES)
        throw new Error('Record terlalu besar untuk dikirim sebagai satu dokumen cloud.');
    }else if(change.payload!==null){
      throw new Error('Tombstone penghapusan tidak boleh membawa payload bisnis.');
    }
    return true;
  }

  const RELATIONS = Object.freeze([
    ['seasons','landId','lands'],['seasons','commodityId','commodities'],
    ['seasons','varietyId','varieties'],['seasons','sopId','sops'],
    ['varieties','commodityId','commodities'],
    ['sops','commodityId','commodities'],['sops','varietyId','varieties'],
    ['sop_items','sopId','sops'],
    ['activities','seasonId','seasons'],['monitorings','seasonId','seasons'],
    ['incidences','seasonId','seasons'],['irrigations','seasonId','seasons'],
    ['harvests','seasonId','seasons'],['costs','seasonId','seasons'],
    ['revenues','seasonId','seasons'],['nutrition_hist','seasonId','seasons'],
    ['inv_tx','inventoryId','inventory'],['inv_tx','seasonId','seasons']
  ]);

  function canonicalize(value){
    if(value===null || typeof value!=='object') return JSON.stringify(value);
    if(Array.isArray(value)) return '['+value.map(item=>canonicalize(item)??'null').join(',')+']';
    const keys=Object.keys(value).sort();
    return '{'+keys.map(key=>JSON.stringify(key)+':'+(canonicalize(value[key])??'null')).join(',')+'}';
  }

  // Three-way merge classifier. null represents a missing record or tombstone.
  // It never chooses a winner when both sides changed from the same base.
  function classifyConflict(base, local, remote){
    const baseValue=canonicalize(base), localValue=canonicalize(local), remoteValue=canonicalize(remote);
    if(localValue===remoteValue) return {state:'in_sync',action:'no_op'};
    if(localValue===baseValue) return {state:'remote_only',action:'apply_remote'};
    if(remoteValue===baseValue) return {state:'local_only',action:'upload_local'};
    return {state:'concurrent_conflict',action:'manual_resolution'};
  }

  // Dipakai sebagai preflight satu paket data sebelum proses pemulihan cloud.
  // Tidak mengubah data; record dengan relasi hilang dilaporkan agar tidak
  // diterapkan diam-diam sebagai dataset yang tidak konsisten.
  function auditRelations(data){
    if(!data || typeof data!=='object' || Array.isArray(data))
      throw new Error('Paket data cloud tidak valid.');
    const idSets={};
    for(const store of BUSINESS_STORES){
      const rows=data[store]===undefined?[]:data[store];
      if(!Array.isArray(rows)) throw new Error('Data '+store+' harus berupa array.');
      const ids=new Set();
      for(const row of rows){
        if(!row || typeof row!=='object' || Array.isArray(row))
          throw new Error('Record pada '+store+' tidak valid.');
        const key=RECORD_KEY_PATH[store], value=row[key];
        if(value===undefined || value===null || value==='')
          throw new Error('Record pada '+store+' tidak memiliki ID '+key+'.');
        const id=String(value);
        if(ids.has(id)) throw new Error('ID ganda ditemukan pada store '+store+': '+id);
        ids.add(id);
      }
      idSets[store]=ids;
    }
    const issues=[];
    for(const [sourceStore,field,targetStore] of RELATIONS){
      for(const row of (data[sourceStore]||[])){
        const value=row[field];
        if(value===undefined || value===null || value==='') continue;
        if(!idSets[targetStore].has(String(value))){
          issues.push({store:sourceStore,id:String(row[RECORD_KEY_PATH[sourceStore]]),field,targetStore,targetId:String(value)});
        }
      }
    }
    return {valid:issues.length===0,count:issues.length,issues};
  }

  async function compareWithBaseline(store,recordId,localRecord,remoteRecord){
    if(!BUSINESS_STORES.has(store))throw new Error('Store tidak diizinkan untuk perbandingan baseline.');
    if(typeof window.getSyncBaseline!=='function')
      throw new Error('Penyimpanan baseline sinkronisasi belum tersedia.');
    const baseline=await window.getSyncBaseline(store,String(recordId));
    if(!baseline)return {state:'baseline_missing',action:'full_reconciliation_required',baseline:null};
    if(baseline.uid!==window.getActiveAccountUid?.())
      throw new Error('Baseline ditolak: UID tidak cocok dengan akun aktif.');
    return {
      ...classifyConflict(baseline.snapshot,localRecord,remoteRecord),
      baseline: {
        remoteVersion:baseline.remoteVersion,
        remoteUpdatedAt:baseline.remoteUpdatedAt,
        confirmedAt:baseline.confirmedAt
      }
    };
  }


  // Initial reconciliation is a dry-run planner only. A store is actionable
  // only when the caller explicitly marks its remote snapshot complete.
  // Missing records in a partial/paginated snapshot are never interpreted as deletes.
  function planInitialReconciliation(input){
    if(!input || typeof input!=='object') throw new Error('Parameter rekonsiliasi awal tidak valid.');
    const uid=input.uid;
    if(typeof uid!=='string' || !uid) throw new Error('UID akun wajib diisi untuk rekonsiliasi awal.');
    if(uid!==window.getActiveAccountUid?.()) throw new Error('Rekonsiliasi ditolak: UID tidak cocok dengan akun aktif.');
    const localData=input.localData||{};
    const remoteData=input.remoteData||{};
    const remoteTombstones=input.remoteTombstones||{};
    const complete=new Set(Array.isArray(input.completeStores)?input.completeStores:[]);
    const actions=[];
    const counts={upload_local:0,download_remote:0,manual_resolution:0,no_op:0,incomplete:0};
    for(const store of BUSINESS_STORES){
      const localRows=localData[store]===undefined?[]:localData[store];
      const remoteRows=remoteData[store]===undefined?[]:remoteData[store];
      const tombstones=remoteTombstones[store]===undefined?[]:remoteTombstones[store];
      if(!Array.isArray(localRows)||!Array.isArray(remoteRows)||!Array.isArray(tombstones))
        throw new Error('Snapshot '+store+' harus berupa array.');
      const keyPath=RECORD_KEY_PATH[store], localMap=new Map(), remoteMap=new Map(), tombstoneMap=new Map();
      for(const row of localRows){
        if(!row||typeof row!=='object'||Array.isArray(row)||row[keyPath]===undefined||row[keyPath]===null)
          throw new Error('Record lokal pada '+store+' tidak valid.');
        const id=String(row[keyPath]);
        if(localMap.has(id)) throw new Error('ID lokal ganda pada '+store+': '+id);
        localMap.set(id,row);
      }
      for(const row of remoteRows){
        if(!row||typeof row!=='object'||Array.isArray(row)||row[keyPath]===undefined||row[keyPath]===null)
          throw new Error('Record cloud pada '+store+' tidak valid.');
        const id=String(row[keyPath]);
        if(remoteMap.has(id)) throw new Error('ID cloud ganda pada '+store+': '+id);
        remoteMap.set(id,row);
      }
      for(const tombstone of tombstones){
        if(!tombstone||tombstone.uid!==uid||tombstone.store!==store||
          typeof tombstone.recordId!=='string'||!tombstone.recordId)
          throw new Error('Tombstone cloud tidak valid atau UID/store tidak cocok.');
        if(tombstoneMap.has(tombstone.recordId)) throw new Error('Tombstone ganda pada '+store+': '+tombstone.recordId);
        if(remoteMap.has(tombstone.recordId)) throw new Error('Record cloud aktif dan tombstone memiliki ID sama pada '+store+'.');
        tombstoneMap.set(tombstone.recordId,tombstone);
      }
      if(!complete.has(store)){
        counts.incomplete++;
        actions.push({store,recordId:null,state:'snapshot_incomplete',action:'wait_for_complete_snapshot'});
        continue;
      }
      const ids=new Set([...localMap.keys(),...remoteMap.keys(),...tombstoneMap.keys()]);
      for(const id of ids){
        const local=localMap.get(id)??null, remote=remoteMap.get(id)??null;
        const tombstone=tombstoneMap.get(id)??null;
        let item;
        if(tombstone){
          item=local
            ? {store,recordId:id,state:'delete_vs_live_record',action:'manual_resolution'}
            : {store,recordId:id,state:'remote_deleted',action:'no_op'};
        }else if(local&&remote){
          item=canonicalize(local)===canonicalize(remote)
            ? {store,recordId:id,state:'identical',action:'no_op'}
            : {store,recordId:id,state:'same_id_different_content',action:'manual_resolution'};
        }else if(local){
          item={store,recordId:id,state:'local_only',action:'upload_local'};
        }else{
          item={store,recordId:id,state:'cloud_only',action:'download_remote'};
        }
        actions.push(item);
        counts[item.action]=(counts[item.action]||0)+1;
      }
    }
    return {uid,dryRun:true,mutated:false,firestoreWritesEnabled:false,actions,counts};
  }

  function documentId(store, recordId){
    // Base64 URL-safe deterministik; UID tidak pernah menjadi bagian ID dokumen.
    const bytes=new TextEncoder().encode(String(store)+'\u0000'+String(recordId));
    let binary='';
    bytes.forEach(byte=>{binary+=String.fromCharCode(byte);});
    return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }


  // Gerbang ini sengaja tetap tertutup sampai uji Firebase Emulator dan
  // integrasi multi-akun diselesaikan. Jangan ubah menjadi true pada build produksi.
  const SECURITY_GATE_PASSED = false;

  async function syncPendingChanges(limit=50){
    if(!SECURITY_GATE_PASSED) throw new Error('Sinkronisasi cloud masih dikunci: pengujian Security Rules dan multi-akun belum lulus.');
    const bridge=window.ArkejaGoogleAuthBridge;
    if(!bridge?.getSyncIdentity||!bridge?.putSyncRecord)
      throw new Error('Native Firestore adapter belum tersedia pada perangkat ini.');
    const identity=await bridge.getSyncIdentity();
    const uid=window.getActiveAccountUid?.();
    if(!identity?.uid||identity.uid!==uid)
      throw new Error('Sinkronisasi ditolak: UID native dan database lokal tidak cocok.');
    const claim=window.claimPendingSyncChanges;
    const ack=window.acknowledgeSyncChanges;
    const fail=window.markSyncChangeFailed;
    if(typeof claim!=='function'||typeof ack!=='function'||typeof fail!=='function')
      throw new Error('Antrean sinkronisasi lokal belum siap.');
    const changes=await claim(Math.max(1,Math.min(100,Number(limit)||50)));
    const result={uid,claimed:changes.length,uploaded:0,failed:0,conflicts:0};
    for(const change of changes){
      const leaseToken=change.leaseToken;
      try{
        validateChange(change,uid);
        const baseline=await window.getSyncBaseline(change.store,change.recordId);
        const expectedRevision=baseline?Number(baseline.remoteVersion):0;
        if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)
          throw new Error('Revisi baseline cloud tidak valid; diperlukan rekonsiliasi manual.');
        const remote=await bridge.putSyncRecord({
          store:change.store,recordId:change.recordId,operationId:change.id,
          operation:change.operation,payload:change.operation==='upsert'?change.payload:null,
          expectedRevision
        });
        if(remote?.uid!==uid||remote?.acknowledged!==true||remote?.revision!==expectedRevision+1)
          throw new Error('Konfirmasi Firestore tidak valid; antrean lokal dipertahankan.');
        await window.putSyncBaseline(change.store,change.recordId,
          change.operation==='upsert'?change.payload:null,remote.revision,remote.updatedAt||null);
        const removed=await ack([change.id],leaseToken);
        if(removed!==1) throw new Error('Konfirmasi antrean lokal tidak cocok dengan lease aktif.');
        result.uploaded++;
      }catch(error){
        const isConflict=String(error?.code||'').includes('CONFLICT')||
          String(error?.message||'').includes('SYNC_REVISION_CONFLICT');
        if(isConflict&&typeof window.markSyncChangeConflict==='function'){
          await window.markSyncChangeConflict(change.id,error,leaseToken,error?.remoteRevision??null);
          result.conflicts++;
        }else{
          await fail(change.id,error,leaseToken);
          result.failed++;
        }
      }
    }
    return result;
  }

  async function readAllPages(pageSize=100){
    const bridge=window.ArkejaGoogleAuthBridge;
    if(!bridge?.getSyncIdentity||!bridge?.listSyncRecords)
      throw new Error('Native Firestore adapter belum tersedia pada perangkat ini.');
    const identity=await bridge.getSyncIdentity();
    const uid=window.getActiveAccountUid?.();
    if(!identity?.uid||identity.uid!==uid)
      throw new Error('Pembacaan cloud ditolak: UID native dan database lokal tidak cocok.');
    const limit=Math.max(1,Math.min(200,Number(pageSize)||100));
    const records=[],seenTokens=new Set();
    let pageToken=null,pages=0,complete=false;
    do{
      if(++pages>10000) throw new Error('Pembacaan cloud dihentikan: batas halaman terlampaui.');
      const page=await bridge.listSyncRecords({limit,pageToken});
      if(page?.uid!==uid||!Array.isArray(page.records))
        throw new Error('Respons halaman cloud tidak valid atau UID tidak cocok.');
      for(const item of page.records){
        if(!BUSINESS_STORES.has(item.store)||typeof item.recordId!=='string'||!item.recordId||
          !['upsert','delete'].includes(item.operation)||!Number.isSafeInteger(Number(item.revision)))
          throw new Error('Dokumen cloud tidak memenuhi kontrak sinkronisasi.');
        if(item.operation==='upsert'&&(!item.payload||typeof item.payload!=='object'||Array.isArray(item.payload)))
          throw new Error('Payload dokumen cloud tidak valid.');
        if(item.operation==='delete'&&item.payload!==null)
          throw new Error('Tombstone cloud tidak valid.');
        records.push(item);
      }
      if(page.hasMore){
        const next=page.nextPageToken;
        if(typeof next!=='string'||!next||seenTokens.has(next))
          throw new Error('Cursor halaman cloud hilang atau berulang.');
        seenTokens.add(next);pageToken=next;
      }else{
        complete=true;
      }
    }while(!complete);
    return {uid,records,pages,snapshotComplete:true,mutated:false};
  }

  let autoSyncTimer=null,autoSyncRunning=null,autoSyncStarted=false;
  async function requestAutoSync(reason='manual'){
    if(autoSyncRunning)return autoSyncRunning;
    autoSyncRunning=(async()=>{
      const uid=window.getActiveAccountUid?.()||null;
      if(!uid)return {status:'unauthenticated',reason};
      if(typeof navigator!=='undefined'&&navigator.onLine===false)return {status:'offline',reason,uid};
      if(!SECURITY_GATE_PASSED)return {status:'security_gate_closed',reason,uid};
      try{
        const result=await syncPendingChanges(50);
        return {status:'completed',reason,...result};
      }catch(error){
        return {status:'error',reason,uid,error:String(error?.message||error)};
      }
    })();
    try{return await autoSyncRunning;}finally{autoSyncRunning=null;}
  }
  function startAutoSync(){
    if(autoSyncStarted)return;
    autoSyncStarted=true;
    const trigger=reason=>{
      if(autoSyncTimer!==null&&typeof clearTimeout==='function')clearTimeout(autoSyncTimer);
      if(typeof setTimeout!=='function'){autoSyncTimer=null;requestAutoSync(reason);return;}
      autoSyncTimer=setTimeout(()=>{autoSyncTimer=null;requestAutoSync(reason);},1200);
    };
    if(typeof window.addEventListener==='function'){
      window.addEventListener('online',()=>trigger('network-restored'));
      window.addEventListener('arkeja:auth-state-changed',()=>trigger('auth-changed'));
      window.addEventListener('focus',()=>trigger('app-focus'));
    }
    if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')trigger('app-visible');});
    }
    if(typeof setInterval==='function'){
      setInterval(()=>{if(typeof document==='undefined'||document.visibilityState==='visible')trigger('periodic-recovery');},60000);
    }
    trigger('startup');
  }
  function stopAutoSync(){
    if(autoSyncTimer!==null)clearTimeout(autoSyncTimer);
    autoSyncTimer=null;autoSyncStarted=false;
  }

  const CloudSync={
    get enabled(){return false;},
    requestAutoSync,
    startAutoSync,
    stopAutoSync,
    validateChange,
    auditRelations,
    classifyConflict,
    compareWithBaseline,
    planInitialReconciliation,
    documentId,
    syncPendingChanges,
    readAllPages,
    async inspect(){
      const uid=window.getActiveAccountUid?.()||null;
      const stats=await window.getSyncOutboxStats?.()||{uid:null,pending:0,total:0};
      return {
        uid,
        authenticated:Boolean(uid),
        firestoreWritesEnabled:false,
        status:'adapter_implemented_security_gate_closed',
        outbox:stats,
        automaticSync:'security_gate_closed'
      };
    }
  };
  window.ArkejaCloudSync=Object.freeze(CloudSync);
  startAutoSync();
})();
