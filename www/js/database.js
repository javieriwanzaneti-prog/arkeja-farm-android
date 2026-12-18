/* ============ ARKEJA FARM — IndexedDB Database ============ */
const DB_NAME = 'arkeja_farm_db';
const DB_VERSION = 6;
// Database aktif berubah hanya setelah identitas Firebase diverifikasi.
let activeDBName = DB_NAME;
let activeAccountUid = null;

// PERBAIKAN: Membungkus array index ke dalam properti { indexes: [...] }
const STORES = {
  // Master
  commodities:  { keyPath:'id', indexes:[['category','category']] },
  varieties:    { keyPath:'id', indexes:[['commodityId','commodityId']] },
  fertilizers:  { keyPath:'id', indexes:[['name','name']] },
  pesticides:   { keyPath:'id', indexes:[['name','name']] },
  zpts:         { keyPath:'id', indexes:[] },
  // Farm
  lands:        { keyPath:'id', indexes:[] },
  seasons:      { keyPath:'id', indexes:[['landId','landId'],['commodityId','commodityId']] },
  // SOP
  sops:         { keyPath:'id', indexes:[['varietyId','varietyId'],['commodityId','commodityId']] },
  sop_items:    { keyPath:'id', indexes:[['sopId','sopId']] },
  // Activities
  activities:   { keyPath:'id', indexes:[['seasonId','seasonId'],['date','date'],['status','status']] },
  // Monitoring
  monitorings:  { keyPath:'id', indexes:[['seasonId','seasonId'],['date','date']] },
  // Pest & Disease
  pests:        { keyPath:'id', indexes:[['type','type']] },
  incidences:   { keyPath:'id', indexes:[['seasonId','seasonId']] },
  // Irrigation
  irrigations:  { keyPath:'id', indexes:[['seasonId','seasonId']] },
  // Harvest
  harvests:     { keyPath:'id', indexes:[['seasonId','seasonId']] },
  // Financial
  costs:        { keyPath:'id', indexes:[['seasonId','seasonId'],['category','category']] },
  revenues:     { keyPath:'id', indexes:[['seasonId','seasonId']] },
  // Inventory
  inventory:    { keyPath:'id', indexes:[['productType','productType']] },
  inv_tx:       { keyPath:'id', indexes:[['inventoryId','inventoryId'],['seasonId','seasonId']] },
  // Nutrition history
  nutrition_hist: { keyPath:'id', indexes:[['seasonId','seasonId']] },
  // Settings
  prefs:        { keyPath:'key', indexes:[] },
  meta:         { keyPath:'key', indexes:[] },
  mixed_recipes: { keyPath:'id', indexes:[] }
};

// Store internal untuk antrean sinkronisasi. Tidak dimasukkan ke STORES agar
// tidak ikut backup/restore data bisnis atau proses migrasi data lama.
const INTERNAL_STORES = {
  sync_outbox: { keyPath:'id', indexes:[
    ['uid','uid'], ['status','status'], ['createdAt','createdAt'], ['sequence','sequence'],
    ['store','store'], ['recordId','recordId']
  ] },
  sync_sequence: { keyPath:'uid', indexes:[] },
  // Snapshot server terakhir yang telah dikonfirmasi; internal dan tidak masuk backup.
  sync_baseline: { keyPath:'id', indexes:[['uid','uid'],['store','store'],['recordId','recordId']] }
};
function ensureInternalStores(db, transaction){
  for(const [name,cfg] of Object.entries(INTERNAL_STORES)){
    const store=db.objectStoreNames.contains(name)
      ? transaction.objectStore(name)
      : db.createObjectStore(name,{keyPath:cfg.keyPath});
    for(const [indexName,keyPath] of cfg.indexes){
      if(!store.indexNames.contains(indexName)) store.createIndex(indexName,keyPath,{unique:false});
    }
  }
}

let dbHandle = null;
const syncSequenceQueues = new WeakMap();

function openDB(){
  return new Promise((resolve, reject) => {
    if (dbHandle) return resolve(dbHandle);
    const req = indexedDB.open(activeDBName, DB_VERSION);

    req.onupgradeneeded = e => {
      const db = e.target.result;
      try {
        for(const [name, cfg] of Object.entries(STORES)){
          const store = db.objectStoreNames.contains(name)
            ? e.target.transaction.objectStore(name)
            : db.createObjectStore(name, { keyPath: cfg.keyPath });
          // Pastikan indeks ikut dibuat pada store lama saat migrasi versi.
          const indexes = Array.isArray(cfg.indexes) ? cfg.indexes : [];
          for(const [idx, keyPath] of indexes){
            if(!store.indexNames.contains(idx)) store.createIndex(idx, keyPath, { unique: false });
          }
        }
        ensureInternalStores(db,e.target.transaction);
      } catch (err) {
        console.error('Error fatal di onupgradeneeded:', err);
        e.target.transaction.abort();
      }
    };

    req.onsuccess = () => { dbHandle = req.result; dbHandle.onversionchange = () => { dbHandle.close(); dbHandle = null; }; resolve(dbHandle); };
    req.onerror = () => reject(req.error);
    req.onblocked = () => console.warn('DB blocked');
  });
}

/* ============ Isolasi database lokal per akun ============ */
/*
 * Database lama (arkeja_farm_db) tidak pernah dihapus otomatis.
 * UID Firebase menjadi identitas pemilik; email/nama akun tidak digunakan.
 * Migrasi database lama memerlukan persetujuan eksplisit dan konfirmasi backup.
 */
function accountDatabaseName(uid){
  const value=String(uid||'').trim();
  if(!value || value.length>256) throw new Error('UID akun tidak valid.');
  // Firebase UID tidak mengandung karakter pemisah path; encode sebagai pertahanan tambahan.
  return DB_NAME+'_account_'+encodeURIComponent(value);
}
function closeActiveDatabase(){
  if(dbHandle){try{dbHandle.close();}catch(_){}dbHandle=null;}
}
function openNamedDatabase(name){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,DB_VERSION);
    req.onupgradeneeded=e=>{
      const db=e.target.result;
      try{
        for(const [storeName,cfg] of Object.entries(STORES)){
          const store=db.objectStoreNames.contains(storeName)
            ? e.target.transaction.objectStore(storeName)
            : db.createObjectStore(storeName,{keyPath:cfg.keyPath});
          for(const [indexName,keyPath] of (cfg.indexes||[])){
            if(!store.indexNames.contains(indexName))store.createIndex(indexName,keyPath,{unique:false});
          }
        }
        ensureInternalStores(db,e.target.transaction);
      }catch(error){try{e.target.transaction.abort();}catch(_){}}
    };
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};
    req.onerror=()=>reject(req.error||new Error('Gagal membuka database akun.'));
    req.onblocked=()=>reject(new Error('Database masih digunakan proses lain. Tutup aplikasi lain lalu coba lagi.'));
  });
}
function readAllStoresFromDB(db){
  return new Promise((resolve,reject)=>{
    const names=Object.keys(STORES);
    const t=db.transaction(names,'readonly');
    const result={};
    let remaining=names.length;
    if(!remaining){resolve(result);return;}
    for(const name of names){
      const req=t.objectStore(name).getAll();
      req.onsuccess=()=>{result[name]=req.result||[];if(--remaining===0)resolve(result);};
      req.onerror=()=>reject(req.error||new Error('Gagal membaca data lokal.'));
    }
    t.onerror=()=>reject(t.error||new Error('Gagal membaca database lokal.'));
  });
}
async function databaseHasUserData(db){
  const stores=Object.keys(STORES).filter(name=>name!=='meta');
  for(const name of stores){
    const count=await new Promise((resolve,reject)=>{
      const t=db.transaction([name],'readonly'),r=t.objectStore(name).count();
      r.onsuccess=()=>resolve(r.result||0);r.onerror=()=>reject(r.error);
    });
    if(count>0)return true;
  }
  return false;
}
async function getDatabaseMeta(db,key){
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['meta'],'readonly'),r=t.objectStore('meta').get(key);
    r.onsuccess=()=>resolve(r.result?.value??null);r.onerror=()=>reject(r.error);
  });
}
function migrationComparableRows(storeName,rows,side){
  const operationalMeta=new Set([
    'account_claimed_by_uid','account_migration_state','account_owner_uid',
    'account_isolation_version','account_legacy_migration_verified','legacy_migration_status'
  ]);
  const keyPath=STORES[storeName].keyPath;
  return [...(rows||[])]
    .filter(row=>!(storeName==='meta'&&operationalMeta.has(row?.key)))
    .sort((a,b)=>String(a?.[keyPath]).localeCompare(String(b?.[keyPath])));
}
async function verifyAccountCopyMatchesSource(sourceData,targetDb){
  const targetData=await readAllStoresFromDB(targetDb);
  for(const name of Object.keys(STORES)){
    const sourceRows=migrationComparableRows(name,sourceData[name],'source');
    const targetRows=migrationComparableRows(name,targetData[name],'target');
    if(JSON.stringify(sourceRows)!==JSON.stringify(targetRows)){
      throw new Error('Verifikasi salinan akun gagal pada store '+name+'. Sumber lokal tetap dipertahankan dan database tujuan tidak akan digunakan.');
    }
  }
  return true;
}
async function setDatabaseMeta(db,key,value){
  await new Promise((resolve,reject)=>{
    const t=db.transaction(['meta'],'readwrite');
    t.objectStore('meta').put({key,value});
    t.oncomplete=resolve;t.onerror=()=>reject(t.error||new Error('Gagal menyimpan metadata migrasi.'));
    t.onabort=()=>reject(t.error||new Error('Penyimpanan metadata migrasi dibatalkan.'));
  });
}
async function isAccountDatabaseReady(uid){
  const value=String(uid||'').trim();
  if(!value)return false;
  let db=null;
  try{
    db=await openNamedDatabase(accountDatabaseName(value));
    const owner=await getDatabaseMeta(db,'account_owner_uid');
    const verified=await getDatabaseMeta(db,'account_legacy_migration_verified');
    const status=await getDatabaseMeta(db,'legacy_migration_status');
    return owner===value&&verified===true&&status?.stage==='completed';
  }catch(error){
    console.warn('Pemeriksaan kesiapan database akun gagal:',error);
    return false;
  }finally{if(db)try{db.close();}catch(_){}}
}

async function writeAccountData(db,data,uid){
  const names=Object.keys(STORES);
  return new Promise((resolve,reject)=>{
    const t=db.transaction(names,'readwrite');
    try{
      for(const name of names){
        const store=t.objectStore(name);
        for(const row of (data[name]||[])){
          // Metadata kepemilikan tidak mengubah nilai bisnis atau transaksi keuangan.
          store.put(row);
        }
      }
      t.objectStore('meta').put({key:'account_owner_uid',value:uid});
      t.objectStore('meta').put({key:'account_isolation_version',value:1});
      // Penanda ditulis atomik bersama salinan agar retry dapat membuktikan commit migrasi.
      t.objectStore('meta').put({key:'account_legacy_migration_verified',value:true});
    }catch(error){try{t.abort();}catch(_){}reject(error);return;}
    t.oncomplete=()=>resolve(true);t.onerror=()=>reject(t.error||new Error('Gagal menulis database akun.'));
    t.onabort=()=>reject(t.error||new Error('Penyalinan database akun dibatalkan.'));
  });
}
/**
 * Aktifkan ruang database milik UID yang sudah diverifikasi Firebase.
 * Database akun lain tidak pernah dibuka atau digabungkan.
 */
async function openDBForAccount(uid){
  const targetName=accountDatabaseName(uid);
  closeActiveDatabase();
  activeDBName=targetName;
  activeAccountUid=String(uid);
  try{
    const db=await openDB();
    const owner=await getDatabaseMeta(db,'account_owner_uid');
    if(owner && owner!==activeAccountUid)throw new Error('Database ini terikat pada akun lain. Data tidak dibuka.');
    if(!owner && await databaseHasUserData(db))throw new Error('Database akun berisi data tanpa identitas pemilik. Akses ditahan untuk mencegah pencampuran data.');
    if(!owner){
      const t=db.transaction(['meta'],'readwrite');
      t.objectStore('meta').put({key:'account_owner_uid',value:activeAccountUid});
      t.objectStore('meta').put({key:'account_isolation_version',value:1});
      await new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Gagal mengunci database akun.'));});
    }
    // Akun Google baru tanpa data lama perlu status kesiapan eksplisit.
    // Hanya tandai siap bila sumber legacy benar-benar kosong, pemindaian lengkap,
    // target UID baru kosong, dan tidak ada klaim/kepemilikan legacy milik akun lain.
    try{
      await markFreshAccountDatabaseReady(activeAccountUid);
    }catch(readinessError){
      console.warn('Verifikasi akun baru ditunda; sinkronisasi cloud tetap terkunci:',readinessError);
    }
    return {uid:activeAccountUid,databaseName:targetName};
  }catch(error){
    closeActiveDatabase();activeDBName=DB_NAME;activeAccountUid=null;throw error;
  }
}
/**
 * Menandai database akun baru siap hanya jika tidak ada data legacy yang perlu
 * dimigrasikan. Database legacy yang berisi data/preferensi/claim tidak pernah
 * dilewati otomatis; jalur tersebut tetap memerlukan migrasi eksplisit.
 */
async function markFreshAccountDatabaseReady(uid){
  const value=String(uid||'').trim();
  if(!value || value!==activeAccountUid) return false;
  if(await isAccountDatabaseReady(value)) return true;
  const preview=await inspectLegacyAccountMigration(value);
  if(!preview.canMigrate || preview.sourceOwner || preview.claimedBy ||
     preview.totalRows!==0 || preview.legacyPreferenceKeys.length!==0 ||
     preview.hasLegacyDemoData || preview.unsupportedLegacyPreferenceKeys.length!==0 ||
     preview.targetOwner!==value || preview.targetHasData) return false;
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['meta'],'readwrite');
    const meta=t.objectStore('meta');
    meta.put({key:'account_legacy_migration_verified',value:true});
    meta.put({key:'legacy_migration_status',value:{
      stage:'completed',
      reason:'no_legacy_data_required',
      updatedAt:new Date().toISOString(),
      sourcePreserved:true
    }});
    t.oncomplete=()=>resolve(true);
    t.onerror=()=>reject(t.error||new Error('Gagal menyimpan status kesiapan akun baru.'));
    t.onabort=()=>reject(t.error||new Error('Penyimpanan status kesiapan akun baru dibatalkan.'));
  });
}

/**
 * Ringkasan migrasi sebelum meminta persetujuan pengguna.
 * Hanya metadata/jumlah yang dikembalikan; nilai preferensi tidak diekspos.
 */
async function inspectLegacyAccountMigration(uid){
  const value=String(uid||'').trim();
  const targetName=accountDatabaseName(value);
  const legacy=await openNamedDatabase(DB_NAME);
  let target=null;
  try{
    const claimedBy=await getDatabaseMeta(legacy,'account_claimed_by_uid');
    const owner=await getDatabaseMeta(legacy,'account_owner_uid');
    const state=await getDatabaseMeta(legacy,'account_migration_state');
    const counts={};
    let totalRows=0;
    for(const name of Object.keys(STORES)){
      const count=await new Promise((resolve,reject)=>{
        const t=legacy.transaction([name],'readonly'),r=t.objectStore(name).count();
        r.onsuccess=()=>resolve(r.result||0);r.onerror=()=>reject(r.error||new Error('Gagal menghitung data lama.'));
      });
      counts[name]=count;totalRows+=count;
    }
    // Penanda operasional yang sudah berada di namespace UID bukan preferensi bisnis
    // dan tidak perlu disalin dari namespace global saat migrasi.
    const allowedLegacyPreferenceKeys=['activeSeasonId','activityNotificationsEnabled','seeded_v1','migrated_legacy','legacyDemoSourceDigest'];
    const legacyPreferenceKeys=[],unsupportedLegacyPreferenceKeys=[];
    let preferenceScanAvailable=true,preferenceScanError=null,hasLegacyDemoData=false;
    try{
      // Data demo versi lama berada di localStorage, bukan di IndexedDB.
      // Jangan biarkan migrasi akun tampak aman jika sumber ini belum dikonversi.
      const legacyDemoRaw=localStorage.getItem('atk_demo_db');
      const convertedDemoDigest=Prefs.get('legacyDemoSourceDigest',null);
      hasLegacyDemoData=legacyDemoRaw!==null&&(!convertedDemoDigest||convertedDemoDigest!==await sha256Hex(legacyDemoRaw));
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key || !key.startsWith('af_pref_'))continue;
        const remainder=key.slice('af_pref_'.length);
        if(!remainder || ['seeded_v1','migrated_legacy','legacyDemoSourceDigest'].includes(remainder))continue;
        // Preferensi akun menggunakan format af_pref_<encoded UID>_<nama>.
        // UID Firebase dapat memuat tanda '-'/'_', jadi jangan membatasi pola UID
        // hanya pada huruf dan angka.
        const isAccountScoped=allowedLegacyPreferenceKeys.some(prefKey=>
          remainder.endsWith('_'+prefKey) && remainder.length>prefKey.length+1
        );
        if(isAccountScoped)continue;
        legacyPreferenceKeys.push(remainder);
        if(!allowedLegacyPreferenceKeys.includes(remainder))unsupportedLegacyPreferenceKeys.push(remainder);
      }
    }catch(error){
      // Tidak boleh menganggap pemindaian yang gagal sebagai tidak adanya preferensi lama.
      preferenceScanAvailable=false;
      preferenceScanError=String(error?.message||'Penyimpanan preferensi tidak dapat diperiksa.');
    }
    target=await openNamedDatabase(targetName);
    const targetOwner=await getDatabaseMeta(target,'account_owner_uid');
    const targetHasData=await databaseHasUserData(target);
    return {
      uid:value,sourceDatabase:DB_NAME,targetDatabase:targetName,
      sourceOwner:owner,claimedBy,migrationState:state,
      counts,totalRows,legacyPreferenceKeys,
      hasLegacyData:totalRows>0 || legacyPreferenceKeys.length>0,
      preferencesNeedMigration:legacyPreferenceKeys.some(key=>allowedLegacyPreferenceKeys.includes(key)),
      hasLegacyDemoData,
      unsupportedLegacyData:hasLegacyDemoData?['atk_demo_db']:[],
      unsupportedLegacyPreferenceKeys,
      targetOwner,targetHasData,
      targetMigrationVerified:await getDatabaseMeta(target,'account_legacy_migration_verified')===true,
      targetMigrationStatus:await getDatabaseMeta(target,'legacy_migration_status'),
      canMigrate:preferenceScanAvailable&&!hasLegacyDemoData&&(!claimedBy||claimedBy===value)&&(!owner||owner===value)&&(!targetOwner||targetOwner===value)&&!targetHasData&&unsupportedLegacyPreferenceKeys.length===0
    };
  }finally{
    try{legacy.close();}catch(_){}
    if(target)try{target.close();}catch(_){}
  }
}

