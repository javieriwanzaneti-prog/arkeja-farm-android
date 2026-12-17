/* Native Firebase Authentication session facade.
 * Firebase Android SDK persists the authenticated user between app launches.
 * This module never copies or deletes agricultural data.
 */
(function(){
  const state={currentUser:null,initialized:false,error:null,listeners:new Set()};
  function publish(){
    state.listeners.forEach(listener=>{try{listener(state.currentUser);}catch(error){console.warn('Auth listener failed',error);}});
    window.dispatchEvent(new CustomEvent('arkeja:auth-state-changed',{detail:{user:state.currentUser}}));
  }
  function setUser(user){
    state.currentUser=user&&typeof user.uid==='string'&&user.uid?Object.freeze({...user}):null;
    publish();
    return state.currentUser;
  }
  const session={
    get currentUser(){return state.currentUser;},
    get initialized(){return state.initialized;},
    get error(){return state.error;},
    async initialize(){
      if(state.initialized)return state.currentUser;
      try{
        if(!window.ArkejaGoogleAuthBridge?.isNative){
          state.currentUser=null;
        }else{
          state.currentUser=await window.ArkejaGoogleAuthBridge.getCurrentUser();
        }
        state.error=null;
      }catch(error){
        state.error=error;
        state.currentUser=null;
        console.error('Firebase session could not be restored:',error);
      }
      state.initialized=true;
      publish();
      return state.currentUser;
    },
    async signIn(){
      if(!window.ArkejaGoogleAuthBridge?.isNative)throw new Error('Login Google hanya tersedia melalui aplikasi Android.');
      const user=await window.ArkejaGoogleAuthBridge.signIn();
      state.error=null;
      return setUser(user);
    },
    async signOut(){
      if(!window.ArkejaGoogleAuthBridge?.isNative)throw new Error('Logout akun native tidak tersedia pada platform ini.');
      await window.ArkejaGoogleAuthBridge.signOut();
      if(typeof window.closeAccountDatabase==='function')await window.closeAccountDatabase();
      return setUser(null);
    },
    subscribe(listener){
      if(typeof listener!=='function')return ()=>{};
      state.listeners.add(listener);
      return ()=>state.listeners.delete(listener);
    }
  };
  window.ArkejaAuthSession=session;
})();
