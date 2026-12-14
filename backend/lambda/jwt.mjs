/* Verifica el token de acceso de Cognito (RS256) con las claves públicas del grupo de usuarios */
import { createPublicKey, verify as cverify } from 'node:crypto';

const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

export function makeVerifier({ region, poolId, clientId, fetchJwks, now = () => Date.now() }) {
  const iss = `https://cognito-idp.${region}.amazonaws.com/${poolId}`;
  const load = fetchJwks || (async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`jwks ${r.status}`); return r.json(); });
  let keys = null, at = 0;
  async function keyFor(kid) {
    if (!keys || (!keys[kid] && now() - at > 60e3)) {
      const j = await load(`${iss}/.well-known/jwks.json`);
      keys = {};
      for (const k of j.keys || []) if (k.kty === 'RSA') keys[k.kid] = createPublicKey({ key: k, format: 'jwk' });
      at = now();
    }
    return keys[kid];
  }
  return async function verifyToken(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) throw new Error('formato');
    const head = b64json(parts[0]);
    if (head.alg !== 'RS256') throw new Error('alg');
    const key = await keyFor(head.kid);
    if (!key) throw new Error('kid');
    if (!cverify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))) throw new Error('firma');
    const p = b64json(parts[1]);
    if (p.iss !== iss || p.token_use !== 'access' || p.client_id !== clientId) throw new Error('emisor');
    if (!(p.exp * 1000 > now())) throw new Error('vencido');
    if (typeof p.sub !== 'string' || !p.sub) throw new Error('sub');
    return { sub: p.sub };
  };
}