/**
 * Pindahkan hanya preferensi lama yang sudah diizinkan ke namespace akun.
 * Nilai sumber tidak dihapus; proses aman diulang jika aplikasi tertutup.
 */
async function migrateLegacyPreferencesToAccount(uid,confirmation={}){
  const value=String(uid||'').trim();
  if(!value || value!==activeAccountUid)throw new Error('Ruang akun yang aktif tidak cocok. Preferensi tidak dipindahkan.');
  if(confirmation.confirmed!==true)throw new Error('Pemindahan preferensi memerlukan persetujuan pengguna.');
  const allowed=['activeSeasonId','activityNotificationsEnabled','seeded_v1','migrated_legacy','legacyDemoSourceDigest'];
  const copied=[],skipped=[];
  for(const key of allowed){
    const sourceKey='af_pref_'+key;
    const raw=localStorage.getItem(sourceKey);
    if(raw===null){skipped.push(key);continue;}
    // Validasi JSON sebelum menyalin agar nilai rusak tidak masuk ke namespace akun.
    let parsed;
    try{parsed=JSON.parse(raw);}catch(_){throw new Error('Preferensi lama "'+key+'" tidak valid. Data sumber tetap dipertahankan.');}
    const destinationKey=Prefs._key(key);
    if(localStorage.getItem(destinationKey)!==null){skipped.push(key);continue;}
    localStorage.setItem(destinationKey,JSON.stringify(parsed));
    copied.push(key);
  }
  return {uid:value,copied,skipped,sourcePreserved:true};
}

/**
 * Salin database lama ke ruang akun pertama.
 * Wajib ada persetujuan pengguna dan backup yang sudah dibuat/diuji.
 * Sumber lama dipertahankan utuh; tidak ada penghapusan data.
 */
async function migrateLegacyDatabaseToAccount(uid,confirmation={}){
  const value=String(uid||'').trim();
  const targetName=accountDatabaseName(value);
  const backupPayload=confirmation.backupPayload;
  if(confirmation.confirmed!==true){
    throw new Error('Migrasi memerlukan persetujuan eksplisit pengguna.');
  }
  // Konversi atk_demo_db belum menjadi bagian snapshot IndexedDB terverifikasi.
  // Tolak migrasi sampai data ini ditangani melalui alur konversi khusus.
  let hasLegacyDemoData=false;
  try{
    const legacyDemoRaw=localStorage.getItem('atk_demo_db');
    const convertedDemoDigest=Prefs.get('legacyDemoSourceDigest',null);
    hasLegacyDemoData=legacyDemoRaw!==null&&(!convertedDemoDigest||convertedDemoDigest!==await sha256Hex(legacyDemoRaw));
  }
  catch(_){throw new Error('Penyimpanan lokal lama tidak dapat diperiksa. Migrasi akun dihentikan demi keamanan data.');}
  if(hasLegacyDemoData){
    throw new Error('Data lama atk_demo_db belum dikonversi ke database ARKEJA FARM. Migrasi akun ditahan agar data tersebut tidak tertinggal.');
  }
  // Backup harus berupa file/objek backup ARKEJA FARM yang benar-benar lolos
  // validasi struktur dan checksum, bukan sekadar checkbox/boolean konfirmasi.
  validateBackupPayload(backupPayload);
  const backupVerification=await verifyBackupIntegrity(backupPayload);
  if(!backupVerification.verified || backupVerification.legacy){
    throw new Error('Backup migrasi harus menggunakan format terverifikasi SHA-256 versi 2.');
  }

  closeActiveDatabase();
  const legacy=await openNamedDatabase(DB_NAME);
  let target=null;
  try{
    const claimedBy=await getDatabaseMeta(legacy,'account_claimed_by_uid');
    if(claimedBy && claimedBy!==value)throw new Error('Data lama sudah ditautkan ke akun lain. Migrasi otomatis ditolak.');
    const existingOwner=await getDatabaseMeta(legacy,'account_owner_uid');
    if(existingOwner && existingOwner!==value)throw new Error('Pemilik database lama berbeda. Migrasi ditolak.');

    // Ambil snapshot sumber, lalu pastikan backup yang diberikan adalah snapshot
    // persis dari database ini. Backup lama/tidak cocok tidak boleh mengesahkan migrasi.
    const sourceData=await readAllStoresFromDB(legacy);
    for(const name of Object.keys(STORES)){
      const keyPath=STORES[name].keyPath;
      // Penanda migrasi adalah metadata operasional yang memang berubah saat retry;
      // semua metadata dan data bisnis lainnya tetap harus identik dengan backup.
      const isMigrationMarker=row=>name==='meta' && ['account_claimed_by_uid','account_migration_state'].includes(row?.key);
      const sourceRows=[...(sourceData[name]||[])].filter(row=>!isMigrationMarker(row)).sort((a,b)=>String(a[keyPath]).localeCompare(String(b[keyPath])));
      const backupRows=[...(backupPayload.data[name]||[])].filter(row=>!isMigrationMarker(row)).sort((a,b)=>String(a[keyPath]).localeCompare(String(b[keyPath])));
      if(JSON.stringify(sourceRows)!==JSON.stringify(backupRows)){
        throw new Error('Backup tidak cocok dengan data sumber pada store '+name+'. Buat backup baru, lalu ulangi migrasi.');
      }
    }

    target=await openNamedDatabase(targetName);
    const targetOwner=await getDatabaseMeta(target,'account_owner_uid');
    if(targetOwner && targetOwner!==value)throw new Error('Database tujuan dimiliki akun lain.');
    if(targetOwner===value && await databaseHasUserData(target)){
      // Retry setelah aplikasi terhenti: jangan percaya penanda saja.
      // Bandingkan seluruh store bisnis dengan snapshot sumber sebelum mengakui migrasi.
      await verifyAccountCopyMatchesSource(sourceData,target);
      const migrationVerified=await getDatabaseMeta(target,'account_legacy_migration_verified');
      if(migrationVerified!==true)await setDatabaseMeta(target,'account_legacy_migration_verified',true);
      await setDatabaseMeta(legacy,'account_migration_state','completed');
      closeActiveDatabase();activeDBName=targetName;activeAccountUid=value;dbHandle=target;target=null;
      return {uid:value,copied:false,alreadyMigrated:true,sourcePreserved:true,backupVerified:true,databaseName:targetName};
    }
    if(await databaseHasUserData(target))throw new Error('Database akun tujuan sudah berisi data. Tidak dilakukan penggabungan otomatis.');

    // Klaim sumber hanya setelah backup lolos dan cocok 100% dengan snapshot sumber.
    await new Promise((resolve,reject)=>{
      const t=legacy.transaction(['meta'],'readwrite');
      t.objectStore('meta').put({key:'account_claimed_by_uid',value});
      t.objectStore('meta').put({key:'account_migration_state',value:'reserved'});
      t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Gagal mengunci sumber migrasi.'));
    });

    await writeAccountData(target,sourceData,value);
    // Baca ulang seluruh target setelah transaksi commit. Hanya hasil identik
    // yang boleh ditandai selesai dan diaktifkan.
    await verifyAccountCopyMatchesSource(sourceData,target);
    await setDatabaseMeta(target,'account_legacy_migration_verified',true);
    await setDatabaseMeta(legacy,'account_migration_state','completed');
    closeActiveDatabase();
    activeDBName=targetName;activeAccountUid=value;
    dbHandle=target;target=null;
    return {uid:value,copied:true,sourcePreserved:true,backupVerified:true,databaseName:targetName};
  }finally{
    try{legacy.close();}catch(_){}
    if(target)try{target.close();}catch(_){}
  }
}

/**
 * Orkestrasi migrasi data lokal satu kali untuk akun pertama.
 * Tahap database dan preferensi dapat diulang; sumber lama tidak pernah dihapus.
 * backupPayload wajib backup v2 yang telah diekspor/disimpan pengguna dan cocok
 * dengan snapshot database lama. Panggil hanya setelah pengguna menyetujui migrasi.
 */
async function migrateLegacyDataToAccount(uid,confirmation={}){
  const value=String(uid||'').trim();
  if(!value || confirmation.confirmed!==true)throw new Error('Migrasi memerlukan akun terverifikasi dan persetujuan eksplisit pengguna.');
  const preview=await inspectLegacyAccountMigration(value);
  if(!preview.canMigrate && !(preview.targetOwner===value && preview.targetHasData)){
    throw new Error('Pemeriksaan awal migrasi tidak lulus. Periksa kepemilikan database, data tujuan, atau preferensi lama yang belum didukung.');
  }

  const result=await migrateLegacyDatabaseToAccount(value,{
    confirmed:true,
    backupPayload:confirmation.backupPayload
  });
  if(activeAccountUid!==value)throw new Error('Database akun belum aktif setelah migrasi. Preferensi tidak dipindahkan.');

  // Catat tahapan di database akun. Jika aplikasi berhenti di tengah,
  // pemanggilan ulang akan melanjutkan dari operasi yang idempoten.
  const setStage=async(stage,details={})=>{
    const db=await openDB();
    const t=db.transaction(['meta'],'readwrite');
    t.objectStore('meta').put({key:'legacy_migration_status',value:{stage,updatedAt:new Date().toISOString(),...details}});
    await new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Gagal menyimpan status migrasi.'));});
  };

  await setStage('database_completed',{databaseName:result.databaseName});
  const preferences=await migrateLegacyPreferencesToAccount(value,{confirmed:true});
  await setStage('completed',{
    databaseName:result.databaseName,
    copiedPreferences:preferences.copied,
    skippedPreferences:preferences.skipped,
    sourcePreserved:true
  });
  return {uid:value,database:result,preferences,status:'completed',sourcePreserved:true};
}

/** Logout hanya menutup ruang aktif; isi database tetap tersimpan. */
function closeAccountDatabase(){
  closeActiveDatabase();activeDBName=DB_NAME;activeAccountUid=null;
}
function getActiveAccountUid(){return activeAccountUid;}

async function tx(storeNames, mode='readonly'){
  const db = await openDB();
  return db.transaction(storeNames, mode);
}

// Hanya record data milik akun aktif yang masuk antrean. Metadata internal,
// preferensi UI, migrasi, seed, reset, dan restore tidak menjadi perubahan cloud.
function syncEligibleStore(storeName){
  return !!STORES[storeName] && !['meta','prefs'].includes(storeName);
}
function createSyncOutboxEntry(storeName,operation,rowOrId){
  const keyPath=STORES[storeName]?.keyPath||'id';
  const recordId=operation==='delete'
    ? rowOrId
    : rowOrId?.[keyPath];
  if(recordId===undefined||recordId===null||recordId==='') return null;
  const now=new Date().toISOString();
  return {
    id:'sync_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2),
    uid:activeAccountUid, store:storeName, recordId:String(recordId),
    operation, payload:operation==='upsert'?rowOrId:null,
    status:'pending', retryCount:0, createdAt:now, updatedAt:now,
    lastError:null
  };
}
function enqueueSyncChangeInTransaction(transaction,storeName,operation,rowOrId){
  if(!activeAccountUid||!syncEligibleStore(storeName)) return;
  const entry=createSyncOutboxEntry(storeName,operation,rowOrId);
  if(!entry) return;
  let queue=syncSequenceQueues.get(transaction);
  if(!queue){queue={uid:entry.uid,entries:[],started:false,ready:false,next:0,sequenceStore:null};syncSequenceQueues.set(transaction,queue);}
  if(queue.ready){
    entry.sequence=++queue.next;
    queue.sequenceStore.put({uid:queue.uid,value:queue.next});
    transaction.objectStore('sync_outbox').put(entry);
    return;
  }
  queue.entries.push(entry);
  if(queue.started) return;
  queue.started=true;
  queue.sequenceStore=transaction.objectStore('sync_sequence');
  const sequenceRequest=queue.sequenceStore.get(queue.uid);
  sequenceRequest.onsuccess=()=>{
    queue.next=Number(sequenceRequest.result?.value)||0;
    queue.ready=true;
    for(const queuedEntry of queue.entries){
      queuedEntry.sequence=++queue.next;
      transaction.objectStore('sync_outbox').put(queuedEntry);
    }
    queue.sequenceStore.put({uid:queue.uid,value:queue.next});
    queue.entries.length=0;
  };
}
async function getPendingSyncChanges(limit=100){
  if(!activeAccountUid) return [];
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox','sync_sequence'],'readonly');
    const request=t.objectStore('sync_outbox').index('uid').getAll(activeAccountUid);
    request.onsuccess=()=>{
      const rows=(request.result||[])
        .filter(row=>row.uid===activeAccountUid&&row.status==='pending')
        .sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)) || (Number(a.sequence)||0)-(Number(b.sequence)||0) || String(a.id).localeCompare(String(b.id)));
      resolve(rows.slice(0,Math.max(1,Math.min(500,Number(limit)||100))));
    };
    request.onerror=()=>reject(request.error||new Error('Gagal membaca antrean sinkronisasi.'));
  });
}
async function claimPendingSyncChanges(limit=100, leaseMs=60000){
  if(!activeAccountUid)return [];
  const uid=activeAccountUid,db=await openDB(),safeLimit=Math.max(1,Math.min(500,Number(limit)||100)),safeLease=Math.max(15000,Math.min(600000,Number(leaseMs)||60000));
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox'],'readwrite'),store=t.objectStore('sync_outbox');let claimed=[];
    const req=store.index('uid').getAll(uid);
    req.onsuccess=()=>{
      const now=Date.now(),rows=(req.result||[]).filter(x=>x.uid===uid&&((x.status==='pending'&&Number(x.nextAttemptAt||0)<=now)||(x.status==='processing'&&Number(x.leaseUntil||0)<=now)))
        .sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))||(Number(a.sequence)||0)-(Number(b.sequence)||0));
      const token='lease_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
      for(const row of rows.slice(0,safeLimit)){row.status='processing';row.leaseToken=token;row.leaseUntil=now+safeLease;row.updatedAt=new Date(now).toISOString();store.put(row);claimed.push(row);}
    };
    req.onerror=()=>{try{t.abort();}catch(_){}};
    t.oncomplete=()=>resolve(claimed);t.onerror=()=>reject(t.error||new Error('Gagal mengambil antrean sinkronisasi.'));
    t.onabort=()=>reject(t.error||new Error('Pengambilan antrean sinkronisasi dibatalkan.'));
  });
}
async function acknowledgeSyncChanges(ids,leaseToken){
  if(!activeAccountUid||!Array.isArray(ids)||!ids.length||!leaseToken) return 0;
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox','sync_sequence'],'readwrite');
    const store=t.objectStore('sync_outbox');
    let removed=0,remaining=ids.length;
    if(!remaining){resolve(0);return;}
    for(const id of ids){
      const request=store.get(id);
      request.onsuccess=()=>{
        const row=request.result;
        if(row&&row.uid===activeAccountUid&&row.status==='processing'&&row.leaseToken===leaseToken){store.delete(id);removed++;}
        remaining--;
      };
      request.onerror=()=>{try{t.abort();}catch(_){}};
    }
    t.oncomplete=()=>resolve(removed);
    t.onerror=()=>reject(t.error||new Error('Gagal menyelesaikan antrean sinkronisasi.'));
    t.onabort=()=>reject(t.error||new Error('Penyelesaian antrean sinkronisasi dibatalkan.'));
  });
}
async function markSyncChangeFailed(id,error,leaseToken){
  if(!activeAccountUid||!id||!leaseToken) return false;
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox'],'readwrite');
    const store=t.objectStore('sync_outbox');
    let updated=false;
    const request=store.get(id);
    request.onsuccess=()=>{
      const row=request.result;
      if(row&&row.uid===activeAccountUid&&row.status==='processing'&&row.leaseToken===leaseToken){
        row.retryCount=(Number(row.retryCount)||0)+1;
        row.lastError=String(error?.message||error||'Kesalahan sinkronisasi').slice(0,500);
        const retryDelay=Math.min(60*60*1000,5000*Math.pow(2,Math.min(row.retryCount-1,10)));
        row.nextAttemptAt=Date.now()+retryDelay;
        row.updatedAt=new Date().toISOString();
        row.status='pending';row.leaseToken=null;row.leaseUntil=null;
        store.put(row);updated=true;
      }
    };
    request.onerror=()=>{try{t.abort();}catch(_){}};
    t.oncomplete=()=>resolve(updated);
    t.onerror=()=>reject(t.error||new Error('Gagal memperbarui antrean sinkronisasi.'));
    t.onabort=()=>reject(t.error||new Error('Pembaruan antrean sinkronisasi dibatalkan.'));
  });
}
// Konflik revisi bukan kegagalan jaringan: karantina permanen sampai resolusi
// eksplisit agar retry otomatis tidak menimpa perubahan perangkat lain.
async function markSyncChangeConflict(id,error,leaseToken,remoteRevision=null){
  if(!activeAccountUid||!id||!leaseToken)return false;
  const uid=activeAccountUid,db=await openDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox'],'readwrite'),store=t.objectStore('sync_outbox');
    let updated=false;
    const request=store.get(id);
    request.onsuccess=()=>{
      const row=request.result;
      if(row&&row.uid===uid&&row.status==='processing'&&row.leaseToken===leaseToken){
        row.status='conflict';row.lastError=String(error?.message||error||'Konflik revisi cloud').slice(0,500);
        row.conflictAt=new Date().toISOString();row.remoteRevision=remoteRevision;
        row.leaseToken=null;row.leaseUntil=null;row.updatedAt=new Date().toISOString();
        store.put(row);updated=true;
      }
    };
    request.onerror=()=>{try{t.abort();}catch(_){}};
    t.oncomplete=()=>resolve(updated);
    t.onerror=()=>reject(t.error||new Error('Gagal mengarantina konflik sinkronisasi.'));
    t.onabort=()=>reject(t.error||new Error('Karantina konflik sinkronisasi dibatalkan.'));
  });
}
async function listSyncConflicts(limit=100){
  if(!activeAccountUid)return [];
  const uid=activeAccountUid,db=await openDB(),safeLimit=Math.max(1,Math.min(500,Number(limit)||100));
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox'],'readonly');
    const request=t.objectStore('sync_outbox').index('uid').getAll(uid);
    request.onsuccess=()=>resolve((request.result||[])
      .filter(row=>row.uid===uid&&row.status==='conflict')
      .sort((a,b)=>String(a.conflictAt||'').localeCompare(String(b.conflictAt||'')))
      .slice(0,safeLimit));
    request.onerror=()=>reject(request.error||new Error('Gagal membaca konflik sinkronisasi.'));
  });
}
window.markSyncChangeConflict=markSyncChangeConflict;
window.listSyncConflicts=listSyncConflicts;
function syncBaselineId(uid,storeName,recordId){
  return JSON.stringify([uid,storeName,String(recordId)]);
}

