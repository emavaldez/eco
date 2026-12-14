import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApi, cleanName, weekOf, LIMITS } from '../lambda/core.mjs';
import { makeVerifier } from '../lambda/jwt.mjs';
import { REGION, POOL, CLIENT, JWKS, token, memDb } from './helpers.mjs';

function setup() {
  let t = Date.parse('2026-12-14T15:00:00-03:00');
  const db = memDb();
  const verify = makeVerifier({ region: REGION, poolId: POOL, clientId: CLIENT, fetchJwks: async () => JWKS, now: () => t });
  const api = makeApi({ db, verify, now: () => t });
  const tok = token();
  const call = (method, path, body, query) => api({ method, path, headers: { authorization: `Bearer ${tok}` }, body: body ? JSON.stringify(body) : '', query });
  return { db, api, call, tick: (s) => { t += s * 1000; }, now: () => t };
}

test('sin token o con token malo responde 401', async () => {
  const { api } = setup();
  const r1 = await api({ method: 'GET', path: '/me', headers: {}, body: '' });
  assert.equal(r1.status, 401);
  const bad = token({ client_id: 'otro' });
  const r2 = await api({ method: 'GET', path: '/me', headers: { authorization: `Bearer ${bad}` }, body: '' });
  assert.equal(r2.status, 401);
  const old = token({ exp: Math.floor(Date.parse('2026-12-14T15:00:00-03:00') / 1000) - 10 });
  const r3 = await api({ method: 'GET', path: '/me', headers: { authorization: `Bearer ${old}` }, body: '' });
  assert.equal(r3.status, 401);
  const forged = token({ token_use: 'id' });
  assert.equal((await api({ method: 'GET', path: '/me', headers: { authorization: `Bearer ${forged}` }, body: '' })).status, 401);
  const tampered = token().split('.'); tampered[1] = Buffer.from(JSON.stringify({ sub: 'x' })).toString('base64url');
  assert.equal((await api({ method: 'GET', path: '/me', headers: { authorization: `Bearer ${tampered.join('.')}` }, body: '' })).status, 401);
});

