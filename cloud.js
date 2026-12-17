/* ECO · cuentas en la nube con Firebase: login (mail y contraseña, o Google) y datos en Firestore.
   Las reglas de firebase/firestore.rules hacen de servidor: nadie toca datos ajenos y las monedas tienen topes.
   Sin datos en cloud-config.js el juego funciona igual que siempre, guardando solo en este navegador. */
import CFG from './cloud-config.js';

const SDK = '13.5.1';
const FB = CFG.firebase || {};
export const enabled = () => !!(FB.apiKey && FB.projectId && FB.authDomain);
/* las cuentas solo andan en las páginas autorizadas en Firebase (Authentication → Configuración → Dominios autorizados) */
export const hostOk = () => !CFG.hosts || !CFG.hosts.length || CFG.hosts.includes(location.hostname);
export const home = () => CFG.home || 'https://eco-two-self.vercel.app';

export const LIMITS = { matchCoins: 1500, missionDay: 1200, minGap: 15, minDur: 15, importCoins: 50000, startCoins: 300, histPage: 20, rankSize: 25 };
const AR = 3 * 3600e3, DAY = 864e5;
/* lo mismo que calculan las reglas: días y semanas en hora de Argentina, semana de lunes a domingo */
export const dayIdx = (ms) => Math.floor((ms - AR) / DAY);
export const weekIdx = (ms) => Math.floor((ms - AR + 3 * DAY) / (7 * DAY));
export const weekStart = (wk) => wk * 7 * DAY - 3 * DAY + AR; /* lunes 00:00 en Argentina, en ms */

export class CloudError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const MSG = {
  'auth/email-already-in-use': 'Ya hay una cuenta con ese mail. Probá entrar.',
  'auth/invalid-credential': 'Mail o contraseña incorrectos.',
  'auth/wrong-password': 'Mail o contraseña incorrectos.',
  'auth/user-not-found': 'Mail o contraseña incorrectos.',
  'auth/invalid-email': 'Ese mail no tiene un formato válido.',
  'auth/missing-password': 'Escribí la contraseña.',
  'auth/weak-password': 'La contraseña tiene que tener al menos 8 caracteres y un número.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
  'auth/network-request-failed': 'No se pudo conectar. Revisá internet e intentá de nuevo.',
  'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de terminar.',
  'auth/cancelled-popup-request': 'Se cerró la ventana de Google antes de terminar.',
  'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes para esta página.',
  'auth/unauthorized-domain': 'Esta página no está autorizada para entrar con cuenta.',
  'auth/operation-not-allowed': 'Ese tipo de cuenta no está activado todavía.',
  'auth/requires-recent-login': 'Por seguridad, volvé a escribir tu contraseña.',
  'auth/account-exists-with-different-credential': 'Ese mail ya tiene cuenta con contraseña. Entrá con tu mail.',
  'permission-denied': 'El servidor no aceptó ese cambio.',
  unavailable: 'No se pudo conectar con el servidor.',
  muy_rapido: 'Esperá un poco entre partidas.',
};
const fail = (e) => { const c = (e && e.code) || 'error'; return e instanceof CloudError ? e : new CloudError(c, MSG[c] || 'Algo salió mal. Probá de nuevo.'); };

let fb = null, fbP = null;
/* carga el SDK oficial de Firebase recién cuando hace falta */
function sdk() {
  if (fb) return Promise.resolve(fb);
  if (!fbP) {
    const base = `https://www.gstatic.com/firebasejs/${SDK}/`;
    fbP = Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]).then(([app, A, F]) => {
      const fa = app.initializeApp(FB);
      const auth = A.getAuth(fa); auth.languageCode = 'es';
      const db = F.getFirestore(fa);
      if (CFG.emulators) { A.connectAuthEmulator(auth, CFG.emulators.auth, { disableWarnings: true }); const [h, p] = CFG.emulators.firestore.split(':'); F.connectFirestoreEmulator(db, h, Number(p)); }
      fb = { auth, db, A, F };
      return fb;
    }).catch((e) => { fbP = null; throw new CloudError('sdk', 'No se pudo cargar el sistema de cuentas. Revisá internet.'); });
  }
  return fbP;
}

/* ---------- sesión ---------- */
export async function whenReady() {
  const { auth, A } = await sdk();
  await new Promise((res) => { const off = A.onAuthStateChanged(auth, () => { off(); res(); }); });
  return !!auth.currentUser;
}
export const loggedIn = () => !!(fb && fb.auth.currentUser);
export const email = () => (fb && fb.auth.currentUser ? fb.auth.currentUser.email || '' : '');
export const uid = () => (fb && fb.auth.currentUser ? fb.auth.currentUser.uid : '');
export const isGoogle = () => !!(fb && fb.auth.currentUser && fb.auth.currentUser.providerData.some((p) => p.providerId === 'google.com'));
const mailOf = (m) => String(m || '').trim().toLowerCase();