/** Baseline hanya boleh ditulis setelah server mengonfirmasi versi remote. */
async function putSyncBaseline(storeName,recordId,remoteRecord,remoteVersion=null,remoteUpdatedAt=null){
  if(!activeAccountUid)throw new Error('Akun Firebase belum aktif.');
  if(!syncEligibleStore(storeName))throw new Error('Store tidak diizinkan untuk baseline sinkronisasi.');
  if(typeof recordId!=='string'||!recordId)throw new Error('ID record baseline tidak valid.');
  if(remoteRecord!==null){
    if(!remoteRecord||typeof remoteRecord!=='object'||Array.isArray(remoteRecord))
      throw new Error('Snapshot baseline tidak valid.');
    const keyPath=STORES[storeName].keyPath;
    if(remoteRecord[keyPath]===undefined||String(remoteRecord[keyPath])!==recordId)
      throw new Error('ID snapshot baseline tidak cocok.');
  }
  const uid=activeAccountUid,db=await openDB();
  const row={id:syncBaselineId(uid,storeName,recordId),uid,store:storeName,recordId,
    snapshot:remoteRecord===null?null:remoteRecord,remoteVersion:remoteVersion===undefined?null:remoteVersion,
    remoteUpdatedAt:remoteUpdatedAt||null,confirmedAt:new Date().toISOString()};
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_baseline'],'readwrite');
    t.objectStore('sync_baseline').put(row);
    t.oncomplete=()=>resolve(row);
    t.onerror=()=>reject(t.error||new Error('Gagal menyimpan baseline sinkronisasi.'));
    t.onabort=()=>reject(t.error||new Error('Penyimpanan baseline dibatalkan.'));
  });
}
async function getSyncBaseline(storeName,recordId){
  if(!activeAccountUid)return null;
  if(!syncEligibleStore(storeName))throw new Error('Store tidak diizinkan untuk baseline sinkronisasi.');
  const uid=activeAccountUid,db=await openDB(),id=syncBaselineId(uid,storeName,String(recordId));
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_baseline'],'readonly');
    const request=t.objectStore('sync_baseline').get(id);
    request.onsuccess=()=>{const row=request.result;resolve(row&&row.uid===uid?row:null);};
    request.onerror=()=>reject(request.error||new Error('Gagal membaca baseline sinkronisasi.'));
  });
}
async function deleteSyncBaseline(storeName,recordId){
  if(!activeAccountUid)return false;
  if(!syncEligibleStore(storeName))throw new Error('Store tidak diizinkan untuk baseline sinkronisasi.');
  const uid=activeAccountUid,db=await openDB(),id=syncBaselineId(uid,storeName,String(recordId));
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_baseline'],'readwrite');
    t.objectStore('sync_baseline').delete(id);
    t.oncomplete=()=>resolve(true);
    t.onerror=()=>reject(t.error||new Error('Gagal menghapus baseline sinkronisasi.'));
    t.onabort=()=>reject(t.error||new Error('Penghapusan baseline dibatalkan.'));
  });
}
async function listSyncBaselines(storeName=null,limit=500){
  if(!activeAccountUid)return [];
  if(storeName!==null&&!syncEligibleStore(storeName))throw new Error('Store tidak diizinkan untuk baseline sinkronisasi.');
  const uid=activeAccountUid,db=await openDB(),safeLimit=Math.max(1,Math.min(2000,Number(limit)||500));
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_baseline'],'readonly');
    const request=t.objectStore('sync_baseline').index('uid').getAll(uid);
    request.onsuccess=()=>resolve((request.result||[])
      .filter(row=>row.uid===uid&&(!storeName||row.store===storeName))
      .sort((a,b)=>String(a.store).localeCompare(String(b.store))||String(a.recordId).localeCompare(String(b.recordId)))
      .slice(0,safeLimit));
    request.onerror=()=>reject(request.error||new Error('Gagal membaca daftar baseline sinkronisasi.'));
  });
}

async function getSyncOutboxStats(){
  if(!activeAccountUid) return {uid:null,pending:0,total:0};
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['sync_outbox','sync_sequence'],'readonly');
    const request=t.objectStore('sync_outbox').index('uid').getAll(activeAccountUid);
    request.onsuccess=()=>{
      const rows=request.result||[];
      resolve({uid:activeAccountUid,total:rows.length,pending:rows.filter(x=>x.status==='pending').length,processing:rows.filter(x=>x.status==='processing').length,conflicts:rows.filter(x=>x.status==='conflict').length});
    };
    request.onerror=()=>reject(request.error||new Error('Gagal membaca status antrean sinkronisasi.'));
  });
}

async function getOne(store, id){
    if(id === null || id === undefined || id === '') {
    return null;
  }
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction([store], 'readonly');
    const req = t.objectStore(store).get(id);
    req.onsuccess = () => res(req.result || null);
    req.onerror = () => rej(req.error);
    // Jangan tutup transaksi manual, biarkan browser yang menutupnya
  });
}

async function getAll(store){
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction([store], 'readonly');
    const req = t.objectStore(store).getAll();
    req.onsuccess = () => res(req.result || []);
    req.onerror = () => rej(req.error);
  });
}

function databaseError(error, fallback='Operasi database gagal'){
  if(error && (error.name==='QuotaExceededError' || error.code===22 || error.code===1014)){
    const e=new Error('Penyimpanan perangkat penuh. Kosongkan ruang atau ekspor backup, lalu coba lagi. Data lama tidak dihapus otomatis.');
    e.name='QuotaExceededError'; return e;
  }
  return error instanceof Error ? error : new Error(fallback);
}

async function assertSeasonWritable(seasonId){
  if(seasonId===null||seasonId===undefined||seasonId==='') return;
  const season=await getOne('seasons',seasonId);
  if(season && (season.status==='diarsipkan'||season.archivedAt)) throw new Error('Musim ini sudah diarsipkan dan bersifat baca-saja.');
}
async function assertRecordWritable(store,objOrId){
  if(store==='seasons'){
    const row=typeof objOrId==='object'?objOrId:await getOne('seasons',objOrId);
    if(row&&(row.status==='diarsipkan'||row.archivedAt)) throw new Error('Arsip musim tidak dapat diubah.');
    return;
  }
  const row=typeof objOrId==='object'?objOrId:await getOne(store,objOrId);
  if(row?.seasonId!==undefined) await assertSeasonWritable(row.seasonId);
}

// Apply only cloud records that are absent locally. Existing identical records
// are retained; differing IDs abort the whole transaction. No outbox events are
// generated because these rows originate from the server.
async function applyCloudRecordsSafely(input={}){
  const uid=input.uid;
  if(!activeAccountUid||uid!==activeAccountUid)throw new Error('Penerapan cloud ditolak: UID tidak cocok dengan akun aktif.');
  if(typeof isAccountDatabaseReady!=='function'||!(await isAccountDatabaseReady(uid)))
    throw new Error('Penerapan cloud ditahan: migrasi dan verifikasi database akun belum selesai.');
  if(!input.records||typeof input.records!=='object'||Array.isArray(input.records))
    throw new Error('Paket record cloud tidak valid.');
  const allowed=Object.keys(STORES).filter(name=>!['meta','prefs'].includes(name));
  // Metadata pemilik dibaca dalam transaksi yang sama agar pergantian akun
  // atau database yang salah tidak dapat menerima record cloud.
  const names=[...allowed,'meta','sync_baseline'];
  const db=await openDB();
  if(activeAccountUid!==uid)throw new Error('Akun berubah sebelum penerapan data cloud.');
  return new Promise((resolve,reject)=>{
    let t,failed=false;
    try{t=db.transaction(names,'readwrite');}catch(error){reject(error);return;}
    const fail=()=>{if(failed)return;failed=true;try{t.abort();}catch(_){}};
    const local={}, incoming={}, pending=[], baselinePending=[];
    try{
      for(const store of allowed){
        const rows=input.records[store]===undefined?[]:input.records[store];
        if(!Array.isArray(rows))throw new Error('Data cloud '+store+' harus berupa array.');
        const seen=new Set(), keyPath=STORES[store].keyPath;
        incoming[store]=[];
        for(const item of rows){
          const record=item?.record;
          if(!record||typeof record!=='object'||Array.isArray(record)||
            record[keyPath]===undefined||record[keyPath]===null||record[keyPath]==='')
            throw new Error('Record cloud pada '+store+' tidak valid.');
          const id=String(record[keyPath]);
          if(seen.has(id))throw new Error('ID cloud ganda pada '+store+': '+id);
          seen.add(id);
          incoming[store].push({record,id,remoteVersion:item.remoteVersion??null,remoteUpdatedAt:item.remoteUpdatedAt??null});
        }
      }
    }catch(error){fail();reject(error);return;}
    let remaining=allowed.length+1;
    const onRead=()=>{
      if(--remaining!==0||failed)return;
      try{
        const ownerRow=(local.__meta||[]).find(row=>row?.key==='account_owner_uid');
        if(ownerRow?.value!==uid)throw new Error('Penerapan cloud ditolak: pemilik database tidak cocok.');
        const merged={};
        for(const store of allowed){
          const keyPath=STORES[store].keyPath;
          const map=new Map((local[store]||[]).map(row=>[String(row[keyPath]),row]));
          for(const item of incoming[store]){
            const existing=map.get(item.id);
            if(existing){
              const sort=v=>v&&typeof v==='object'&&!Array.isArray(v)
                ?Object.keys(v).sort().reduce((o,k)=>(o[k]=sort(v[k]),o),{})
                :Array.isArray(v)?v.map(sort):v;
              if(JSON.stringify(sort(existing))!==JSON.stringify(sort(item.record)))
                throw new Error('Konflik data: '+store+' ID '+item.id+' sudah ada dengan isi berbeda.');
            }else{
              map.set(item.id,item.record);
              pending.push({store,...item});
            }
            // Baseline dicatat juga untuk record identik yang sudah ada lokal.
            // Ini penting agar perubahan berikutnya dapat dibandingkan 3-arah.
            baselinePending.push({store,...item});
          }
          merged[store]=Array.from(map.values());
        }
        const audit=auditBackupRelations({data:merged});
        if(audit.count)throw new Error('Penerapan cloud dihentikan: ditemukan '+audit.count+' relasi data yang tidak valid.');
        if(activeAccountUid!==uid)throw new Error('Akun berubah selama penerapan data cloud.');
        const baselineStore=t.objectStore('sync_baseline');
        for(const item of pending)t.objectStore(item.store).put(item.record);
        for(const item of baselinePending){
          const baselineId=syncBaselineId(uid,item.store,item.id);
          baselineStore.put({id:baselineId,uid,store:item.store,recordId:item.id,
            snapshot:item.record,remoteVersion:item.remoteVersion,
            remoteUpdatedAt:item.remoteUpdatedAt,confirmedAt:new Date().toISOString()});
        }
      }catch(error){fail();reject(error);}
    };
    const ownerRequest=t.objectStore('meta').get('account_owner_uid');
    ownerRequest.onsuccess=()=>{local.__meta=[ownerRequest.result].filter(Boolean);onRead();};
    ownerRequest.onerror=()=>{fail();};
    for(const store of allowed){
      const request=t.objectStore(store).getAll();
      request.onsuccess=()=>{local[store]=request.result||[];onRead();};
      request.onerror=()=>{fail();};
    }
    t.oncomplete=()=>resolve({uid,inserted:pending.length,baselinesWritten:baselinePending.length,stores:[...new Set(pending.map(x=>x.store))],outboxGenerated:false});
    t.onerror=()=>{};
    t.onabort=()=>reject(new Error(failed?'Penerapan cloud dibatalkan karena konflik/validasi.':'Transaksi penerapan cloud gagal.'));
  });
}
window.applyCloudRecordsSafely=applyCloudRecordsSafely;

async function put(store, obj, options={}){
  await assertRecordWritable(store,obj);
  const stores=activeAccountUid&&syncEligibleStore(store)?[store,'sync_outbox','sync_sequence']:[store]
  const t = await tx(stores, 'readwrite');
  return new Promise((resolve, reject) => {
    let requestError=null, settled=false;
    const fail=err=>{ if(settled)return; settled=true; reject(databaseError(err,'Gagal menyimpan data')); };
    let r;
    try {
      r=t.objectStore(store).put(obj);
      if(options.sync!==false) enqueueSyncChangeInTransaction(t,store,'upsert',obj);
    } catch(error){ try{t.abort();}catch(_){} fail(error); return; }
    r.onerror=()=>{ requestError=r.error; try{t.abort();}catch(_){} };
    t.oncomplete=()=>{ if(settled)return; settled=true; resolve(obj); };
    t.onabort=()=>fail(requestError||t.error||new Error('Transaksi penyimpanan dibatalkan'));
    t.onerror=()=>{ requestError=requestError||t.error; };
  });
}

async function putMany(store, arr, options={}){
  const rows=Array.isArray(arr)?arr:[];
  for(const row of rows) await assertRecordWritable(store,row);
  const stores=activeAccountUid&&syncEligibleStore(store)?[store,'sync_outbox','sync_sequence']:[store]
  const t = await tx(stores, 'readwrite');
  return new Promise((resolve, reject) => {
    let requestError=null, settled=false;
    const fail=err=>{ if(settled)return; settled=true; reject(databaseError(err,'Gagal menyimpan beberapa data')); };
    const os=t.objectStore(store);
    try {
      for(const o of rows){os.put(o);if(options.sync!==false) enqueueSyncChangeInTransaction(t,store,'upsert',o);}
    } catch(error){ try{t.abort();}catch(_){} fail(error); return; }
    t.oncomplete=()=>{ if(settled)return; settled=true; resolve(rows); };
    t.onerror=()=>{ requestError=t.error; };
    t.onabort=()=>fail(requestError||t.error||new Error('Transaksi penyimpanan dibatalkan'));
  });
}

