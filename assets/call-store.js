import { firebaseConfig } from './firebase-config.js';

// The call uses a separate anonymous Firebase session so joining a call never
// signs a student or teacher out of their own account in the same browser.
let sdk, auth, db, boot;

function friendly(error) {
  const code = String(error?.code || '');
  if (code.includes('admin-restricted-operation') || code.includes('operation-not-allowed')) {
    return 'Calls are not enabled yet. Ask your teacher to turn on Anonymous sign-in in Firebase Authentication.';
  }
  if (code.includes('unavailable') || code.includes('network')) return 'Calls need a connection. Check your internet and try again.';
  return error?.message || 'The call could not start.';
}

async function connect() {
  return boot ??= (async () => {
    const base = 'https://www.gstatic.com/firebasejs/13.2.0/';
    const [app, authSDK, firestore] = await Promise.all([
      import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')
    ]);
    sdk = { ...authSDK, ...firestore };
    const instance = app.getApps().find(a => a.name === 'friprep-call') || app.initializeApp(firebaseConfig, 'friprep-call');
    auth = sdk.getAuth(instance); db = sdk.getFirestore(instance);
    await sdk.setPersistence(auth, sdk.browserLocalPersistence);
    await auth.authStateReady();
    if (!auth.currentUser) await sdk.signInAnonymously(auth);
    return auth.currentUser.uid;
  })().catch(error => { boot = null; throw Error(friendly(error)); });
}

const randomId = () => newRoomId();
function newRoomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
}

function room(roomId, ...parts) { return sdk.doc(db, 'friprepCalls', roomId, ...parts); }
function roomCollection(roomId, name) { return sdk.collection(db, 'friprepCalls', roomId, name); }

export async function joinCall(roomId, name) {
  const uid = await connect();
  await sdk.setDoc(room(roomId, 'members', uid), { name, seenAt: sdk.serverTimestamp(), sharing: false });
  return uid;
}

export function watchMembers(roomId, onChange, onError) {
  return sdk.onSnapshot(roomCollection(roomId, 'members'), snapshot => {
    onChange(snapshot.docs.map(doc => {
      const value = doc.data();
      return { id: doc.id, name: value.name || 'Guest', sharing: value.sharing === true, seenAtMs: value.seenAt?.toMillis?.() || 0 };
    }));
  }, error => { onError?.(error); });
}

export async function heartbeat(roomId, uid, name, sharing = false) {
  try { await sdk.setDoc(room(roomId, 'members', uid), { name, seenAt: sdk.serverTimestamp(), sharing: !!sharing }); } catch { }
}

export async function leaveCall(roomId, uid) {
  try { await sdk.deleteDoc(room(roomId, 'members', uid)); } catch { }
}

export function watchSignals(roomId, uid, onSignal, onError) {
  return sdk.onSnapshot(roomCollection(roomId, 'signals'), snapshot => {
    snapshot.docChanges().forEach(change => {
      if (change.type !== 'added') return;
      const value = change.doc.data();
      if (!value || value.to !== uid) return;
      // Only the recipient clears a signal, and only after reading it.
      sdk.deleteDoc(change.doc.ref).catch(() => { });
            try { onSignal(value.from, value.kind, value.payload); } catch { }
    });
  }, error => { onError?.(error); });
}

export async function sendSignal(roomId, from, to, kind, payload) {
  await connect();
  await sdk.setDoc(room(roomId, 'signals', randomId()), { from, to, kind, payload, createdAt: sdk.serverTimestamp() });
}

export function watchStrokes(roomId, onChange, onError) {
  return sdk.onSnapshot(roomCollection(roomId, 'strokes'), snapshot => {
    onChange(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), createdAtMs: doc.data().createdAt?.toMillis?.() || 0 })));
  }, error => { onError?.(error); });
}

export async function addStroke(roomId, uid, stroke) {
  await connect();
  await sdk.setDoc(room(roomId, 'strokes', randomId()), { ...stroke, by: uid, createdAt: sdk.serverTimestamp() });
}

export async function deleteStrokes(roomId, ids) {
  if (!ids.length) return;
  await connect();
  for (let index = 0; index < ids.length; index += 400) {
    const batch = sdk.writeBatch(db);
    ids.slice(index, index + 400).forEach(id => batch.delete(room(roomId, 'strokes', id)));
    await batch.commit();
  }
}