export async function signUp(mail, pw) {
  const { auth, A } = await sdk();
  try { await A.createUserWithEmailAndPassword(auth, mailOf(mail), pw); } catch (e) { throw fail(e); }
}
export async function signIn(mail, pw) {
  const { auth, A } = await sdk();
  try { await A.signInWithEmailAndPassword(auth, mailOf(mail), pw); } catch (e) { throw fail(e); }
}
export async function signInGoogle() {
  const { auth, A } = await sdk();
  try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); } catch (e) { throw fail(e); }
}
export async function forgot(mail) {
  const { auth, A } = await sdk();
  try { await A.sendPasswordResetEmail(auth, mailOf(mail)); } catch (e) { if (e.code !== 'auth/user-not-found') throw fail(e); }
}
export async function signOut() {
  const { auth, A } = await sdk();
  await A.signOut(auth);
}

/* ---------- datos ---------- */
const userRef = () => fb.F.doc(fb.db, 'users', uid());
const tms = (t) => (t && t.toMillis ? t.toMillis() : 0);
function matchOut(d) { const m = d.data(); return { id: d.id, t: tms(m.t) || Date.now(), mode: m.mode, place: m.place, win: m.win, coins: m.coins, mission: m.mission, dur: m.dur, stats: m.stats || {} }; }
function profileOut(P) { return { name: P.name || null, coins: P.coins, games: P.games, wins: P.wins, earned: P.earned, byMode: P.byMode || {}, wk: P.wk, wkPts: P.wkPts, last: tms(P.last) }; }
/* lo que va al guardado: el monedero sin las monedas (las monedas van aparte, con sus reglas) */
export function cleanSave(w) {
  const ids = (a, n) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && /^[\w-]{1,40}$/.test(x)).slice(0, n) : []);
  const s = { owned: ids(w.owned, 3000), emotes: ids(w.emotes, 500), picks: ids(w.picks, 500), games: Math.max(0, Math.round(w.games || 0)) };
  for (const k of ['eq', 'emote', 'pick']) if (typeof w[k] === 'string') s[k] = w[k];
  if (w.mis && typeof w.mis === 'object') s.mis = JSON.parse(JSON.stringify(w.mis));
  return s;
}

