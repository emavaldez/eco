import { generateKeyPairSync, sign } from 'node:crypto';
import { ConflictError } from '../lambda/core.mjs';

export const REGION = 'sa-east-1', POOL = 'sa-east-1_TEST', CLIENT = 'cliente123';
export const ISS = `https://cognito-idp.${REGION}.amazonaws.com/${POOL}`;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const JWKS = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }] };

export function token(claims = {}, { kid = 'k1', key = privateKey } = {}) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'RS256', kid });
  const body = enc({ iss: ISS, token_use: 'access', client_id: CLIENT, sub: 'aaaa-bbbb-cccc-dddd', exp: Math.floor(Date.now() / 1000) + 3650 * 86400, ...claims });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
}

/* base en memoria con la misma semántica que usa index.mjs */
export function memDb() {
  const m = new Map();
  const k = (pk, sk) => `${pk}\u0000${sk}`;
  return {
    m,
    async get(pk, sk) { const x = m.get(k(pk, sk)); return x ? structuredClone(x) : null; },
    async put(item, expect) {
      const cur = m.get(k(item.pk, item.sk));
      if (expect === null && cur) throw new ConflictError();
      if (typeof expect === 'number' && (!cur || cur.v !== expect)) throw new ConflictError();
      m.set(k(item.pk, item.sk), structuredClone(item));
    },
    async query(pk, { below, limit }) {
      return [...m.values()].filter((x) => x.pk === pk && x.sk >= 'M#' && x.sk < below).sort((a, b) => (a.sk < b.sk ? 1 : -1)).slice(0, limit).map((x) => structuredClone(x));
    },
    async deleteAll(pk) { for (const [key, x] of m) if (x.pk === pk) m.delete(key); },
  };
}
