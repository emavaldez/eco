/* ECO · lógica de la API de cuentas (sin AWS adentro: la base y el verificador se inyectan) */

export const LIMITS = {
  matchCoins: 1500, // tope de monedas por partida
  missionDay: 1200, // tope de monedas por misiones en un día
  minDur: 15, // una partida dura al menos 15 s
  minGap: 15, // y entre dos reportes pasan al menos 15 s
  importCoins: 50000, // tope de monedas al pasar el progreso local a la cuenta
  startCoins: 300,
  saveBytes: 60000,
  listMax: 3000,
  histPage: 20,
  rankSize: 25,
};
export const MODES = ['br', 'esc', 'carrera', 'tesoro', 'lava', 'corona', 'congelados', 'papa', 'bandera', 'estrellas'];
const STAT_KEYS = ['tags', 'chests', 'gadgets', 'outs', 'builds', 'score'];
const ID_RE = /^[\w-]{1,40}$/;
const BAD = ['puto', 'puta', 'mierda', 'pija', 'concha', 'verga', 'forro', 'pelotud', 'culiad', 'nazi', 'hitler', 'porn', 'sexo', 'fuck', 'shit', 'bitch', 'nigg'];
const AR_OFFSET = 3 * 3600e3; // los días y semanas se cuentan en hora de Argentina

export class HttpError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
export class ConflictError extends Error { constructor() { super('conflict'); } }

const int = (x, lo, hi) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
export const dayOf = (ms) => new Date(ms - AR_OFFSET).toISOString().slice(0, 10);
export function weekOf(ms) {
  const d = new Date(ms - AR_OFFSET); d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)); // jueves de esa semana
  const y = d.getUTCFullYear(), jan4 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
export function cleanName(s) {
  if (typeof s !== 'string') return null;
  const n = s.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (n.length < 3 || n.length > 16 || !/^[\p{L}\p{N} _.-]+$/u.test(n)) return null;
  const flat = n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  return BAD.some((w) => flat.includes(w)) ? null : n;
}
function cleanList(a) {
  if (!Array.isArray(a) || a.length > LIMITS.listMax) throw new HttpError(400, 'guardado_invalido');
  const out = [];
  for (const x of a) { if (typeof x !== 'string' || !ID_RE.test(x)) throw new HttpError(400, 'guardado_invalido'); if (!out.includes(x)) out.push(x); }
  return out;
}
/* el guardado es el monedero de shop.js; se revisa la forma, no los precios (cada uno juega en su navegador) */
export function cleanSave(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new HttpError(400, 'guardado_invalido');
  if (JSON.stringify(s).length > LIMITS.saveBytes) throw new HttpError(413, 'guardado_grande');
  const out = { coins: int(s.coins, 0, 1e9), owned: cleanList(s.owned || []), emotes: cleanList(s.emotes || []), picks: cleanList(s.picks || []), games: int(s.games, 0, 1e7) };
  for (const k of ['eq', 'emote', 'pick']) if (typeof s[k] === 'string' && ID_RE.test(s[k])) out[k] = s[k];
  if (s.mis && typeof s.mis === 'object' && typeof s.mis.day === 'string' && Array.isArray(s.mis.list) && s.mis.list.length <= 5) {
    out.mis = { day: s.mis.day.slice(0, 12), list: s.mis.list.filter((x) => x && ID_RE.test(String(x.id))).map((x) => ({ id: String(x.id), p: int(x.p, 0, 1e6), done: !!x.done })) };
  }
  return out;
}
function publicProfile(P) {
  return { name: P.name || null, coins: P.coins, games: P.games, wins: P.wins, earned: P.earned, byMode: P.byMode || {}, created: P.created, wk: P.wk, wkPts: P.wkPts || 0 };
}
const matchOut = (m) => ({ id: m.sk, t: m.t, mode: m.mode, place: m.place, win: m.win, coins: m.coins, mission: m.mission, dur: m.dur, stats: m.stats || {} });