async function del(store, id){
  await assertRecordWritable(store,id);
  const stores=activeAccountUid&&syncEligibleStore(store)?[store,'sync_outbox','sync_sequence']:[store];
  const t = await tx(stores, 'readwrite');
  return new Promise((resolve, reject) => {
    let requestError=null, settled=false, existed=false;
    const fail=err=>{ if(settled)return; settled=true; reject(databaseError(err,'Gagal menghapus data')); };
    try{
      const os=t.objectStore(store), read=os.get(id);
      read.onsuccess=()=>{
        if(!read.result) return;
        existed=true;
        try{os.delete(id);if(activeAccountUid&&syncEligibleStore(store))enqueueSyncChangeInTransaction(t,store,'delete',id);}
        catch(error){requestError=error;try{t.abort();}catch(_){}}
      };
      read.onerror=()=>{requestError=read.error;try{t.abort();}catch(_){}};
    }catch(error){try{t.abort();}catch(_){}fail(error);return;}
    t.oncomplete=()=>{if(settled)return;settled=true;resolve(existed);};
    t.onerror=()=>{requestError=requestError||t.error;};
    t.onabort=()=>fail(requestError||t.error||new Error('Transaksi penghapusan dibatalkan'));
  });
}

/* Penghapusan aman master dan data finansial.
 * Semua pemeriksaan relasi dan perubahan dilakukan dalam satu transaksi IDB.
 */
function deletePestIfUnreferenced(id){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t, failure=null;
    try{t=db.transaction(['pests','incidences','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const abort=message=>{failure=new Error(message);try{t.abort();}catch(_){}};
    const master=t.objectStore('pests').get(id);
    master.onerror=()=>abort('Gagal membaca data hama/penyakit.');
    master.onsuccess=()=>{
      if(!master.result){abort('Data hama/penyakit tidak ditemukan.');return;}
      const req=t.objectStore('incidences').getAll();
      req.onerror=()=>abort('Gagal memeriksa riwayat kejadian OPT.');
      req.onsuccess=()=>{
        if((req.result||[]).some(row=>String(row.refId)===String(id))){abort('Data masih digunakan dalam riwayat kejadian. Hapus atau ubah referensi kejadian terlebih dahulu.');return;}
        enqueueSyncChangeInTransaction(t,'pests','delete',id);t.objectStore('pests').delete(id);
      };
    };
    t.oncomplete=()=>resolve(true);
    t.onerror=()=>{failure=failure||t.error;};
    t.onabort=()=>reject(databaseError(failure||t.error||new Error('Penghapusan dibatalkan'),'Penghapusan hama/penyakit gagal'));
  }));
}

function deleteMasterIfUnreferenced(storeName, id){
  const configs={
    commodities:{stores:['commodities','varieties','seasons','sops'], checks:[
      ['varieties', rows=>rows.some(r=>String(r.commodityId)===String(id)), 'Komoditas masih digunakan oleh varietas.'],
      ['seasons', rows=>rows.some(r=>String(r.commodityId)===String(id)), 'Komoditas masih digunakan oleh musim tanam.'],
      ['sops', rows=>rows.some(r=>String(r.commodityId)===String(id)), 'Komoditas masih digunakan oleh SOP.']
    ]},
    varieties:{stores:['varieties','seasons','sops'], checks:[
      ['seasons', rows=>rows.some(r=>String(r.varietyId)===String(id)), 'Varietas masih digunakan oleh musim tanam.'],
      ['sops', rows=>rows.some(r=>String(r.varietyId)===String(id)), 'Varietas masih digunakan oleh SOP.']
    ]},
    fertilizers:{stores:['fertilizers','mixed_recipes','sop_items','activities','inventory','nutrition_hist'], checks:[
      ['mixed_recipes', rows=>rows.some(recipe=>(recipe.phases||[]).some(phase=>(phase.items||[]).some(item=>String(item.fertId)===String(id)||String(item.productId||'')===`fertilizer:${id}`))), 'Pupuk masih digunakan dalam resep campuran.'],
      ['sop_items', rows=>rows.some(row=>(row.products||[]).some(product=>String(product.productId||'')===`fertilizer:${id}` || ((product.recipeSnapshot?.items||[]).some(item=>String(item.fertId)===String(id)) || (product.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`fertilizer:${id}`)))), 'Pupuk masih digunakan dalam item SOP.'],
      ['activities', rows=>rows.some(row=>(row.products||[]).some(product=>String(product.productId||'')===`fertilizer:${id}` || (product.recipeSnapshot?.items||[]).some(item=>String(item.fertId)===String(id)) || (product.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`fertilizer:${id}`)) || (row.mixedRecipes||[]).some(recipe=>(recipe.items||[]).some(item=>String(item.fertId)===String(id))) || (row.mixedRecipeSnapshot?.items||[]).some(item=>String(item.fertId)===String(id)) || (row.sprayRecipes||[]).some(recipe=>(recipe.items||[]).some(item=>String(item.productId||'')===`fertilizer:${id}`)) || (row.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`fertilizer:${id}`)), 'Pupuk masih digunakan dalam jadwal atau riwayat aktivitas.'],
      ['inventory', rows=>rows.some(row=>String(row.productId||'')===`fertilizer:${id}` || String(row.fertilizerId||'')===String(id)), 'Pupuk masih terhubung dengan barang Inventory.'],
      ['nutrition_hist', rows=>rows.some(row=>JSON.stringify(row).includes(`fertilizer:${id}`)), 'Pupuk masih tercatat dalam riwayat nutrisi.']
    ]},
    pesticides:{stores:['pesticides','mixed_recipes','sop_items','activities','inventory'], checks:[
      ['mixed_recipes', rows=>rows.some(recipe=>(recipe.phases||[]).some(phase=>(phase.items||[]).some(item=>String(item.productId||'')===`pesticide:${id}`))), 'Pestisida masih digunakan dalam resep penyemprotan.'],
      ['sop_items', rows=>rows.some(row=>(row.products||[]).some(product=>String(product.productId||'')===`pesticide:${id}` || (product.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`pesticide:${id}`))), 'Pestisida masih digunakan dalam item SOP.'],
      ['activities', rows=>rows.some(row=>(row.products||[]).some(product=>String(product.productId||'')===`pesticide:${id}` || (product.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`pesticide:${id}`)) || (row.sprayRecipes||[]).some(recipe=>(recipe.items||[]).some(item=>String(item.productId||'')===`pesticide:${id}`)) || (row.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`pesticide:${id}`)), 'Pestisida masih digunakan dalam jadwal atau riwayat aktivitas.'],
      ['inventory', rows=>rows.some(row=>String(row.productId||'')===`pesticide:${id}`), 'Pestisida masih terhubung dengan barang Inventory.']
    ]},
    zpts:{stores:['zpts','mixed_recipes','sop_items','activities','inventory'], checks:[
      ['mixed_recipes', rows=>rows.some(recipe=>(recipe.phases||[]).some(phase=>(phase.items||[]).some(item=>String(item.productId||'')===`zpt:${id}`))), 'ZPT masih digunakan dalam resep penyemprotan.'],
      ['sop_items', rows=>rows.some(row=>(row.products||[]).some(product=>String(product.productId||'')===`zpt:${id}` || (product.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`zpt:${id}`))), 'ZPT masih digunakan dalam item SOP.'],
      ['activities', rows=>rows.some(row=>(row.products||[]).some(product=>String(product.productId||'')===`zpt:${id}` || (product.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`zpt:${id}`)) || (row.sprayRecipes||[]).some(recipe=>(recipe.items||[]).some(item=>String(item.productId||'')===`zpt:${id}`)) || (row.sprayRecipeSnapshot?.items||[]).some(item=>String(item.productId||'')===`zpt:${id}`)), 'ZPT masih digunakan dalam jadwal atau riwayat aktivitas.'],
      ['inventory', rows=>rows.some(row=>String(row.productId||'')===`zpt:${id}`), 'ZPT masih terhubung dengan barang Inventory.']
    ]}
  };
  const config=configs[storeName];
  if(!config) return Promise.reject(new Error('Jenis master tidak didukung untuk penghapusan aman.'));
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t, failure=null, found=false;
    try{t=db.transaction([...config.stores,'sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const abort=message=>{failure=new Error(message);try{t.abort();}catch(_){}};
    const masterReq=t.objectStore(storeName).get(id);
    let pending=config.checks.length;
    masterReq.onerror=()=>abort('Gagal membaca data master.');
    masterReq.onsuccess=()=>{
      found=!!masterReq.result;
      if(!found){abort('Data master tidak ditemukan.');return;}
      if(!pending){enqueueSyncChangeInTransaction(t,storeName,'delete',id);t.objectStore(storeName).delete(id);return;}
      for(const [relatedStore, predicate, message] of config.checks){
        const req=t.objectStore(relatedStore).getAll();
        req.onerror=()=>abort('Gagal memeriksa relasi '+relatedStore+'.');
        req.onsuccess=()=>{
          if(predicate(req.result||[])){abort(message);return;}
          pending--;
          if(pending===0){enqueueSyncChangeInTransaction(t,storeName,'delete',id);t.objectStore(storeName).delete(id);}
        };
      }
    };
    t.oncomplete=()=>resolve(true);
    t.onerror=()=>{failure=failure||t.error;};
    t.onabort=()=>reject(databaseError(failure||t.error||new Error('Penghapusan dibatalkan'),'Penghapusan master gagal'));
  }));
}

function deleteArchivedInventoryIfUnused(inventoryId){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t,failure=null;
    try{t=db.transaction(['inventory','inv_tx','activities','costs','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const abort=message=>{failure=new Error(message);try{t.abort();}catch(_){}};
    const req=t.objectStore('inventory').get(inventoryId);
    req.onerror=()=>abort('Gagal membaca barang Inventory.');
    req.onsuccess=()=>{
      const item=req.result;
      if(!item){abort('Barang Inventory tidak ditemukan.');return;}
      if(item.active!==false&&item.archived!==true){abort('Barang harus diarsipkan sebelum dihapus permanen.');return;}
      let pending=3,used=false;
      const finish=()=>{if(--pending!==0)return;if(used){abort('Barang sudah memiliki riwayat atau pernah digunakan. Data tidak boleh dihapus permanen.');return;}enqueueSyncChangeInTransaction(t,'inventory','delete',inventoryId);t.objectStore('inventory').delete(inventoryId);};
      const checks=[['inv_tx',rows=>rows.some(x=>String(x.inventoryId)===String(inventoryId))],['activities',rows=>rows.some(x=>(x.realization?.inventoryUsages||[]).some(u=>String(u.inventoryId)===String(inventoryId)))],['costs',rows=>rows.some(x=>(x.inventoryBreakdown||[]).some(u=>String(u.inventoryId)===String(inventoryId)))]];
      for(const [store,predicate] of checks){const q=t.objectStore(store).getAll();q.onerror=()=>abort('Gagal memeriksa riwayat '+store+'.');q.onsuccess=()=>{if(predicate(q.result||[]))used=true;finish();};}
    };
    t.oncomplete=()=>resolve(true);t.onerror=()=>{failure=failure||t.error;};t.onabort=()=>reject(databaseError(failure||t.error||new Error('Penghapusan dibatalkan'),'Gagal menghapus barang Inventory'));
  }));
}

function recalculatePendingSOPRecipeActivities(activityStore, seasonId, activePopulation, syncTransaction=null){
  const request=activityStore.getAll();
  request.onerror=()=>{try{activityStore.transaction.abort();}catch(_){}};
  request.onsuccess=()=>{
    const rows=request.result||[];
    for(const activity of rows){
      if(String(activity.seasonId)!==String(seasonId) ||
         activity.source!=='sop' ||
         activity.sopItemId===null || activity.sopItemId===undefined ||
         activity.status==='selesai' || activity.realizedAt || activity.realization) continue;
      const products=Array.isArray(activity.products)?activity.products:null;
      if(!products || !products.some(p=>p && p.recipeSnapshot && Array.isArray(p.recipeSnapshot.items))) continue;
      const oldRecipes=Array.isArray(activity.mixedRecipes)?activity.mixedRecipes:[];
      const oldWaterText=oldRecipes.map(r=>`${fmtNum(r.waterPerPlant,0)} ml/tanaman (${fmtNum(r.totalWaterL,2)} L total @ ${fmtNum(r.population,0)} tanaman)`).join('; ');
      const updatedProducts=products.map(product=>{
        if(!product || !product.recipeSnapshot || !Array.isArray(product.recipeSnapshot.items)) return product;
        const snapshot={...product.recipeSnapshot};
        const items=snapshot.items;
        const ratios=items.map(item=>Number(item.ratio)||0);
        if(!items.length || ratios.some(r=>r<=0)) return product;
        const totalRatio=ratios.reduce((sum,r)=>sum+r,0);
        let dosePerPlant=Number(snapshot.dosePerPlant)||0;
        if(dosePerPlant<=0) dosePerPlant=items.reduce((sum,item)=>sum+(Number(item.gramsPerPlant)||0),0);
        if(dosePerPlant<=0) return product;
        const population=Math.max(0,Number(activePopulation)||0);
        const waterPerPlant=Number(snapshot.waterPerPlant)||0;
        snapshot.population=population;
        snapshot.dosePerPlant=dosePerPlant;
        snapshot.totalMixGrams=dosePerPlant*population;
        snapshot.totalWaterL=waterPerPlant*population/1000;
        snapshot.items=items.map((item,index)=>{
          const gramsPerPlant=(ratios[index]/totalRatio)*dosePerPlant;
          return {...item,gramsPerPlant,gramsTotal:gramsPerPlant*population};
        });
        return {...product,recipeSnapshot:snapshot};
      });
      const recipes=updatedProducts.filter(p=>p && p.recipeId && p.recipeSnapshot).map(p=>({...p.recipeSnapshot}));
      if(!recipes.length) continue;
      const doseText=updatedProducts.map(p=>{
        if(p && p.recipeSnapshot && Array.isArray(p.recipeSnapshot.items))
          return p.recipeSnapshot.items.map(item=>`${item.name}: ${fmtNum(item.gramsTotal,2)} g`).join(', ');
        return p && p.dose ? `${p.name}: ${p.dose}` : (p?.name||'');
      }).filter(Boolean).join('; ');
      const waterText=recipes.map(r=>`${fmtNum(r.waterPerPlant,0)} ml/tanaman (${fmtNum(r.totalWaterL,2)} L total @ ${fmtNum(r.population,0)} tanaman)`).join('; ');
      const next={...activity,products:updatedProducts,mixedRecipes:recipes};
      if(doseText) next.dose=doseText;
      if(!activity.waterVolume || activity.waterVolume===oldWaterText) next.waterVolume=waterText;
      activityStore.put(next);if(syncTransaction)enqueueSyncChangeInTransaction(syncTransaction,'activities','upsert',next);
    }
  };
}

function saveMonitoringRecord(record){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t,failure=null,updated=null;
    try{t=db.transaction(['monitorings','seasons','activities','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const abort=m=>{failure=new Error(m);try{t.abort();}catch(_){}};
    const ms=t.objectStore('monitorings'),ss=t.objectStore('seasons'),as=t.objectStore('activities'),sr=ss.get(record.seasonId);
    sr.onerror=()=>abort('Gagal membaca musim tanam.');
    sr.onsuccess=()=>{
      const season=sr.result;if(!season){abort('Musim tanam tidak ditemukan.');return;}
      if(season.status==='diarsipkan'||season.archivedAt){abort('Musim sudah diarsipkan dan datanya hanya dapat dibaca.');return;}
      const q=ms.getAll();q.onerror=()=>abort('Gagal membaca monitoring.');
      q.onsuccess=()=>{
        const rows=q.result||[],old=rows.find(x=>String(x.id)===String(record.id));
        const deaths=Number(record.deaths||0);if(!Number.isInteger(deaths)||deaths<0){abort('Jumlah tanaman mati harus bilangan bulat ≥ 0.');return;}
        const others=rows.filter(x=>String(x.seasonId)===String(record.seasonId)&&String(x.id)!==String(record.id));
        const otherDeaths=others.reduce((n,x)=>n+Math.max(0,Number(x.deaths)||0),0);
        const initial=Number.isFinite(Number(season.initialPopulation))?Number(season.initialPopulation):(Number(season.population||0)+otherDeaths+Number(old?.deaths||0));
        if(otherDeaths+deaths>initial){abort('Jumlah tanaman mati melebihi populasi awal musim.');return;}
        ms.put(record);enqueueSyncChangeInTransaction(t,'monitorings','upsert',record);updated={...season,initialPopulation:initial,population:initial-otherDeaths-deaths,populationUpdatedAt:new Date().toISOString()};ss.put(updated);enqueueSyncChangeInTransaction(t,'seasons','upsert',updated);recalculatePendingSOPRecipeActivities(as,record.seasonId,updated.population,t);
      };
    };
    t.oncomplete=()=>resolve({season:updated});t.onerror=()=>{failure=failure||t.error;};t.onabort=()=>reject(databaseError(failure||t.error||new Error('Transaksi dibatalkan'),'Gagal menyimpan monitoring'));
  }));
}

