import { Capacitor, registerPlugin } from '@capacitor/core';

const NativeGoogleAuth = registerPlugin('ArkejaGoogleAuth');

window.ArkejaGoogleAuthBridge = {
  isNative: Capacitor.isNativePlatform(),
  async signIn() {
    if (!Capacitor.isNativePlatform()) {
      throw new Error('Login Google native hanya tersedia pada aplikasi Android.');
    }
    const result = await NativeGoogleAuth.signIn();
    if (!result || typeof result.idToken !== 'string' || !result.idToken) {
      throw new Error('Google tidak mengembalikan ID Token.');
    }
    return { idToken: result.idToken };
  },
  async signOut() {
    if (!Capacitor.isNativePlatform()) return;
    await NativeGoogleAuth.signOut();
  }
};