export async function loadMe() {
  const { F } = await sdk();
  try {
    const snap = await F.getDoc(userRef());
    if (!snap.exists()) return { exists: false };
    const P = snap.data();
    const h = await F.getDocs(F.query(F.collection(userRef(), 'matches'), F.orderBy('t', 'desc'), F.limit(LIMITS.histPage)));
    const wk = weekIdx(Date.now()); const prof = profileOut(P); if (prof.wk !== wk) prof.wkPts = 0;
    return { exists: true, profile: prof, save: P.save || null, history: h.docs.map(matchOut), week: wk };
  } catch (e) { throw fail(e); }
}
export async function createProfile({ coins, save, name }) {
  const { F } = await sdk();
  const now = Date.now();
  try {
    await F.setDoc(userRef(), { name: name || null, coins: Math.min(LIMITS.importCoins, Math.max(0, Math.round(coins))), games: 0, wins: 0, earned: 0, wk: weekIdx(now), wkPts: 0, misDay: dayIdx(now), misSum: 0, last: F.serverTimestamp(), lastMatch: '', created: F.serverTimestamp(), byMode: {}, save: cleanSave(save || {}) });
  } catch (e) { throw fail(e); }
}
/* guarda compras y lo equipado; las monedas solo pueden bajar. Devuelve las monedas que quedaron */
export async function saveWallet(w) {
  const { F, db } = await sdk();
  try {
    return await F.runTransaction(db, async (tx) => {
      const s = await tx.get(userRef()); const P = s.data();
      const coins = Math.min(Math.max(0, Math.round(w.coins)), P.coins);
      tx.update(userRef(), { save: cleanSave(w), coins });
      return coins;
    });
  } catch (e) { throw fail(e); }
}
/* termina una partida: suma monedas con topes, guarda la partida y actualiza el ranking, todo junto */
export async function reportMatch(ev, w) {
  const { F, db } = await sdk();
  try {
    return await F.runTransaction(db, async (tx) => {
      const s = await tx.get(userRef()); const P = s.data(); const now = Date.now();
      if (now - tms(P.last) < (LIMITS.minGap + 1) * 1000) throw new CloudError('muy_rapido', MSG.muy_rapido);
      const misDay = Math.max(dayIdx(now), P.misDay), wk = Math.max(weekIdx(now), P.wk);
      const base = misDay === P.misDay ? P.misSum : 0;
      const c = Math.max(0, Math.min(LIMITS.matchCoins, Math.round(ev.coins || 0)));
      const m = Math.max(0, Math.min(LIMITS.missionDay - base, Math.round(ev.mission || 0)));
      const wkPts = (wk === P.wk ? P.wkPts : 0) + c;
      const byMode = { ...(P.byMode || {}) }; const bm = { g: 0, w: 0, best: 0, ...(byMode[ev.mode] || {}) };
      bm.g += 1; bm.w += ev.win ? 1 : 0; if (ev.place && (!bm.best || ev.place < bm.best)) bm.best = ev.place; byMode[ev.mode] = bm;
      const mref = F.doc(F.collection(userRef(), 'matches'));
      const stats = {}; for (const k of ['tags', 'chests', 'gadgets', 'outs', 'builds', 'score']) if (ev.stats && ev.stats[k] != null) stats[k] = Math.max(0, Math.min(9999, Math.round(ev.stats[k])));
      const match = { t: F.serverTimestamp(), mode: ev.mode, place: ev.place == null ? null : Math.max(1, Math.min(200, Math.round(ev.place))), win: !!ev.win, coins: c, mission: m, dur: Math.max(15, Math.min(3600, Math.round(ev.dur))), stats };
      const coins = P.coins + c + m;
      tx.set(mref, match);
      tx.update(userRef(), { coins, games: P.games + 1, wins: P.wins + (ev.win ? 1 : 0), earned: P.earned + c, misDay, misSum: base + m, wk, wkPts, last: F.serverTimestamp(), lastMatch: mref.id, byMode, save: cleanSave({ ...w }) });
      if (P.name && wkPts > 0) tx.set(F.doc(db, 'ranks', String(wk), 'players', uid()), { n: P.name, p: wkPts });
      return { coins, credited: c + m, wkPts, wk, match: { id: mref.id, t: now, mode: match.mode, place: match.place, win: match.win, coins: c, mission: m, dur: match.dur, stats } };
    });
  } catch (e) { throw fail(e); }
}
export async function setName(name) {
  const { F, db } = await sdk();
  try {
    await F.runTransaction(db, async (tx) => {
      const s = await tx.get(userRef()); const P = s.data();
      tx.update(userRef(), { name });
      if (P.wkPts > 0 && P.wk === weekIdx(Date.now())) tx.set(F.doc(db, 'ranks', String(P.wk), 'players', uid()), { n: name, p: P.wkPts });
    });
  } catch (e) { throw fail(e); }
}
export async function history(beforeMs) {
  const { F } = await sdk();
  try {
    const h = await F.getDocs(F.query(F.collection(userRef(), 'matches'), F.orderBy('t', 'desc'), F.startAfter(F.Timestamp.fromMillis(beforeMs)), F.limit(LIMITS.histPage)));
    return h.docs.map(matchOut);
  } catch (e) { throw fail(e); }
}
export async function rank(wk = weekIdx(Date.now())) {
  const { F, db } = await sdk();
  try {
    const r = await F.getDocs(F.query(F.collection(db, 'ranks', String(wk), 'players'), F.orderBy('p', 'desc'), F.limit(LIMITS.rankSize)));
    return { week: wk, top: r.docs.map((d, i) => ({ pos: i + 1, name: d.data().n, pts: d.data().p, me: d.id === uid() })) };
  } catch (e) { throw fail(e); }
}
/* borra la cuenta: primero confirma la identidad (contraseña o Google), después los datos y el usuario */
export async function deleteAccount(pw) {
  const { auth, A, F, db } = await sdk();
  const u = auth.currentUser;
  try {
    if (isGoogle()) await A.reauthenticateWithPopup(u, new A.GoogleAuthProvider());
    else await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, pw));
    for (;;) {
      const h = await F.getDocs(F.query(F.collection(userRef(), 'matches'), F.limit(300)));
      if (h.empty) break;
      const b = F.writeBatch(db); h.docs.forEach((d) => b.delete(d.ref)); await b.commit();
    }
    const s = await F.getDoc(userRef());
    if (s.exists()) {
      const b = F.writeBatch(db);
      const wk = s.data().wk; if (Number.isInteger(wk)) b.delete(F.doc(db, 'ranks', String(wk), 'players', u.uid));
      b.delete(userRef()); await b.commit();
    }
    await A.deleteUser(u);
  } catch (e) { throw fail(e); }
}
