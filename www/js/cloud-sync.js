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

  function documentId(store, recordId){
    // Base64 URL-safe deterministik; UID tidak pernah menjadi bagian ID dokumen.
    const bytes=new TextEncoder().encode(String(store)+'\u0000'+String(recordId));
    let binary='';
    bytes.forEach(byte=>{binary+=String.fromCharCode(byte);});
    return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }

  const CloudSync={
    get enabled(){return false;},
    validateChange,
    documentId,
    async inspect(){
      const uid=window.getActiveAccountUid?.()||null;
      const stats=await window.getSyncOutboxStats?.()||{uid:null,pending:0,total:0};
      return {
        uid,
        authenticated:Boolean(uid),
        firestoreWritesEnabled:false,
        status:'adapter_and_security_tests_pending',
        outbox:stats
      };
    }
  };
  window.ArkejaCloudSync=Object.freeze(CloudSync);
})();