function deleteMonitoringRecord(recordId){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t,failure=null;
    try{t=db.transaction(['monitorings','seasons','activities','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const abort=m=>{failure=new Error(m);try{t.abort();}catch(_){}};
    const ms=t.objectStore('monitorings'),ss=t.objectStore('seasons'),as=t.objectStore('activities'),q=ms.getAll();
    q.onerror=()=>abort('Gagal membaca monitoring.');
    q.onsuccess=()=>{
      const rows=q.result||[],record=rows.find(x=>String(x.id)===String(recordId));if(!record){abort('Catatan monitoring tidak ditemukan.');return;}
      const sr=ss.get(record.seasonId);sr.onerror=()=>abort('Gagal membaca musim tanam.');
      sr.onsuccess=()=>{
        const season=sr.result;if(!season){abort('Musim tanam tidak ditemukan.');return;}
        if(season.status==='diarsipkan'||season.archivedAt){abort('Musim sudah diarsipkan dan datanya hanya dapat dibaca.');return;}
        const remain=rows.filter(x=>String(x.seasonId)===String(record.seasonId)&&String(x.id)!==String(recordId));
        const deaths=remain.reduce((n,x)=>n+Math.max(0,Number(x.deaths)||0),0);
        const initial=Number.isFinite(Number(season.initialPopulation))?Number(season.initialPopulation):(Number(season.population||0)+deaths+Number(record.deaths||0));
        if(deaths>initial){abort('Rekonsiliasi populasi tidak valid.');return;}
        enqueueSyncChangeInTransaction(t,'monitorings','delete',recordId);ms.delete(recordId);const updated={...season,initialPopulation:initial,population:initial-deaths,populationUpdatedAt:new Date().toISOString()};ss.put(updated);enqueueSyncChangeInTransaction(t,'seasons','upsert',updated);recalculatePendingSOPRecipeActivities(as,record.seasonId,updated.population,t);
      };
    };
    t.oncomplete=()=>resolve(true);t.onerror=()=>{failure=failure||t.error;};t.onabort=()=>reject(databaseError(failure||t.error||new Error('Transaksi dibatalkan'),'Gagal menghapus monitoring'));
  }));
}

function archiveInventoryItem(inventoryId){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t, failure=null, item=null, hasHistory=false;
    try{t=db.transaction(['inventory','inv_tx','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const abort=message=>{failure=new Error(message);try{t.abort();}catch(_){}};
    const req=t.objectStore('inventory').get(inventoryId);
    req.onerror=()=>abort('Gagal membaca barang Inventory.');
    req.onsuccess=()=>{
      item=req.result;
      if(!item){abort('Barang Inventory tidak ditemukan.');return;}
      const txReq=t.objectStore('inv_tx').index('inventoryId').getAll(inventoryId);
      txReq.onerror=()=>abort('Gagal memeriksa riwayat transaksi barang.');
      txReq.onsuccess=()=>{
        hasHistory=(txReq.result||[]).length>0;
        // Selalu arsipkan, bukan hapus permanen, agar referensi riwayat tetap utuh.
        const updated={...item,active:false,archived:true,archivedAt:todayISO()};
        t.objectStore('inventory').put(updated);enqueueSyncChangeInTransaction(t,'inventory','upsert',updated);
      };
    };
    t.oncomplete=()=>resolve({item,hasHistory});
    t.onerror=()=>{failure=failure||t.error;};
    t.onabort=()=>reject(databaseError(failure||t.error||new Error('Pengarsipan dibatalkan'),'Gagal mengarsipkan barang'));
  }));
}

function restoreInventoryItem(inventoryId){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t, failure=null, item=null;
    try{t=db.transaction(['inventory','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const req=t.objectStore('inventory').get(inventoryId);
    req.onerror=()=>{failure=req.error;try{t.abort();}catch(_){}};
    req.onsuccess=()=>{
      item=req.result;
      if(!item){failure=new Error('Barang Inventory tidak ditemukan.');try{t.abort();}catch(_){}return;}
      const updated={...item,active:true,archived:false,restoredAt:todayISO()};
      t.objectStore('inventory').put(updated);enqueueSyncChangeInTransaction(t,'inventory','upsert',updated);
    };
    t.oncomplete=()=>resolve(item);
    t.onerror=()=>{failure=failure||t.error;};
    t.onabort=()=>reject(databaseError(failure||t.error||new Error('Pemulihan arsip dibatalkan'),'Gagal memulihkan barang'));
  }));
}

function deleteManualCost(costId){
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let t, failure=null, cost=null;
    try{t=db.transaction(['costs','seasons','sync_outbox','sync_sequence'],'readwrite');}catch(error){reject(error);return;}
    const req=t.objectStore('costs').get(costId);
    req.onerror=()=>{failure=req.error;try{t.abort();}catch(_){}};
    req.onsuccess=()=>{
      cost=req.result;
      if(!cost){failure=new Error('Catatan biaya tidak ditemukan.');try{t.abort();}catch(_){}return;}
      if(cost.source==='activity-realization'||cost.activityId){failure=new Error('Biaya ini berasal dari realisasi kegiatan. Hapus melalui pembatalan realisasi kegiatan agar stok, transaksi, dan biaya tetap konsisten.');try{t.abort();}catch(_){}return;}
      if(cost.seasonId){const sr=t.objectStore('seasons').get(cost.seasonId);sr.onerror=()=>{failure=sr.error;try{t.abort();}catch(_){}};sr.onsuccess=()=>{const season=sr.result;if(!season||season.status==='diarsipkan'||season.archivedAt){failure=new Error('Musim sudah diarsipkan atau tidak ditemukan. Biaya hanya dapat dibaca.');try{t.abort();}catch(_){}return;}enqueueSyncChangeInTransaction(t,'costs','delete',costId);t.objectStore('costs').delete(costId);};}
      else {enqueueSyncChangeInTransaction(t,'costs','delete',costId);t.objectStore('costs').delete(costId);}
    };
    t.oncomplete=()=>resolve(true);
    t.onerror=()=>{failure=failure||t.error;};
    t.onabort=()=>reject(databaseError(failure||t.error||new Error('Penghapusan biaya dibatalkan'),'Gagal menghapus biaya'));
  }));
}

// Stok dan riwayat transaksi selalu berubah dalam satu transaksi readwrite.
async function recordInventoryTransaction(payload){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    let t,failure=null,result=null,settled=false;
    const fail=err=>{if(settled)return;settled=true;reject(databaseError(err,'Transaksi Inventory gagal'));};
    try{t=db.transaction(['inventory','inv_tx','seasons','sync_outbox','sync_sequence'],'readwrite');}catch(error){fail(error);return;}
    const inventoryStore=t.objectStore('inventory');
    const processItem=itemReq=>{
      const item=itemReq.result,qty=Number(payload.qty);
      if(!item){failure=new Error('Barang Inventory tidak ditemukan');try{t.abort();}catch(_){}return;}
      if(item.active===false||item.archived===true){failure=new Error('Barang Inventory sudah diarsipkan dan tidak dapat ditransaksikan');try{t.abort();}catch(_){}return;}
      if(!Number.isFinite(qty)||qty<=0){failure=new Error('Jumlah transaksi harus lebih dari nol');try{t.abort();}catch(_){}return;}
      const oldStock=Number(item.stock||0),newStock=payload.type==='in'?oldStock+qty:oldStock-qty;
      if(payload.type!=='in'&&payload.type!=='out'){failure=new Error('Jenis transaksi tidak valid');try{t.abort();}catch(_){}return;}
      if(newStock<0){failure=new Error('Stok tidak cukup. Transaksi dibatalkan.');try{t.abort();}catch(_){}return;}
      const updatedItem={...item,stock:newStock};
      inventoryStore.put(updatedItem);enqueueSyncChangeInTransaction(t,'inventory','upsert',updatedItem);
      const row={id:uid('tx'),inventoryId:item.id,type:payload.type,qty,date:payload.date||todayISO(),note:payload.note||'',seasonId:payload.seasonId||null,source:'manual'};
      t.objectStore('inv_tx').put(row);enqueueSyncChangeInTransaction(t,'inv_tx','upsert',row);
      result={item:updatedItem,transaction:row};
    };
    const loadItem=()=>{const req=inventoryStore.get(payload.inventoryId);req.onerror=()=>{failure=req.error;try{t.abort();}catch(_){}};req.onsuccess=()=>processItem(req);};
    if(payload.seasonId){const sr=t.objectStore('seasons').get(payload.seasonId);sr.onerror=()=>{failure=sr.error;try{t.abort();}catch(_){}};sr.onsuccess=()=>{const season=sr.result;if(!season||season.status==='diarsipkan'||season.archivedAt){failure=new Error('Musim sudah diarsipkan atau tidak ditemukan. Transaksi Inventory ditolak.');try{t.abort();}catch(_){}return;}loadItem();};}
    else loadItem();
    t.oncomplete=()=>{if(settled)return;settled=true;resolve(result);};t.onerror=()=>{failure=failure||t.error;};t.onabort=()=>fail(failure||t.error||new Error('Transaksi Inventory dibatalkan'));
  });
}
/* -------- Realisasi kegiatan atomik: stok + transaksi + aktivitas --------
 * Inventaris hanya mencatat kuantitas. Biaya dicatat terpisah melalui Keuangan.
 * Semua perubahan stok dan realisasi tetap atomik.
 */
/* Hapus aktivitas dengan membalik stok realisasi dan menghapus biaya terkait secara atomik. */
function deleteActivityCascade(activityId){
  if(activityId===null||activityId===undefined||activityId==='') return Promise.reject(new Error('ID kegiatan tidak valid'));
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let transaction;
    try{transaction=db.transaction(['activities','inventory','inv_tx','costs','seasons','sync_outbox','sync_sequence'],'readwrite');}
    catch(error){reject(error);return;}
    const activityStore=transaction.objectStore('activities');
    const inventoryStore=transaction.objectStore('inventory');
    const txStore=transaction.objectStore('inv_tx');
    const costStore=transaction.objectStore('costs');
    const seasonStore=transaction.objectStore('seasons');
    let failure=null, activity=null;
    const abortWith=message=>{failure=new Error(message);try{transaction.abort();}catch(_){}};
    const activityReq=activityStore.openCursor();
    activityReq.onsuccess=event=>{
      const cursor=event.target.result;
      if(cursor){
        if(cursor.value&&String(cursor.value.id)===String(activityId)){
          activity=cursor.value;
          if(activity.seasonId){const sr=seasonStore.get(activity.seasonId);sr.onerror=()=>abortWith('Gagal membaca musim kegiatan');sr.onsuccess=()=>{const season=sr.result;if(!season||season.status==='diarsipkan'||season.archivedAt){abortWith('Musim sudah diarsipkan atau tidak ditemukan. Kegiatan hanya dapat dibaca.');return;}removeTransactions();};}else removeTransactions();
          return;
        }
        cursor.continue();
      }else abortWith('Kegiatan tidak ditemukan');
    };
    activityReq.onerror=()=>abortWith('Gagal membaca kegiatan');
    function removeTransactions(){
      const req=txStore.openCursor();
      req.onsuccess=event=>{
        const cursor=event.target.result;
        if(!cursor){enqueueSyncChangeInTransaction(transaction,'activities','delete',activity.id);activityStore.delete(activity.id);return;}
        const row=cursor.value;
        if(!row||String(row.activityId)!==String(activity.id)||row.source!=='activity-realization'){
          cursor.continue();return;
        }
        const invReq=inventoryStore.openCursor();
        invReq.onsuccess=invEvent=>{
          const invCursor=invEvent.target.result;
          if(!invCursor){abortWith('Barang inventory untuk membalik stok tidak ditemukan');return;}
          const item=invCursor.value;
          if(String(item.id)!==String(row.inventoryId)){invCursor.continue();return;}
          const qty=Number(row.qty)||0;
          const stock=Number(item.stock)||0;
          const restored=row.type==='out'?stock+qty:(row.type==='in'?stock-qty:stock);
          if(restored<0){abortWith('Pembalikan transaksi akan membuat stok negatif');return;}
          const updatedItem={...item,stock:restored,updatedAt:new Date().toISOString()};invCursor.update(updatedItem);enqueueSyncChangeInTransaction(transaction,'inventory','upsert',updatedItem);
          enqueueSyncChangeInTransaction(transaction,'inv_tx','delete',row.id);cursor.delete();
          cursor.continue();
        };
        invReq.onerror=()=>abortWith('Gagal membaca inventory untuk pembalikan stok');
      };
      req.onerror=()=>abortWith('Gagal membaca transaksi inventory');
    }
    function removeCosts(){
      const req=costStore.openCursor();
      req.onsuccess=event=>{
        const cursor=event.target.result;
        if(!cursor){activityStore.delete(activity.id);return;}
        const row=cursor.value;
        if(row&&(String(row.activityId)===String(activity.id)||String(row.id)==='realization_'+String(activity.id))){enqueueSyncChangeInTransaction(transaction,'costs','delete',row.id);cursor.delete();}
        cursor.continue();
      };
      req.onerror=()=>abortWith('Gagal menghapus biaya realisasi');
    }
    transaction.oncomplete=()=>resolve(activity);
    transaction.onerror=()=>reject(failure||transaction.error||new Error('Gagal menghapus kegiatan'));
    transaction.onabort=()=>reject(failure||transaction.error||new Error('Penghapusan kegiatan dibatalkan'));
  }));
}

function completeActivityRealization(payload){
  const data = payload || {};
  const activityId = data.activityId;
  const usages = Array.isArray(data.usages) ? data.usages : [];
  if(activityId === null || activityId === undefined || activityId === '')
    return Promise.reject(new Error('ID kegiatan tidak valid'));
  for(const u of usages){
    if(!u || u.inventoryId === null || u.inventoryId === undefined || u.inventoryId === '')
      return Promise.reject(new Error('Pilih item inventory untuk setiap pemakaian yang diisi'));
    if(!(Number(u.qty)>0)) return Promise.reject(new Error('Jumlah pemakaian harus lebih dari nol'));
  }
  return openDB().then(db=>new Promise((resolve,reject)=>{
    let transaction;
    try{
      transaction=db.transaction(['activities','inventory','inv_tx','seasons','sync_outbox','sync_sequence'],'readwrite');
    }catch(error){ reject(error); return; }
    const activityStore=transaction.objectStore('activities');
    const inventoryStore=transaction.objectStore('inventory');
    const txStore=transaction.objectStore('inv_tx');
    let activity=null, updatedActivity=null, transactionCount=0, failure=null;
    const resolvedUsages=[];
    const abortWith=message=>{ failure=new Error(message); try{transaction.abort();}catch(_){} };
    const normUnit=value=>String(value||'').trim().toLowerCase().replace(/\s+/g,'');

    const activityReq=activityStore.openCursor();
    activityReq.onsuccess=event=>{
      const cursor=event.target.result;
      if(cursor){
        if(cursor.value && String(cursor.value.id)===String(activityId)){
          activity=cursor.value;
          if(activity.status==='selesai'){abortWith('Kegiatan ini sudah direalisasikan sebelumnya');return;}
          if(!activity.seasonId){processUsage(0);return;}
          const seasonReq=transaction.objectStore('seasons').get(activity.seasonId);
          seasonReq.onerror=()=>abortWith('Gagal memeriksa status musim tanam');
          seasonReq.onsuccess=()=>{
            const linkedSeason=seasonReq.result;
            if(!linkedSeason){abortWith('Musim kegiatan tidak ditemukan. Realisasi ditolak.');return;}
            if(linkedSeason.status==='diarsipkan'||linkedSeason.archivedAt){abortWith('Musim sudah diarsipkan dan tidak dapat direalisasikan.');return;}
            processUsage(0);
          };
          return;
        }
        cursor.continue();
      }else abortWith('Kegiatan tidak ditemukan');
    };
    activityReq.onerror=()=>abortWith('Gagal membaca kegiatan');

    function processUsage(index){
      if(index>=usages.length){ finalize(); return; }
      const usage=usages[index];
      const requestedId=usage.inventoryId;
      const requestedQty=Number(usage.qty);
      if(!Number.isFinite(requestedQty)||requestedQty<=0){abortWith('Jumlah pemakaian tidak valid');return;}
      const findReq=inventoryStore.openCursor();
      findReq.onsuccess=event=>{
        const cursor=event.target.result;
        if(!cursor){abortWith('Item inventory tidak ditemukan: '+(usage.name||requestedId));return;}
        const item=cursor.value;
        if(!item || String(item.id)!==String(requestedId)){cursor.continue();return;}
        if(item.active===false||item.archived===true){abortWith('Barang '+(item.name||requestedId)+' sudah diarsipkan dan tidak dapat digunakan untuk realisasi');return;}
        const itemUnit=normUnit(item.unit);
        const usageUnit=normUnit(usage.unit||item.unit);
        if(itemUnit!==usageUnit){abortWith('Satuan pemakaian '+(usage.name||item.name)+' ('+(usage.unit||'')+') tidak sama dengan satuan stok ('+(item.unit||'')+')');return;}
        const currentStock=Number(item.stock)||0;
        if(currentStock+1e-9<requestedQty){abortWith('Stok '+item.name+' tidak cukup. Tersedia '+currentStock+' '+item.unit);return;}
        const updatedItem={...item,stock:currentStock-requestedQty,updatedAt:new Date().toISOString()};
        cursor.update(updatedItem);enqueueSyncChangeInTransaction(transaction,'inventory','upsert',updatedItem);
        transactionCount++;
        const txRow={
          id:uid('tx'), inventoryId:item.id, type:'out', qty:requestedQty,
          unit:item.unit, date:data.date||todayISO(),
          note:'Realisasi: '+(activity.title||'Kegiatan'), seasonId:activity.seasonId,
          source:'activity-realization', activityId:activity.id, productId:item.productId||usage.productId||''
        };
        txStore.put(txRow);enqueueSyncChangeInTransaction(transaction,'inv_tx','upsert',txRow);
        resolvedUsages.push({inventoryId:item.id,productId:item.productId||usage.productId||'',name:item.name,qty:requestedQty,unit:item.unit,productName:usage.productName||usage.name||item.name});
        processUsage(index+1);
      };
      findReq.onerror=()=>abortWith('Gagal membaca stok inventory');
    }

    function finalize(){
      const realizedAt=new Date().toISOString();
      updatedActivity={...activity,status:'selesai',doseActual:String(data.doseActual||activity.dose||''),
        note:String(data.note??activity.note??''),cost:0,realizedAt,
        realization:{date:data.date||todayISO(),inventoryUsages:resolvedUsages,transactionCount}};
      activityStore.put(updatedActivity);enqueueSyncChangeInTransaction(transaction,'activities','upsert',updatedActivity);
    }

    transaction.oncomplete=()=>resolve({activity:updatedActivity,transactions:transactionCount,usages:resolvedUsages});
    transaction.onerror=()=>reject(failure||transaction.error||new Error('Gagal menyimpan realisasi kegiatan'));
    transaction.onabort=()=>reject(failure||transaction.error||new Error('Realisasi dibatalkan; stok dan biaya tidak diubah'));
  }));
}