test('primer ingreso crea el perfil y permite pasar el progreso local una sola vez', async () => {
  const { call } = setup();
  const me = await call('GET', '/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.profile.coins, LIMITS.startCoins);
  assert.equal(me.body.imported, false);
  assert.equal(me.body.save, null);
  const local = { coins: 999999, owned: ['base', 'gen-a'], emotes: ['saludo'], picks: ['p1'], eq: 'gen-a', games: 12 };
  const imp = await call('PUT', '/save', { save: local, import: true });
  assert.equal(imp.status, 200);
  assert.equal(imp.body.coins, LIMITS.importCoins);
  const again = await call('PUT', '/save', { save: { ...local, coins: 999999 }, import: true });
  assert.equal(again.body.coins, LIMITS.importCoins, 'el segundo import no puede subir monedas');
  const me2 = await call('GET', '/me');
  assert.deepEqual(me2.body.save.owned, ['base', 'gen-a']);
  assert.equal(me2.body.imported, true);
});

test('las monedas solo suben con partidas, con topes', async () => {
  const { call, tick } = setup();
  await call('GET', '/me');
  const m1 = await call('POST', '/match', { mode: 'br', place: 1, win: true, coins: 99999, mission: 400, dur: 200, stats: { tags: 3, chests: 9 } });
  assert.equal(m1.status, 200);
  assert.equal(m1.body.coins, LIMITS.startCoins + LIMITS.matchCoins + 400);
  const fast = await call('POST', '/match', { mode: 'br', coins: 10, dur: 30 });
  assert.equal(fast.status, 429, 'dos partidas seguidas sin esperar');
  tick(20);
  const m2 = await call('POST', '/match', { mode: 'esc', place: 50, coins: 100, mission: 5000, dur: 120 });
  assert.equal(m2.body.coins, m1.body.coins + 100 + (LIMITS.missionDay - 400), 'misiones con tope diario');
  tick(20);
  const short = await call('POST', '/match', { mode: 'esc', coins: 100, dur: 3 });
  assert.equal(short.status, 400);
  const badMode = await call('POST', '/match', { mode: 'pelea', coins: 100, dur: 60 });
  assert.equal(badMode.status, 400);
  /* el guardado no puede subir monedas */
  const s = await call('PUT', '/save', { save: { coins: 1e8, owned: ['base'] } });
  assert.equal(s.body.coins, m2.body.coins);
  const spend = await call('PUT', '/save', { save: { coins: 50, owned: ['base', 'gen-b'] } });
  assert.equal(spend.body.coins, 50);
  const me = await call('GET', '/me');
  assert.equal(me.body.profile.coins, 50);
  assert.equal(me.body.profile.games, 2);
  assert.equal(me.body.profile.wins, 1);
  assert.deepEqual(me.body.profile.byMode.br, { g: 1, w: 1, best: 1 });
  assert.equal(me.body.history.length, 2);
  assert.equal(me.body.history[0].mode, 'esc', 'historial de la más nueva a la más vieja');
  assert.deepEqual(me.body.history[1].stats, { tags: 3, chests: 9 });
});

test('historial paginado', async () => {
  const { call, tick } = setup();
  for (let i = 0; i < 25; i++) { tick(20); const r = await call('POST', '/match', { mode: 'lava', coins: i, dur: 60 }); assert.equal(r.status, 200); }
  const p1 = await call('GET', '/history', null, {});
  assert.equal(p1.body.history.length, LIMITS.histPage);
  assert.equal(p1.body.history[0].coins, 24);
  const p2 = await call('GET', '/history', null, { before: p1.body.history.at(-1).id });
  assert.equal(p2.body.history.length, 5);
  assert.equal(p2.body.history.at(-1).coins, 0);
});

test('ranking semanal con nombre', async () => {
  const { api, call, tick, now } = setup();
  const bad = await call('PUT', '/name', { name: 'x' });
  assert.equal(bad.status, 400);
  assert.equal((await call('PUT', '/name', { name: 'pelotudo99' })).status, 400);
  assert.equal((await call('PUT', '/name', { name: 'Emma Ñandú' })).status, 200);
  tick(20); await call('POST', '/match', { mode: 'br', coins: 120, dur: 60 });
  const other = token({ sub: 'zzzz-yyyy' });
  const call2 = (m, p, b) => api({ method: m, path: p, headers: { authorization: `Bearer ${other}` }, body: b ? JSON.stringify(b) : '' });
  await call2('PUT', '/name', { name: 'Rival' });
  await call2('POST', '/match', { mode: 'br', coins: 300, dur: 60 });
  tick(20); await call('POST', '/match', { mode: 'br', coins: 100, dur: 60 });
  const r = await call('GET', '/rank');
  assert.equal(r.body.week, weekOf(now()));
  assert.deepEqual(r.body.top.map((e) => [e.name, e.pts, e.me]), [['Rival', 300, false], ['Emma Ñandú', 220, true]]);
  /* la semana siguiente arranca de cero */
  tick(7 * 86400);
  const r2 = await call('GET', '/rank');
  assert.equal(r2.body.top.length, 0);
  const me = await call('GET', '/me');
  assert.equal(me.body.profile.wkPts, 0);
});

test('guardados inválidos', async () => {
  const { call } = setup();
  assert.equal((await call('PUT', '/save', { save: { coins: 1, owned: ['<script>'] } })).status, 400);
  assert.equal((await call('PUT', '/save', { save: { coins: 1, owned: Array.from({ length: 4000 }, (_, i) => `id${i}`) } })).status, 400);
  assert.equal((await call('PUT', '/save', { save: 'hola' })).status, 400);
  assert.equal((await call('GET', '/nada')).status, 404);
});

test('borrar la cuenta borra todo', async () => {
  const { db, call, tick } = setup();
  await call('GET', '/me'); tick(20);
  await call('POST', '/match', { mode: 'br', coins: 10, dur: 60 });
  await call('PUT', '/save', { save: { coins: 1, owned: ['base'] } });
  assert.ok([...db.m.values()].some((x) => x.pk.startsWith('U#')));
  assert.equal((await call('DELETE', '/me')).status, 200);
  assert.ok(![...db.m.values()].some((x) => x.pk.startsWith('U#')));
});

test('nombres y semanas', () => {
  assert.equal(cleanName('  Juan   Pérez '), 'Juan Pérez');
  assert.equal(cleanName('ab'), null);
  assert.equal(cleanName('<b>hola</b>'), null);
  assert.equal(cleanName('P.U.T.O'), null);
  assert.equal(weekOf(Date.parse('2026-12-14T12:00:00Z')), '2026-W51');
  assert.equal(weekOf(Date.parse('2027-01-01T12:00:00Z')), '2026-W53');
  assert.equal(weekOf(Date.parse('2026-01-01T12:00:00Z')), '2026-W01');
  /* domingo 23:30 en Argentina sigue siendo esa semana */
  assert.equal(weekOf(Date.parse('2026-12-21T02:30:00Z')), '2026-W51');
});
