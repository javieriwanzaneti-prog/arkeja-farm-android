/* ============ ARKEJA FARM — Local Activity Notifications ============ */
const ActivityNotifications = {
  CHANNEL_ID: 'arkeja-activity-reminders',
  MAX_PENDING: 450,

  plugin(){
    return window.ArkejaLocalNotifications?.LocalNotifications || null;
  },

  isNative(){
    return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform==='function' && window.Capacitor.isNativePlatform());
  },

  notificationId(activityId){
    const input=String(activityId);
    let hash=2166136261;
    for(let i=0;i<input.length;i++){
      hash^=input.charCodeAt(i);
      hash=Math.imul(hash,16777619);
    }
    return (hash & 0x7fffffff) || 1;
  },

  reminderDate(activity){
    if(!activity || !activity.date) return null;
    const time=/^\d{2}:\d{2}$/.test(String(activity.time||''))?activity.time:'07:00';
    const eventAt=new Date(activity.date+'T'+time+':00');
    if(Number.isNaN(eventAt.getTime())) return null;
    return new Date(eventAt.getTime()-24*60*60*1000);
  },

  async ensureChannel(plugin){
    if(typeof plugin.createChannel!=='function') return;
    try{
      await plugin.createChannel({
        id:this.CHANNEL_ID,
        name:'Pengingat Kegiatan',
        description:'Pengingat jadwal budidaya ARKEJA FARM',
        importance:4,
        visibility:1,
        vibration:true
      });
    }catch(error){
      console.warn('Channel notifikasi tidak dapat dibuat:',error);
    }
  },

  async permission(plugin, request=false){
    let status=await plugin.checkPermissions();
    if(status.display!=='granted' && request) status=await plugin.requestPermissions();
    return status.display==='granted';
  },

  async enable(){
    if(!this.isNative() || !this.plugin()){
      throw new Error('Notifikasi terjadwal hanya tersedia pada APK Android ARKEJA FARM.');
    }
    const plugin=this.plugin();
    const granted=await this.permission(plugin,true);
    if(!granted) return false;
    await this.ensureChannel(plugin);
    Prefs.set('activityNotificationsEnabled',true);
    await this.reconcile();
    return true;
  },

  async disable(){
    Prefs.set('activityNotificationsEnabled',false);
    await this.cancelAllOwned();
  },

  async cancelAllOwned(){
    const plugin=this.plugin();
    if(!this.isNative() || !plugin) return;
    try{
      const pending=await plugin.getPending();
      const owned=(pending.notifications||[]).filter(n=>n.extra?.source==='arkeja-activity');
      if(owned.length) await plugin.cancel({notifications:owned.map(n=>({id:n.id}))});
    }catch(error){
      console.warn('Gagal membatalkan pengingat kegiatan:',error);
    }
  },

  async reconcile(){
    if(!this.isNative()) return {supported:false};
    const plugin=this.plugin();
    if(!plugin) return {supported:false};
    if(Prefs.get('activityNotificationsEnabled',false)!==true){
      await this.cancelAllOwned();
      return {enabled:false,count:0};
    }
    if(!(await this.permission(plugin,false))) return {enabled:true,permission:false,count:0};

    await this.ensureChannel(plugin);
    const now=Date.now();
    const activities=await getAll('activities');
    const notifications=[];
    const seenIds=new Set();
    for(const activity of activities){
      if(!activity || activity.status==='selesai' || activity.realization || activity.realizedAt) continue;
      const at=this.reminderDate(activity);
      if(!at || at.getTime()<=now) continue;
      const id=this.notificationId(activity.id);
      if(seenIds.has(id)){
        console.warn('ID notifikasi duplikat dilewati:',activity.id);
        continue;
      }
      seenIds.add(id);
      const dateLabel=new Date(activity.date+'T00:00:00').toLocaleDateString('id-ID',{
        weekday:'long',day:'numeric',month:'long'
      });
      notifications.push({
        id,
        title:'Pengingat kegiatan ARKEJA FARM',
        body:(activity.title||activity.type||'Kegiatan')+' dijadwalkan besok, '+dateLabel+(activity.time?' pukul '+activity.time:' pukul 07.00')+'.',
        schedule:{at},
        channelId:this.CHANNEL_ID,
        smallIcon:'ic_launcher',
        ongoing:false,
        autoCancel:true,
        allowWhileIdle:true,
        isExactNotification:false,
        extra:{source:'arkeja-activity',activityId:String(activity.id),seasonId:String(activity.seasonId)}
      });
      if(notifications.length>=this.MAX_PENDING) break;
    }

    // Sinkronisasi penuh menjaga jadwal lama tidak tertinggal ketika tanggal berubah,
    // kegiatan dihapus, atau kegiatan telah direalisasikan.
    await this.cancelAllOwned();
    if(notifications.length) await plugin.schedule({notifications});
    return {enabled:true,permission:true,count:notifications.length};
  }
};

window.ActivityNotifications=ActivityNotifications;