/* -------- Penghapusan berantai lahan dan musim (atomik + rekonsiliasi stok) --------
 * Riwayat inv_tx dibalik sebelum dihapus. Jika barang hilang, jumlah tidak valid,
 * atau pembalikan membuat stok negatif, seluruh penghapusan dibatalkan.
 */
const SEASON_CHILD_STORES = [
  'activities', 'monitorings', 'incidences', 'irrigations', 'harvests',
  'costs', 'revenues', 'inv_tx', 'nutrition_hist'
];

function abortDelete(transaction, state, message){
  if(state.error) return;
  state.error = new Error(message);
  try { transaction.abort(); } catch(_) {}
}

/*
 * Hapus seluruh data turunan satu atau beberapa musim dalam satu transaksi.
 * Semua pembacaan getAll dijadwalkan di awal transaksi agar tidak ada jeda
 * asynchronous non-IndexedDB yang dapat membuat transaksi menjadi inactive.
 * Stok dikembalikan secara agregat sebelum baris riwayat dihapus.
 */
function deleteSeasonChildrenAtomic(transaction, seasonIds, state, done){
  const seasonSet = new Set((Array.isArray(seasonIds) ? seasonIds : [seasonIds]).map(String));
  const names = [...SEASON_CHILD_STORES];
  const rowsByStore = Object.create(null);
  let pending = names.length + 1;
  let finished = false;
  const completeRead = () => {
    pending--;
    if(pending !== 0 || finished || state.error) return;
    finished = true;
    try {
      const matchedByStore = Object.create(null);
      const inventoryRows = (rowsByStore.inventory || []);
      const txRows = (rowsByStore.inv_tx || []).filter(row => row && row.seasonId !== undefined && seasonSet.has(String(row.seasonId)));
      const deltas = new Map();
      for(const row of txRows){
        if(row.inventoryId === undefined || row.inventoryId === null || row.inventoryId === ''){
          abortDelete(transaction, state, 'Transaksi inventory tidak memiliki inventoryId; penghapusan dibatalkan'); return;
        }
        const qty = Number(row.qty);
        if(!Number.isFinite(qty) || qty < 0 || !['in','out'].includes(row.type)){
          abortDelete(transaction, state, 'Data transaksi inventory tidak valid; penghapusan dibatalkan'); return;
        }
        if(row.type === 'out'){
          const key = String(row.inventoryId);
          deltas.set(key, (deltas.get(key) || 0) + qty);
        }
      }
      const matchedInventory = new Set();
      for(const item of inventoryRows){
        const key = String(item.id);
        if(!deltas.has(key)) continue;
        const currentStock = Number(item.stock);
        if(!Number.isFinite(currentStock) || currentStock < 0){
          abortDelete(transaction, state, 'Stok inventory tidak valid; penghapusan dibatalkan'); return;
        }
        const reversedStock = currentStock + deltas.get(key);
        if(reversedStock < -1e-9){
          abortDelete(transaction, state, 'Pembalikan riwayat ' + (item.name || item.id) + ' akan membuat stok negatif; penghapusan dibatalkan'); return;
        }
        const updatedItem={...item, stock:Math.max(0,reversedStock), updatedAt:new Date().toISOString()};transaction.objectStore('inventory').put(updatedItem);enqueueSyncChangeInTransaction(transaction,'inventory','upsert',updatedItem);
        matchedInventory.add(key);
      }
      for(const key of deltas.keys()){
        if(!matchedInventory.has(key)){
          abortDelete(transaction, state, 'Barang inventory untuk transaksi ' + key + ' tidak ditemukan; penghapusan dibatalkan'); return;
        }
      }
      for(const storeName of names){
        const store = transaction.objectStore(storeName);
        const rows = rowsByStore[storeName] || [];
        const matches = rows.filter(row => row && row.seasonId !== undefined && seasonSet.has(String(row.seasonId)));
        matchedByStore[storeName] = matches.length;
        for(const row of matches){
          if(row.id === undefined || row.id === null){
            abortDelete(transaction, state, 'Data ' + storeName + ' tidak memiliki ID; penghapusan dibatalkan'); return;
          }
          if(storeName === 'inv_tx' && row.type === 'in'){
            const updatedRow={...row,deletedSeasonId:row.seasonId,seasonId:null,seasonDeletedAt:new Date().toISOString()};store.put(updatedRow);enqueueSyncChangeInTransaction(transaction,storeName,'upsert',updatedRow);
          }else{
            // Riwayat biaya yang terikat pada musim ikut dihapus bersama musim.
            enqueueSyncChangeInTransaction(transaction,storeName,'delete',row.id);store.delete(row.id);
          }
        }
      }
      done();
    } catch(error){ abortDelete(transaction, state, error.message || 'Gagal menghapus data musim'); }
  };

  for(const storeName of names){
    const request = transaction.objectStore(storeName).getAll();
    request.onerror = () => abortDelete(transaction, state, 'Gagal membaca data ' + storeName);
    request.onsuccess = () => { rowsByStore[storeName] = request.result || []; completeRead(); };
  }
  const inventoryRequest = transaction.objectStore('inventory').getAll();
  inventoryRequest.onerror = () => abortDelete(transaction, state, 'Gagal membaca barang inventory');
  inventoryRequest.onsuccess = () => { rowsByStore.inventory = inventoryRequest.result || []; completeRead(); };
}

async function archiveSeason(seasonId){
  if(seasonId===null||seasonId===undefined||seasonId==='') throw new Error('ID musim tanam tidak valid');
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    let failure=null;
    const transaction=db.transaction(['seasons','sync_outbox','sync_sequence'],'readwrite');
    const store=transaction.objectStore('seasons');
    const request=store.get(seasonId);
    request.onerror=()=>{failure=new Error('Gagal membaca musim tanam');try{transaction.abort();}catch(_){}};
    request.onsuccess=()=>{
      const season=request.result;
      if(!season){failure=new Error('Musim tanam tidak ditemukan');try{transaction.abort();}catch(_){}return;}
      if(season.status==='diarsipkan'||season.archivedAt){failure=new Error('Musim ini sudah diarsipkan');try{transaction.abort();}catch(_){}return;}
      const updated={...season,status:'diarsipkan',archivedAt:new Date().toISOString(),completedDate:todayISO()};store.put(updated);enqueueSyncChangeInTransaction(transaction,'seasons','upsert',updated);
    };
    transaction.oncomplete=()=>resolve(true);
    transaction.onerror=()=>reject(failure||transaction.error||new Error('Gagal mengarsipkan musim'));
    transaction.onabort=()=>reject(failure||transaction.error||new Error('Pengarsipan dibatalkan'));
  });
}

async function deleteSeasonCascade(seasonId){
  if(seasonId === null || seasonId === undefined || seasonId === '')
    throw new Error('ID musim tanam tidak valid');
  const db = await openDB();
  const stores = [...SEASON_CHILD_STORES, 'seasons', 'inventory', 'sync_outbox','sync_sequence'];
  return new Promise((resolve, reject) => {
    let transaction;
    try { transaction = db.transaction(stores, 'readwrite'); }
    catch(error){ reject(error); return; }
    const state = {error:null};
    const seasonsStore = transaction.objectStore('seasons');
    const request = seasonsStore.openCursor();
    request.onerror = () => abortDelete(transaction, state, 'Gagal membaca musim tanam');
    request.onsuccess = event => {
      const cursor = event.target.result;
      if(!cursor){ abortDelete(transaction, state, 'Musim tanam tidak ditemukan'); return; }
      if(!cursor.value || String(cursor.value.id) !== String(seasonId)){
        cursor.continue(); return;
      }
      const season = cursor.value;
      deleteSeasonChildrenAtomic(transaction, [season.id], state, () => {enqueueSyncChangeInTransaction(transaction,'seasons','delete',season.id);seasonsStore.delete(season.id);});
    };
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(state.error || transaction.error || new Error('Penghapusan musim gagal'));
    transaction.onabort = () => reject(state.error || transaction.error || new Error('Penghapusan musim dibatalkan'));
  });
}

async function deleteLandCascade(landId){
  if(landId === null || landId === undefined || landId === '')
    throw new Error('ID lahan tidak valid');
  const db = await openDB();
  const stores = [...SEASON_CHILD_STORES, 'seasons', 'lands', 'inventory', 'sync_outbox','sync_sequence'];
  return new Promise((resolve, reject) => {
    let transaction;
    try { transaction = db.transaction(stores, 'readwrite'); }
    catch(error){ reject(error); return; }
    const state = {error:null};
    const landsStore = transaction.objectStore('lands');
    const seasonsStore = transaction.objectStore('seasons');
    let land = null, deletedSeasons = 0;
    const landRequest = landsStore.openCursor();
    landRequest.onerror = () => abortDelete(transaction, state, 'Gagal membaca lahan');
    landRequest.onsuccess = event => {
      const cursor = event.target.result;
      if(cursor){
        if(cursor.value && String(cursor.value.id) === String(landId)) land = cursor.value;
        else { cursor.continue(); return; }
      }
      if(!land){ abortDelete(transaction, state, 'Lahan tidak ditemukan'); return; }
      const seasonRequest = seasonsStore.getAll();
      seasonRequest.onerror = () => abortDelete(transaction, state, 'Gagal membaca musim pada lahan');
      seasonRequest.onsuccess = () => {
        const linkedSeasons = (seasonRequest.result || []).filter(row => row && String(row.landId) === String(land.id));
        if(linkedSeasons.some(row=>row.status==='diarsipkan'||row.archivedAt)){abortDelete(transaction,state,'Lahan memiliki arsip musim tanam. Hapus arsip tersebut secara terpisah sebelum menghapus lahan.');return;}
        deletedSeasons = linkedSeasons.length;
        const seasonIds = linkedSeasons.map(row => row.id);
        deleteSeasonChildrenAtomic(transaction, seasonIds, state, () => {
          for(const season of linkedSeasons){enqueueSyncChangeInTransaction(transaction,'seasons','delete',season.id);seasonsStore.delete(season.id);}
          enqueueSyncChangeInTransaction(transaction,'lands','delete',land.id);landsStore.delete(land.id);
        });
      };
    };
    transaction.oncomplete = () => resolve({land, deletedSeasons});
    transaction.onerror = () => reject(state.error || transaction.error || new Error('Penghapusan lahan gagal'));
    transaction.onabort = () => reject(state.error || transaction.error || new Error('Penghapusan lahan dibatalkan'));
  });
}

/* -------- Penghapusan SOP aman: jadwal hasil generate dipertahankan --------
 * Jadwal yang sudah dibuat adalah catatan kegiatan mandiri. Saat SOP/item
 * dihapus, referensi sumber dilepas dan snapshot jadwal tetap disimpan.
 */
function deleteSOPItemCascade(itemId){
  if(itemId === null || itemId === undefined || itemId === '')
    return Promise.reject(new Error('ID item SOP tidak valid'));
  return getAll('sop_items').then(rows=>{
    const target = rows.find(row=>String(row.id)===String(itemId));
    if(!target) throw new Error('Item SOP tidak ditemukan');
    return openDB().then(db => new Promise((resolve,reject)=>{
    let transaction;
    try {
      transaction = db.transaction(['sop_items','activities','sync_outbox','sync_sequence'],'readwrite');
      const itemStore = transaction.objectStore('sop_items');
      const activityStore = transaction.objectStore('activities');
      const item = target;
      enqueueSyncChangeInTransaction(transaction,'sop_items','delete',item.id);itemStore.delete(item.id);
        const cursorReq = activityStore.openCursor();
        cursorReq.onsuccess = event => {
          const cursor = event.target.result;
          if(!cursor) return;
          const row = cursor.value;
          if(row && row.sopItemId !== undefined && String(row.sopItemId) === String(item.id)) {
            row.sopItemId = null;
            row.source = 'sop-archived';
            cursor.update(row);enqueueSyncChangeInTransaction(transaction,'activities','upsert',row);
          }
          cursor.continue();
        };
        cursorReq.onerror = () => { try{transaction.abort();}catch(_){}; };
    } catch(error){ try{transaction?.abort();}catch(_){}; reject(error); return; }
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error || new Error('Gagal menghapus item SOP'));
    transaction.onabort = () => reject(transaction.error || new Error('Penghapusan item SOP dibatalkan'));
  }));
  });
}

function deleteSOPCascade(sopId){
  if(sopId === null || sopId === undefined || sopId === '')
    return Promise.reject(new Error('ID SOP tidak valid'));
  return getAll('sops').then(rows=>{
    const target = rows.find(row=>String(row.id)===String(sopId));
    if(!target) throw new Error('SOP tidak ditemukan');
    return openDB().then(db => new Promise((resolve,reject)=>{
    let transaction;
    try {
      transaction = db.transaction(['sops','sop_items','activities','sync_outbox','sync_sequence'],'readwrite');
      const sopStore = transaction.objectStore('sops');
      const itemStore = transaction.objectStore('sop_items');
      const activityStore = transaction.objectStore('activities');
      const sop = target;
      enqueueSyncChangeInTransaction(transaction,'sops','delete',sop.id);sopStore.delete(sop.id);
        const deletedItemIds = new Set();
        const itemCursor = itemStore.openCursor();
        itemCursor.onsuccess = event => {
          const cursor = event.target.result;
          if(cursor){
            if(cursor.value && String(cursor.value.sopId) === String(sop.id)){
              deletedItemIds.add(String(cursor.value.id));enqueueSyncChangeInTransaction(transaction,'sop_items','delete',cursor.value.id);cursor.delete();
            }
            cursor.continue();
            return;
          }
          // Setelah daftar item diketahui, lepaskan semua referensi aktivitas
          // berdasarkan sopId maupun sopItemId (termasuk data versi lama).
          const activityCursor = activityStore.openCursor();
          activityCursor.onsuccess = activityEvent => {
            const activity = activityEvent.target.result;
            if(!activity) return;
            const row = activity.value;
            const linkedBySop = row && row.sopId !== undefined && String(row.sopId) === String(sop.id);
            const linkedByItem = row && row.sopItemId !== undefined && deletedItemIds.has(String(row.sopItemId));
            if(linkedBySop || linkedByItem){
              row.sopId = null;
              row.sopItemId = null;
              row.source = 'sop-archived';
              activity.update(row);enqueueSyncChangeInTransaction(transaction,'activities','upsert',row);
            }
            activity.continue();
          };
          activityCursor.onerror = () => { try{transaction.abort();}catch(_){}; };
        };
        itemCursor.onerror = () => { try{transaction.abort();}catch(_){}; };
    } catch(error){ try{transaction?.abort();}catch(_){}; reject(error); return; }
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error || new Error('Gagal menghapus SOP'));
    transaction.onabort = () => reject(transaction.error || new Error('Penghapusan SOP dibatalkan'));
  }));
  });
}

