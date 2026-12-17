import { Capacitor, registerPlugin } from '@capacitor/core';

const NativeGoogleAuth = registerPlugin('ArkejaGoogleAuth');

function normalizeUser(result) {
  const user = result?.user;
  if (!user || typeof user.uid !== 'string' || !user.uid) return null;
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    photoUrl: user.photoUrl || '',
    emailVerified: Boolean(user.emailVerified)
  };
}

window.ArkejaGoogleAuthBridge = {
  isNative: Capacitor.isNativePlatform(),
  async getCurrentUser() {
    if (!Capacitor.isNativePlatform()) return null;
    return normalizeUser(await NativeGoogleAuth.getCurrentUser());
  },
  async signIn() {
    if (!Capacitor.isNativePlatform()) {
      throw new Error('Login Google native hanya tersedia pada aplikasi Android.');
    }
    const user = normalizeUser(await NativeGoogleAuth.signIn());
    if (!user) throw new Error('Firebase tidak mengembalikan sesi pengguna yang valid.');
    return user;
  },
  async signOut() {
    if (!Capacitor.isNativePlatform()) return;
    await NativeGoogleAuth.signOut();
  }
};
