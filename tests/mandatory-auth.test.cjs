const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('Google authentication is mandatory before opening any farm database', () => {
  const app=fs.readFileSync('www/js/app.js','utf8');
  assert.match(app,/const accountMode=true/);
  const gate=app.indexOf('if(!user?.uid)');
  const open=app.indexOf('await openDBForAccount(user.uid)');
  assert.ok(gate>=0 && open>gate,'Auth gate must run before account database access');
  const gateBlock=app.slice(gate,open);
  assert.match(gateBlock,/auth-required-signin/);
  assert.match(gateBlock,/ArkejaAuthSession\.signIn\(\)/);
  assert.match(gateBlock,/location\.reload\(\)/);
  assert.match(gateBlock,/main-nav.*hidden=true/s);
});

test('boot restores Firebase session and never falls back to legacy local mode', () => {
  const app=fs.readFileSync('www/js/app.js','utf8');
  const boot=app.slice(app.indexOf("document.addEventListener('DOMContentLoaded'"));
  assert.match(boot,/await window\.ArkejaAuthSession\.initialize\(\)/);
  assert.doesNotMatch(boot,/membuka mode lokal|tetap memulai mode lokal/);
  assert.match(boot,/await App\.init\(\)/);
});

test('logout clears active account database before mandatory login gate is shown again', () => {
  const auth=fs.readFileSync('www/js/auth-session.js','utf8');
  assert.match(auth,/await window\.ArkejaGoogleAuthBridge\.signOut\(\)/);
  assert.match(auth,/await window\.closeAccountDatabase\(\)/);
  assert.match(auth,/return setUser\(null\)/);
});