export function makeApi({ db, verify, now = () => Date.now() }) {
  const userPk = (sub) => `U#${sub}`;
  async function loadProfile(sub, create) {
    const P = await db.get(userPk(sub), 'P');
    if (P || !create) return P;
    const t = now();
    return { pk: userPk(sub), sk: 'P', v: 0, name: null, coins: LIMITS.startCoins, imported: false, created: t, last: 0, games: 0, wins: 0, earned: 0, byMode: {}, wk: weekOf(t), wkPts: 0, misDay: dayOf(t), misSum: 0 };
  }
  /* guarda el perfil con control de versión; si otro pedido lo cambió en el medio, se reintenta */
  async function withProfile(sub, fn) {
    for (let i = 0; i < 4; i++) {
      const P = await loadProfile(sub, true);
      const old = P.v;
      const res = await fn(P);
      P.v = old + 1;
      try { await db.put(P, old === 0 ? null : old); return res; } catch (e) { if (!(e instanceof ConflictError)) throw e; }
    }
    throw new HttpError(409, 'conflicto');
  }
  async function bumpRank(sub, name, wk, pts) {
    if (!name || pts <= 0) return;
    const id = sub.replace(/-/g, '').slice(0, 10);
    for (let i = 0; i < 4; i++) {
      const R = (await db.get('R', wk)) || { pk: 'R', sk: wk, v: 0, top: [] };
      const old = R.v;
      const top = R.top.filter((e) => e.id !== id);
      top.push({ id, n: name, p: pts });
      top.sort((a, b) => b.p - a.p);
      const next = top.slice(0, LIMITS.rankSize);
      if (!next.some((e) => e.id === id) && R.top.length >= LIMITS.rankSize) return; // no entra en el top
      R.top = next; R.v = old + 1;
      try { await db.put(R, old === 0 ? null : old); return; } catch (e) { if (!(e instanceof ConflictError)) throw e; }
    }
  }

  const routes = {
    'GET /me': async (sub) => {
      let P = await loadProfile(sub, false);
      if (!P) { await withProfile(sub, () => null); P = await loadProfile(sub, false); }
      const S = await db.get(userPk(sub), 'S');
      const hist = await db.query(userPk(sub), { below: 'M$', limit: LIMITS.histPage });
      const w = weekOf(now());
      const prof = publicProfile(P); if (prof.wk !== w) { prof.wk = w; prof.wkPts = 0; }
      return { profile: prof, save: S ? S.save : null, imported: !!P.imported, history: hist.map(matchOut), week: w };
    },
    'PUT /save': async (sub, body) => {
      const save = cleanSave(body.save);
      const coins = await withProfile(sub, (P) => {
        const c = body.import && !P.imported ? Math.min(save.coins, LIMITS.importCoins) : Math.min(save.coins, P.coins);
        P.coins = c; P.imported = true; return c;
      });
      save.coins = coins;
      await db.put({ pk: userPk(sub), sk: 'S', save, t: now() });
      return { coins };
    },
    'POST /match': async (sub, b) => {
      const mode = String(b.mode || '');
      if (!MODES.includes(mode)) throw new HttpError(400, 'modo_invalido');
      const dur = int(b.dur, 0, 3600);
      if (dur < LIMITS.minDur) throw new HttpError(400, 'partida_corta');
      const t = now();
      const stats = {}; for (const k of STAT_KEYS) if (b.stats && b.stats[k] != null) stats[k] = int(b.stats[k], 0, 9999);
      const out = await withProfile(sub, (P) => {
        if (t - (P.last || 0) < LIMITS.minGap * 1000) throw new HttpError(429, 'muy_rapido');
        const day = dayOf(t); if (P.misDay !== day) { P.misDay = day; P.misSum = 0; }
        const c = int(b.coins, 0, LIMITS.matchCoins), m = int(b.mission, 0, LIMITS.missionDay - P.misSum);
        const win = !!b.win, place = b.place == null ? null : int(b.place, 1, 200);
        P.misSum += m; P.coins += c + m; P.last = t; P.games += 1; P.wins += win ? 1 : 0; P.earned += c;
        const bm = (P.byMode[mode] = P.byMode[mode] || { g: 0, w: 0, best: 0 });
        bm.g += 1; bm.w += win ? 1 : 0; if (place && (!bm.best || place < bm.best)) bm.best = place;
        const wk = weekOf(t); if (P.wk !== wk) { P.wk = wk; P.wkPts = 0; }
        P.wkPts += c;
        return { c, m, win, place, coins: P.coins, wk, wkPts: P.wkPts, name: P.name };
      });
      const item = { pk: userPk(sub), sk: `M#${String(t).padStart(13, '0')}`, t, mode, place: out.place, win: out.win, coins: out.c, mission: out.m, dur, stats, exp: Math.floor(t / 1000) + 365 * 86400 };
      await db.put(item);
      await bumpRank(sub, out.name, out.wk, out.wkPts);
      return { coins: out.coins, credited: out.c + out.m, wkPts: out.wkPts, match: matchOut(item) };
    },
    'PUT /name': async (sub, b) => {
      const name = cleanName(b.name);
      if (!name) throw new HttpError(400, 'nombre_invalido');
      const r = await withProfile(sub, (P) => { P.name = name; return { wk: P.wk, wkPts: P.wk === weekOf(now()) ? P.wkPts : 0 }; });
      await bumpRank(sub, name, r.wk, r.wkPts);
      return { name };
    },
    'GET /history': async (sub, b, q) => {
      const before = typeof q.before === 'string' && /^M#\d{13}$/.test(q.before) ? q.before : 'M$';
      const hist = await db.query(userPk(sub), { below: before, limit: LIMITS.histPage });
      return { history: hist.map(matchOut) };
    },
    'GET /rank': async (sub, b, q) => {
      const wk = typeof q.week === 'string' && /^\d{4}-W\d{2}$/.test(q.week) ? q.week : weekOf(now());
      const R = await db.get('R', wk);
      const me = sub.replace(/-/g, '').slice(0, 10);
      return { week: wk, top: (R ? R.top : []).map((e, i) => ({ pos: i + 1, name: e.n, pts: e.p, me: e.id === me })) };
    },
    'DELETE /me': async (sub) => { await db.deleteAll(userPk(sub)); return { deleted: true }; },
  };

  return async function handle(req) {
    try {
      const route = routes[`${req.method} ${req.path}`];
      if (!route) throw new HttpError(404, 'no_existe');
      const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      let who;
      try { who = await verify(auth); } catch (e) { throw new HttpError(401, 'sesion_invalida'); }
      let body = {};
      if (req.body) { try { body = JSON.parse(req.body); } catch (e) { throw new HttpError(400, 'json_invalido'); } }
      if (!body || typeof body !== 'object') body = {};
      return { status: 200, body: await route(who.sub, body, req.query || {}) };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { error: e.code } };
      console.error(e);
      return { status: 500, body: { error: 'error_interno' } };
    }
  };
}