async function getByIndex(store, index, value){
  const t = await tx([store]);
  return new Promise((res, rej) => {
    const r = t.objectStore(store).index(index).getAll(value);
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

// Membaca maksimal `limit` baris melalui cursor agar layar daftar tidak memuat
// seluruh object store ke memori. Gunakan indeks untuk filter per musim.
async function getPage(store, {limit=100, direction='next', index=null, value=undefined}={}){
  const db=await openDB();
  const safeLimit=Math.max(1,Math.min(1000,Number(limit)||100));
  return new Promise((resolve,reject)=>{
    const t=db.transaction([store],'readonly');
    const source=index?t.objectStore(store).index(index):t.objectStore(store);
    const rows=[];
    const range=value===undefined?null:IDBKeyRange.only(value);
    let requestError=null;
    const req=source.openCursor(range,direction);
    req.onsuccess=event=>{
      const cursor=event.target.result;
      if(!cursor||rows.length>=safeLimit) return;
      rows.push(cursor.value);
      cursor.continue();
    };
    req.onerror=()=>{requestError=req.error;try{t.abort();}catch(_){}};
    t.oncomplete=()=>resolve(rows);
    t.onerror=()=>{requestError=requestError||t.error;};
    t.onabort=()=>reject(requestError||t.error||new Error('Pembacaan data dibatalkan'));
  });
}

async function countStore(store){
  const t = await tx([store]);
  return new Promise((res, rej) => {
    const r = t.objectStore(store).count();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/* -------- Prefs (LocalStorage) -------- */
const Prefs = {
  _key(k){ return activeAccountUid ? 'af_pref_'+encodeURIComponent(activeAccountUid)+'_'+k : 'af_pref_'+k; },
  get(k, d=null){ try{ const v = localStorage.getItem(this._key(k)); return v===null ? d : JSON.parse(v); }catch(_){ return d; } },
  set(k, v){ try{ localStorage.setItem(this._key(k), JSON.stringify(v)); }catch(_){} },
  del(k){ try{ localStorage.removeItem(this._key(k)); }catch(_){} }
};

/* -------- Seed Contoh Data (ditandai [CONTOH]) -------- */
async function seedIfEmpty(){
  const seedPut=(...args)=>put(...args,{sync:false});
  const seedPutMany=(...args)=>putMany(...args,{sync:false});
  const seeded = Prefs.get('seeded_v1', false);
  if(seeded) return;
  // Jangan memasukkan data contoh jika database sudah berisi data apa pun.
  // Ini mencegah data parsial pengguna tertimpa/tercampur dengan seed contoh.
  for(const storeName of Object.keys(STORES)){
    if(await countStore(storeName)>0){ Prefs.set('seeded_v1', true); return; }
  }

  const melon = {
    id: uid('com'), name:'Melon [CONTOH]', category:'Buah', scientific:'Cucumis melo L.',
    lifespanDays: 75, cultivationSystem:'Greenhouse / bedengan', yieldUnit:'kg',
    phases:[
      {name:'Persemaian', startDay:0, endDay:7},
      {name:'Vegetatif awal', startDay:8, endDay:20},
      {name:'Vegetatif', startDay:21, endDay:35},
      {name:'Pembungaan', startDay:36, endDay:45},
      {name:'Pembuahan', startDay:46, endDay:58},
      {name:'Pematangan', startDay:59, endDay:70},
      {name:'Panen', startDay:71, endDay:75}
    ]
  };
  const cabai = {
    id: uid('com'), name:'Cabai Rawit [CONTOH]', category:'Sayur', scientific:'Capsicum frutescens L.',
    lifespanDays: 120, cultivationSystem:'Bedengan mulsa', yieldUnit:'kg',
    phases:[
      {name:'Persemaian', startDay:0, endDay:21},
      {name:'Vegetatif awal', startDay:22, endDay:40},
      {name:'Vegetatif', startDay:41, endDay:60},
      {name:'Pembungaan', startDay:61, endDay:75},
      {name:'Pembuahan', startDay:76, endDay:105},
      {name:'Panen', startDay:106, endDay:120}
    ]
  };
  await seedPutMany('commodities', [melon, cabai]);

  const varAmanda = {
    id: uid('var'), commodityId: melon.id, name:'Amanda Tavi F1 [CONTOH]',
    producer:'Contoh Produsen', characteristics:'Buah bulat, net tebal, daging oranye, manis 14-16 brix',
    harvestAgeDays: 72, targetProductionKg: 3.5
  };
  await seedPut('varieties', varAmanda);

  // SOP contoh untuk Amanda
  const sopId = uid('sop');
  await seedPut('sops', {
    id: sopId, name:'SOP Melon Amanda [CONTOH]', commodityId: melon.id, varietyId: varAmanda.id,
    description:'Template SOP contoh — dapat diedit/dihapus', isTemplate:true
  });
  await seedPutMany('sop_items', [
    { id:uid('si'), sopId, name:'Pemupukan dasar', hstStart:3, hstEnd:3, phase:'Vegetatif awal', appType:'Kocor', productName:'NPK 16-16-16', dose:'5 g/L', frequency:'1x', waterVolume:'250 ml/tanaman', note:'Dasar' },
    { id:uid('si'), sopId, name:'Pemupukan susulan 1', hstStart:14, hstEnd:14, phase:'Vegetatif awal', appType:'Kocor', productName:'NPK 16-16-16', dose:'8 g/L', frequency:'1x', waterVolume:'300 ml/tanaman', note:'' },
    { id:uid('si'), sopId, name:'Pemupukan susulan 2', hstStart:24, hstEnd:24, phase:'Vegetatif', appType:'Kocor', productName:'NPK 12-12-17', dose:'8 g/L', frequency:'1x', waterVolume:'300 ml/tanaman', note:'' },
    { id:uid('si'), sopId, name:'Pemupukan generatif', hstStart:36, hstEnd:36, phase:'Pembungaan', appType:'Kocor', productName:'NPK 12-12-17 + KNO3', dose:'10 g/L', frequency:'1x', waterVolume:'350 ml/tanaman', note:'' },
    { id:uid('si'), sopId, name:'Penyemprotan hama', hstStart:10, hstEnd:10, phase:'Vegetatif awal', appType:'Semprot', productName:'Abamektin [CONTOH]', dose:'0.5 ml/L', frequency:'7 hari', waterVolume:'250 L/ha', note:'Cek dosis label' }
  ]);

  // Lahan contoh
  const landId = uid('land');
  await seedPut('lands', { id: landId, name:'Lahan Demo [CONTOH]', area: 1000, soilType:'Lempung berpasir', ph:6.5, ec:0.8, drainage:'Baik', waterSource:'Sumur', waterTds:420, irrigationSystem:'Fertigasi', photo:'' });

  // Pupuk contoh
  await seedPutMany('fertilizers', [
    { id:uid('fer'), name:'NPK 16-16-16 [CONTOH]', producer:'Contoh Pabrik', N:16, P2O5:16, K2O:16, CaO:0, MgO:0, S:0, Fe:0, Mn:0, Zn:0, Cu:0, B:0, Mo:0, price:18000, packageWeightKg:1 },
    { id:uid('fer'), name:'NPK 12-12-17 [CONTOH]', producer:'Contoh Pabrik', N:12, P2O5:12, K2O:17, CaO:0, MgO:0, S:0, Fe:0, Mn:0, Zn:0, Cu:0, B:0, Mo:0, price:18500, packageWeightKg:1 },
    { id:uid('fer'), name:'KNO3 [CONTOH]', producer:'Contoh Pabrik', N:13, P2O5:0, K2O:46, CaO:0, MgO:0, S:0, Fe:0, Mn:0, Zn:0, Cu:0, B:0, Mo:0, price:25000, packageWeightKg:1 },
    { id:uid('fer'), name:'Ca(NO3)2 [CONTOH]', producer:'Contoh Pabrik', N:15.5, P2O5:0, K2O:0, CaO:26.59, MgO:0, S:0, Fe:0, Mn:0, Zn:0, Cu:0, B:0, Mo:0, price:22000, packageWeightKg:1 }
  ]);

  // Pestisida contoh
  await seedPutMany('pesticides', [
    { id:uid('pes'), name:'Abamektin 18 g/L [CONTOH]', activeIngredient:'Abamektin', concentration:'18 g/L', formulation:'EC', target:'Thrips, Tungau', labelDose:'0.5-1 ml/L', intervalDays:7, phiDays:3, safety:'Gunakan APD, hindari siang terik' }
  ]);

  // ZPT contoh
  await seedPutMany('zpts', [
    { id:uid('zpt'), name:'Atonik [CONTOH]', activeIngredient:'Natrium ortho nitrofenol', concentration:'0.5%', function:'Perangsang pertumbuhan akar dan buah', referenceDose:'1 ml/L' }
  ]);

  // Hama/Penyakit contoh
  await seedPutMany('pests', [
    { id:uid('opt'), type:'Hama', name:'Thrips [CONTOH]', symptoms:'Daun keriting, mengkilap perak, adanya bercak', cause:'Serangan thrips', triggers:'Cuaca kering, suhu tinggi', hostPlants:'Cabai, melon, bawang', prevention:'Mulsa, sanitasi, perangkap kuning', control:'Insektisida sesuai label' },
    { id:uid('opt'), type:'Penyakit', name:'Antraknosa [CONTOH]', symptoms:'Bercak cokelat pada buah, batang, daun', cause:'Jamur Colletotrichum sp.', triggers:'Kelembapan tinggi, hujan terus-menerus', hostPlants:'Cabai, melon, tomat', prevention:'Rotasi tanam, benih sehat, drainase baik', control:'Fungisida sesuai label' }
  ]);

  // Musim contoh
  const seasonId = uid('season');
  await seedPut('seasons', {
    id: seasonId, name:'Musim Contoh [CONTOH]', landId, landName:'Lahan Demo [CONTOH]',
    commodityId: melon.id, commodityName:'Melon [CONTOH]',
    varietyId: varAmanda.id, varietyName:'Amanda Tavi F1 [CONTOH]',
    area: 1000, plantingDate: todayISO(), transplantDate: addDays(todayISO(), 7),
    population: 1000, plantSpacing:'40x40 cm', effectiveArea: 800,
    targetHarvest:'3.5 kg/tanaman', weather:'Kemarau', cultivationMethod:'Bedengan + fertigasi',
    sopId: sopId, status:'aktif', createdAt: todayISO()
  });
  await seedPut('prefs', { key:'activeSeasonId', value: seasonId });

  Prefs.set('seeded_v1', true);
  console.log('[Seed] Data contoh dimuat');

}

/* -------- Migrasi LocalStorage lama -------- */
/* -------- Migrasi LocalStorage lama -------- */
function inspectLegacyDemoData(){
  const raw=localStorage.getItem('atk_demo_db');
  if(raw===null)return {present:false,valid:true,counts:{},totalRecords:0,issues:[]};
  let old;
  try{old=JSON.parse(raw);}catch(_){return {present:true,valid:false,counts:{},totalRecords:0,issues:['JSON atk_demo_db tidak valid.']};}
  if(!old||typeof old!=='object'||Array.isArray(old))return {present:true,valid:false,counts:{},totalRecords:0,issues:['Struktur atk_demo_db harus berupa objek.']};
  const supported=['lands','seasons','costs','harvests','revenues','tasks'];
  const counts={},issues=[];
  let totalRecords=0;
  for(const key of Object.keys(old)){
    if(!supported.includes(key))issues.push('Bagian data tidak didukung: '+key);
    else if(!Array.isArray(old[key]))issues.push('Bagian '+key+' harus berupa array.');
  }
  const rowsByStore={};
  for(const key of supported){
    const rows=old[key]===undefined?[]:old[key];
    counts[key]=Array.isArray(rows)?rows.length:0;
    totalRecords+=counts[key];
    rowsByStore[key]=Array.isArray(rows)?rows:[];
    const ids=new Set();
    rowsByStore[key].forEach((row,index)=>{
      if(!row||typeof row!=='object'||Array.isArray(row)){issues.push(key+' baris '+(index+1)+' bukan objek valid.');return;}
      if(row.id!==undefined&&row.id!==null&&row.id!==''){
        const id=String(row.id);
        if(ids.has(id))issues.push('ID duplikat pada '+key+': '+id);
        ids.add(id);
      }
    });
  }
  // Periksa relasi hanya jika foreign key memang diisi; relasi kosong tetap sah
  // untuk data lama yang memang tidak memiliki keterkaitan tersebut.
  const idsOf=key=>new Set(rowsByStore[key].filter(row=>row&&typeof row==='object'&&!Array.isArray(row)&&row.id!==undefined&&row.id!==null&&row.id!=='').map(row=>String(row.id)));
  const landIds=idsOf('lands'),seasonIds=idsOf('seasons');
  const checkRelation=(store,field,allowed,label)=>{
    rowsByStore[store].forEach((row,index)=>{
      if(!row||typeof row!=='object'||Array.isArray(row))return;
      const value=row[field];
      if(value!==undefined&&value!==null&&value!==''&&!allowed.has(String(value))){
        issues.push('Relasi '+store+'.'+field+' pada baris '+(index+1)+' tidak ditemukan: '+String(value)+'.');
      }
    });
  };
  checkRelation('seasons','landId',landIds,'Lahan');
  for(const store of ['costs','harvests','revenues','tasks'])checkRelation(store,'seasonId',seasonIds,'Musim');
  return {present:true,valid:issues.length===0,counts,totalRecords,issues};
}
async function migrateLegacyLocalStorage(options={}){
  if(activeAccountUid||activeDBName!==DB_NAME)throw new Error('Konversi data lama hanya boleh dilakukan pada database lokal umum, bukan database akun.');
  const done=Prefs.get('legacyDemoSourceDigest',null);
  const raw=localStorage.getItem('atk_demo_db');
  if(done&&raw!==null&&done===await sha256Hex(raw))return {alreadyMigrated:true,sourcePreserved:true};
  if(Prefs.get('migrated_legacy',false)&&raw!==null&&!options.requireConfirmation)return {needsExplicitConversion:true,sourcePreserved:true};
  if(!raw&&Prefs.get('migrated_legacy',false))return {alreadyMigrated:true,present:false};
  if(!raw){Prefs.set('migrated_legacy',true);return {present:false,converted:0};}
  if(options.requireConfirmation&&options.confirmed!==true)throw new Error('Konversi atk_demo_db memerlukan persetujuan eksplisit.');
  const inspection=inspectLegacyDemoData();
  if(!inspection.valid)throw new Error('Data atk_demo_db belum lolos validasi: '+inspection.issues.join(' '));
  const old=JSON.parse(raw);
  const legacyId=(type,row,index)=>row?.id!==undefined&&row?.id!==null&&row.id!==''?row.id:`legacy_migration_v1_${type}_${index}`;
  const landMap=new Map(),seasonMap=new Map();
  (old.lands||[]).forEach((row,index)=>landMap.set(String(row?.id??legacyId('land',row,index)),legacyId('land',row,index)));
  (old.seasons||[]).forEach((row,index)=>seasonMap.set(String(row?.id??legacyId('season',row,index)),legacyId('season',row,index)));
  const mapRelation=(map,value)=>value===undefined||value===null||value===''?null:(map.get(String(value))??value);
  const audit={sourceDigest:null,sourceRecords:inspection.totalRecords,sourceCounts:inspection.counts,insertedByStore:{},alreadyPresentByStore:{},skippedDuplicateRevenueIds:[],verified:false};
  const insertOnce=async(store,row)=>{
    const existing=await getOne(store,row.id);
    if(existing){audit.alreadyPresentByStore[store]=(audit.alreadyPresentByStore[store]||0)+1;return;}
    await put(store,row);
    const saved=await getOne(store,row.id);
    if(!saved)throw new Error('Verifikasi gagal setelah menyimpan '+store+' ID '+row.id+'.');
    audit.insertedByStore[store]=(audit.insertedByStore[store]||0)+1;
  };
  try{
    for(const [index,l] of (old.lands||[]).entries()){
      const id=legacyId('land',l,index);
      await insertOnce('lands',{id,name:l.name||'Lahan lama',area:num(l.area),soilType:l.type||'',ph:null,ec:null,drainage:'',waterSource:'',waterTds:null,irrigationSystem:'',photo:''});
    }
    for(const [index,s] of (old.seasons||[]).entries()){
      const id=legacyId('season',s,index);
      await insertOnce('seasons',{id,name:s.crop||'Musim lama',landId:mapRelation(landMap,s.landId),landName:s.landName||'',commodityId:null,commodityName:s.crop||'',varietyId:null,varietyName:'',area:num(s.area),plantingDate:s.plantDate||todayISO(),transplantDate:'',population:null,plantSpacing:'',effectiveArea:null,targetHarvest:'',weather:s.weather||'',cultivationMethod:s.soil||'',sopId:null,status:'aktif',createdAt:todayISO()});
    }
    for(const [index,c] of (old.costs||[]).entries()){
      const id=legacyId('cost',c,index);
      await insertOnce('costs',{id,seasonId:mapRelation(seasonMap,c.seasonId),name:c.name||'Biaya lama',category:c.category||'Lainnya',amount:num(c.amount),date:c.date||todayISO(),note:''});
    }
    for(const [index,h] of (old.harvests||[]).entries()){
      const id=legacyId('harvest',h,index);
      await insertOnce('harvests',{id,seasonId:mapRelation(seasonMap,h.seasonId),date:h.date||todayISO(),fruitCount:0,weightKg:num(h.kg),gradeA:0,gradeB:0,gradeC:0,afkir:0,pricePerKg:num(h.price),revenue:num(h.kg)*num(h.price),note:h.note||''});
    }
    for(const [index,r] of (old.revenues||[]).entries()){
      const id=legacyId('revenue',r,index);
      if(await getOne('revenues',id)){audit.alreadyPresentByStore.revenues=(audit.alreadyPresentByStore.revenues||0)+1;continue;}
      const amount=num(r.amount??r.revenue??r.total??r.income??r.value);
      const date=r.date||r.createdAt?.slice?.(0,10)||todayISO();
      const seasonId=mapRelation(seasonMap,r.seasonId);
      const linkedHarvests=seasonId?await getByIndex('harvests','seasonId',seasonId):[];
      const duplicate=linkedHarvests.some(h=>String(h.date||'')===String(date)&&Math.abs(num(h.revenue??(num(h.weightKg)*num(h.pricePerKg)))-amount)<0.01);
      if(duplicate){
        audit.skippedDuplicateRevenueIds.push(String(id));
        continue;
      }
      await insertOnce('revenues',{id,seasonId,name:r.name||r.description||'Pendapatan lama',category:r.category||'Pendapatan lain',amount,date,note:r.note||'',source:'legacy-migration',legacy:true});
    }
    for(const [index,t] of (old.tasks||[]).entries()){
      const id=legacyId('activity',t,index);
      await insertOnce('activities',{id,seasonId:mapRelation(seasonMap,t.seasonId),title:t.title||'Aktivitas lama',type:'Lainnya',date:t.date||todayISO(),time:t.time||'07:00',hst:num(t.hst),dose:t.dose||'',productId:null,productName:'',doseActual:'',note:'',cost:0,status:t.done?'selesai':'terjadwal',source:'manual'});
    }
    // Verifikasi ulang seluruh record target sebelum penanda selesai ditulis.
    const expected=[
      ...((old.lands||[]).map((row,index)=>['lands',legacyId('land',row,index)])),
      ...((old.seasons||[]).map((row,index)=>['seasons',legacyId('season',row,index)])),
      ...((old.costs||[]).map((row,index)=>['costs',legacyId('cost',row,index)])),
      ...((old.harvests||[]).map((row,index)=>['harvests',legacyId('harvest',row,index)])),
      ...((old.revenues||[]).map((row,index)=>['revenues',legacyId('revenue',row,index)]).filter(([,id])=>!audit.skippedDuplicateRevenueIds.includes(String(id)))),
      ...((old.tasks||[]).map((row,index)=>['activities',legacyId('activity',row,index)]))
    ];
    for(const [store,id] of expected)if(!(await getOne(store,id)))throw new Error('Audit migrasi gagal: record '+store+' ID '+id+' tidak ditemukan.');
    audit.verified=true;
    audit.sourceDigest=await sha256Hex(raw);
    audit.expectedTargetRecords=expected.length;
    audit.skippedDuplicateRevenueCount=audit.skippedDuplicateRevenueIds.length;
    // Digest dan laporan audit ditulis paling akhir; jika proses terhenti sebelum ini,
    // retry akan melanjutkan record yang belum ada tanpa menggandakan data.
    if(localStorage.getItem('atk_demo_db')!==raw)throw new Error('Sumber atk_demo_db berubah selama proses migrasi. Penanda selesai tidak ditulis; ulangi setelah sumber stabil.');
    Prefs.set('legacyDemoMigrationAudit',audit);
    Prefs.set('legacyDemoSourceDigest',audit.sourceDigest);
    Prefs.set('migrated_legacy',true);
    return {present:true,converted:Object.values(audit.insertedByStore).reduce((sum,count)=>sum+count,0),alreadyPresent:Object.values(audit.alreadyPresentByStore).reduce((sum,count)=>sum+count,0),expectedTargetRecords:expected.length,skippedDuplicateRevenueCount:audit.skippedDuplicateRevenueCount,counts:inspection.counts,audit,sourcePreserved:localStorage.getItem('atk_demo_db')===raw};
  }catch(error){
    console.error('Migrasi gagal; sumber atk_demo_db tetap dipertahankan:',error);
    if(options.requireConfirmation)throw error;
    return {failed:true,error:String(error?.message||error),sourcePreserved:localStorage.getItem('atk_demo_db')===raw,audit};
  }
}
/** Jalur konversi eksplisit untuk data demo lama sebelum migrasi akun pertama. */
async function convertLegacyDemoDataToDatabase(confirmation={}){
  if(confirmation.confirmed!==true)throw new Error('Konversi memerlukan persetujuan eksplisit pengguna.');
  if(activeAccountUid||activeDBName!==DB_NAME)throw new Error('Keluar dari ruang akun sebelum mengonversi data lama.');
  const preview=inspectLegacyDemoData();
  if(!preview.present)return {present:false,converted:0};
  if(!preview.valid)throw new Error('Konversi dihentikan: '+preview.issues.join(' '));
  const result=await migrateLegacyLocalStorage({requireConfirmation:true,confirmed:true});
  return {...result,verifiedSourcePreserved:localStorage.getItem('atk_demo_db')!==null};
}


async function clearAllData(){
  const db=await openDB();
  const names=[...Object.keys(STORES),'sync_outbox','sync_sequence','sync_baseline'];
  const accountUid=activeAccountUid;
  await new Promise((resolve,reject)=>{
    let transaction;
    try{transaction=db.transaction(names,'readwrite');}
    catch(error){reject(error);return;}
    for(const name of names) transaction.objectStore(name).clear();
    // Reset hanya membersihkan antrean lokal yang merujuk data yang ikut direset.
    // Tidak membuat tombstone dan tidak menghapus dokumen cloud.
    // Reset data tidak boleh menghapus ikatan pemilik database akun.
    if(accountUid){
      transaction.objectStore('meta').put({key:'account_owner_uid',value:accountUid});
      transaction.objectStore('meta').put({key:'account_isolation_version',value:1});
    }
    transaction.oncomplete=()=>resolve();
    transaction.onerror=()=>reject(transaction.error||new Error('Reset data gagal'));
    transaction.onabort=()=>reject(transaction.error||new Error('Reset data dibatalkan'));
  });
  // Hapus hanya preferensi ARKEJA FARM pada ruang akun yang sedang aktif.
  // Dalam mode akun, hapus hanya preferensi milik UID aktif.
  // Dalam mode legacy, hapus hanya kunci global yang dikenal; jangan menyapu
  // seluruh prefix karena penyimpanan dapat berisi namespace akun lain.
  const legacyPreferenceKeys=new Set([
    'af_pref_seeded_v1',
    'af_pref_migrated_legacy',
    'af_pref_activeSeasonId',
    'af_pref_activityNotificationsEnabled'
  ]);
  const accountPreferencePrefix=accountUid
    ? 'af_pref_'+encodeURIComponent(accountUid)+'_'
    : null;
  for(let i=localStorage.length-1;i>=0;i--){
    const key=localStorage.key(i);
    const ownedByActiveAccount=!!accountPreferencePrefix && key?.startsWith(accountPreferencePrefix);
    const knownLegacyPreference=!accountUid && legacyPreferenceKeys.has(key);
    if(ownedByActiveAccount || knownLegacyPreference) localStorage.removeItem(key);
  }
  if(!accountUid) localStorage.removeItem('atk_demo_db');
  // Penanda internal mencegah seed data contoh muncul kembali setelah reset kosong.
  Prefs.set('seeded_v1',true);
  Prefs.set('migrated_legacy',true);
  return true;
}

function backupDigestInput(payload){
  return JSON.stringify({app:payload.app,formatVersion:payload.formatVersion,version:payload.version,exportedAt:payload.exportedAt,data:payload.data});
}

async function sha256Hex(value){
  if(!globalThis.crypto?.subtle || typeof TextEncoder==='undefined')
    throw new Error('Perangkat tidak mendukung verifikasi SHA-256. Gunakan browser/WebView terbaru untuk backup aman.');
  const bytes=new TextEncoder().encode(value);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

async function backupLegacyDatabaseAll(){
  // Migrasi harus membackup sumber legacy (DB_NAME), bukan DB akun UID yang sedang aktif.
  const legacy=await openNamedDatabase(DB_NAME);
  try{
    const snapshot=await readAllStoresFromDB(legacy);
    const payload={app:'ARKEJA_FARM',formatVersion:2,version:DB_VERSION,exportedAt:new Date().toISOString(),data:snapshot};
    const counts={};let totalRecords=0;
    for(const name of Object.keys(STORES)){counts[name]=snapshot[name].length;totalRecords+=counts[name];}
    payload.manifest={storeCount:Object.keys(STORES).length,totalRecords,counts};
    payload.integrity={algorithm:'SHA-256',digest:await sha256Hex(backupDigestInput(payload))};
    return payload;
  }finally{try{legacy.close();}catch(_){}}
}

async function backupAll(){
  const db = await openDB();
  const names = Object.keys(STORES);
  const snapshot=await new Promise((resolve, reject) => {
    let transaction;
    try { transaction = db.transaction(names, 'readonly'); }
    catch(error){ reject(error); return; }
    const data = {};
    for(const name of names){
      const request = transaction.objectStore(name).getAll();
      request.onsuccess = () => { data[name] = request.result || []; };
      request.onerror = () => { try { transaction.abort(); } catch(_){} };
    }
    transaction.oncomplete = () => resolve(data);
    transaction.onerror = () => reject(transaction.error || new Error('Backup gagal'));
    transaction.onabort = () => reject(transaction.error || new Error('Backup dibatalkan'));
  });
  const payload={app:'ARKEJA_FARM',formatVersion:2,version:DB_VERSION,exportedAt:new Date().toISOString(),data:snapshot};
  const counts={}; let totalRecords=0;
  for(const name of names){counts[name]=snapshot[name].length;totalRecords+=counts[name];}
  payload.manifest={storeCount:names.length,totalRecords,counts};
  payload.integrity={algorithm:'SHA-256',digest:await sha256Hex(backupDigestInput(payload))};
  return payload;
}

function backupSummary(payload){
  const counts={};let totalRecords=0;
  for(const name of Object.keys(STORES)){const n=Array.isArray(payload?.data?.[name])?payload.data[name].length:0;counts[name]=n;totalRecords+=n;}
  return {exportedAt:payload?.exportedAt||null,storeCount:Object.keys(STORES).length,totalRecords,counts,formatVersion:payload?.formatVersion||1};
}

async function verifyBackupIntegrity(payload){
  if(!payload || payload.formatVersion!==2) return {verified:false,legacy:true,summary:backupSummary(payload)};
  if(!payload.manifest || !payload.integrity || payload.integrity.algorithm!=='SHA-256' || typeof payload.integrity.digest!=='string')
    throw new Error('Manifest atau checksum backup tidak lengkap. File mungkin rusak.');
  const summary=backupSummary(payload);
  if(payload.manifest.storeCount!==summary.storeCount || payload.manifest.totalRecords!==summary.totalRecords)
    throw new Error('Jumlah data pada manifest tidak cocok. Backup mungkin berubah atau rusak.');
  for(const name of Object.keys(STORES)) if(payload.manifest.counts?.[name]!==summary.counts[name])
    throw new Error('Jumlah data store '+name+' tidak cocok dengan manifest.');
  const actual=await sha256Hex(backupDigestInput(payload));
  if(actual!==payload.integrity.digest) throw new Error('Checksum SHA-256 tidak cocok. Backup rusak atau telah diubah.');
  return {verified:true,legacy:false,summary};
}

function validateBackupPayload(payload){
  if(!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data))
    throw new Error('Format backup tidak valid');
  if(payload.app !== undefined && payload.app !== 'ARKEJA_FARM')
    throw new Error('Backup bukan berasal dari ARKEJA FARM');
  if(payload.formatVersion !== undefined && ![1,2].includes(payload.formatVersion))
    throw new Error('Versi format backup tidak didukung');
  const schemaVersion = payload.schemaVersion ?? payload.version;
  // Schema v4-v6 hanya menambah store internal sinkronisasi; tidak mengubah
  // struktur data bisnis yang tersimpan dalam backup.
  // Versi lain tetap ditolak sampai migrasinya diuji secara eksplisit.
  const supportedBackupSchemaVersions = [3, 4, 5, DB_VERSION];
  if(!supportedBackupSchemaVersions.includes(schemaVersion))
    throw new Error('Versi database backup tidak cocok. Diperlukan versi 3, 4, atau ' + DB_VERSION + ', ditemukan ' + String(schemaVersion));

  const expected = Object.keys(STORES).sort();
  const actual = Object.keys(payload.data).sort();
  const missing = expected.filter(name => !Object.prototype.hasOwnProperty.call(payload.data, name));
  const unknown = actual.filter(name => !Object.prototype.hasOwnProperty.call(STORES, name));
  if(missing.length) throw new Error('Backup tidak lengkap. Store yang hilang: ' + missing.join(', '));
  if(unknown.length) throw new Error('Backup memiliki store yang tidak dikenal: ' + unknown.join(', '));
  for(const name of expected){
    const rows = payload.data[name];
    if(!Array.isArray(rows)) throw new Error('Data ' + name + ' harus berupa array');
    const keyPath = STORES[name].keyPath;
    const seen = new Set();
    for(let index=0; index<rows.length; index++){
      const row = rows[index];
      if(!row || typeof row !== 'object' || Array.isArray(row) || row[keyPath] === undefined || row[keyPath] === null || row[keyPath] === '')
        throw new Error('Baris ' + (index+1) + ' pada ' + name + ' tidak memiliki kunci ' + keyPath);
      const key = row[keyPath];
      if(!['string','number'].includes(typeof key) || (typeof key === 'number' && !Number.isFinite(key)))
        throw new Error('Kunci ' + keyPath + ' pada ' + name + ' harus berupa teks atau angka valid');
      const signature = typeof key + ':' + String(key);
      if(seen.has(signature)) throw new Error('ID/kunci ganda ditemukan pada store ' + name + ': ' + String(key));
      seen.add(signature);
    }
  }
  return true;
}

/**
 * Audit relasi backup tanpa mengubah atau membuang record.
 * Relasi yang tidak ditemukan dilaporkan agar pemulihan tetap non-destruktif.
 */
function auditBackupRelations(payload){
  const data=payload?.data||{}, idSets={};
  for(const name of Object.keys(STORES)){
    idSets[name]=new Set((Array.isArray(data[name])?data[name]:[])
      .map(row=>row?.[STORES[name].keyPath])
      .filter(value=>value!==undefined&&value!==null&&value!=='')
      .map(value=>String(value)));
  }
  const relations=[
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
  ];
  const issues=[];
  for(const [sourceStore,field,targetStore] of relations){
    for(const row of (Array.isArray(data[sourceStore])?data[sourceStore]:[])){
      const value=row?.[field];
      if(value===undefined||value===null||value==='')continue;
      if(!idSets[targetStore]?.has(String(value))){
        issues.push({store:sourceStore,id:row?.[STORES[sourceStore].keyPath],field,targetStore,targetId:value});
      }
    }
  }
  return {count:issues.length,issues};
}

async function restoreAll(payload){
  // Validasi struktur dan checksum penuh dilakukan sebelum transaksi database dimulai.
  validateBackupPayload(payload);
  await verifyBackupIntegrity(payload);
  // Tolak relasi yatim sebelum database aktif disentuh; restore bersifat all-or-nothing.
  const relationAudit=auditBackupRelations(payload);
  if(relationAudit.count>0){
    const sample=relationAudit.issues.slice(0,5).map(issue=>issue.store+'.'+issue.field+' → '+issue.targetStore+' ('+String(issue.targetId)+')').join('; ');
    throw new Error('Restore ditolak: ditemukan '+relationAudit.count+' relasi data tidak valid. '+sample+'. Database saat ini tidak diubah.');
  }
  // Backup harus berasal dari ruang data yang sama. Backup lama tanpa UID
  // hanya boleh dipulihkan ke database legacy, bukan ke ruang akun Google.
  const backupOwnerRows=Array.isArray(payload?.data?.meta)?payload.data.meta.filter(row=>row?.key==='account_owner_uid'):[];
  if(backupOwnerRows.length>1)throw new Error('Backup memiliki metadata pemilik akun ganda.');
  const backupOwner=backupOwnerRows[0]?.value||null;
  if(activeAccountUid){
    if(backupOwner!==activeAccountUid)throw new Error('Restore ditolak: backup tidak terikat pada akun Google yang sedang aktif.');
  }else if(backupOwner){
    throw new Error('Restore ditolak: backup milik akun Google tidak dapat dipulihkan ke penyimpanan lokal umum.');
  }
  const db = await openDB();
  if(activeAccountUid){
    const currentOwner=await getDatabaseMeta(db,'account_owner_uid');
    if(currentOwner!==activeAccountUid)throw new Error('Restore ditolak: identitas pemilik database aktif tidak cocok.');
  }
  const names = [...Object.keys(STORES),'sync_outbox','sync_sequence','sync_baseline'];
  await new Promise((resolve, reject) => {
    let transaction;
    try { transaction = db.transaction(names, 'readwrite'); }
    catch(error){ reject(error); return; }
    try {
      for(const name of names){
        const store = transaction.objectStore(name);
        store.clear();
        // sync_outbox adalah store internal dan sengaja tidak pernah masuk file backup.
        // Restore harus mengosongkan antrean lama tanpa mencoba membaca payload.data.sync_outbox.
        if(Object.prototype.hasOwnProperty.call(STORES,name)){
          for(const row of payload.data[name]) store.put(row);
        }
      }
    } catch(error){
      try { transaction.abort(); } catch(_){}
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {};
    transaction.onabort = () => reject(databaseError(transaction.error || new Error('Restore dibatalkan'), 'Restore gagal')); 
  });
}
