/* ECO · cuentas en la nube: login con Amazon Cognito y la API de guardado (Lambda + DynamoDB).
   Sin datos en cloud-config.js el juego funciona igual que siempre, guardando solo en este navegador. */
import CFG from './cloud-config.js';

const SKEY = 'eco-session-v1';
export const enabled = () => !!(CFG && CFG.region && CFG.userPoolId && CFG.clientId && CFG.api);
/* las cuentas solo andan en las páginas que la API acepta (ver AllowedOrigins en backend/template.yaml) */
export const hostOk = () => !CFG.hosts || !CFG.hosts.length || CFG.hosts.includes(location.hostname);
export const home = () => CFG.home || 'https://eco-two-self.vercel.app';

let S;
function loadS() { if (S !== undefined) return S; try { S = JSON.parse(localStorage.getItem(SKEY)); } catch (e) { S = null; } return S; }
function saveS() { try { if (S) localStorage.setItem(SKEY, JSON.stringify(S)); else localStorage.removeItem(SKEY); } catch (e) { /* sin almacenamiento */ } }
export const loggedIn = () => !!(loadS() && S.refresh);
export const email = () => (loadS() ? S.email : '');
/* identificador del usuario, leído del token (no se verifica acá: lo verifica el servidor) */
export function userId() {
  try { return JSON.parse(atob(S.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch (e) { return ''; }
}

export class CloudError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const MSG = {
  UsernameExistsException: 'Ya hay una cuenta con ese mail. Probá entrar.',
  NotAuthorizedException: 'Mail o contraseña incorrectos.',
  UserNotFoundException: 'Mail o contraseña incorrectos.',
  UserNotConfirmedException: 'Falta confirmar el mail con el código que te mandamos.',
  CodeMismatchException: 'El código no es correcto.',
  ExpiredCodeException: 'El código venció. Pedí uno nuevo.',
  InvalidPasswordException: 'La contraseña tiene que tener al menos 8 caracteres y un número.',
  InvalidParameterException: 'Revisá los datos: el mail o la contraseña no tienen el formato correcto.',
  LimitExceededException: 'Demasiados intentos. Esperá unos minutos.',
  TooManyRequestsException: 'Demasiados intentos. Esperá unos minutos.',
  TooManyFailedAttemptsException: 'Demasiados intentos. Esperá unos minutos.',
  CodeDeliveryFailureException: 'No pudimos mandar el código. Probá de nuevo más tarde.',
};
const API_MSG = {
  muy_rapido: 'Esperá un poco entre partidas.',
  nombre_invalido: 'Ese nombre no se puede usar: de 3 a 16 letras o números, sin malas palabras.',
  sesion_invalida: 'Tu sesión venció. Entrá de nuevo.',
  guardado_grande: 'Tu guardado es demasiado grande.',
};

async function idp(target, body) {
  let r;
  try {
    r = await fetch(`https://cognito-idp.${CFG.region}.amazonaws.com/`, { method: 'POST', headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}` }, body: JSON.stringify(body) });
  } catch (e) { throw new CloudError('red', 'No se pudo conectar. Revisá internet e intentá de nuevo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const t = String(j.__type || '').split('#').pop(); throw new CloudError(t || 'error', MSG[t] || 'Algo salió mal. Probá de nuevo.'); }
  return j;
}
const mailOf = (m) => String(m || '').trim().toLowerCase();
function takeTokens(R, mail) {
  loadS();
  S = { email: mail || (S && S.email) || '', access: R.AccessToken, refresh: R.RefreshToken || (S && S.refresh), exp: Date.now() + (R.ExpiresIn || 3600) * 1000 };
  saveS();
}

export const signUp = (mail, pw) => idp('SignUp', { ClientId: CFG.clientId, Username: mailOf(mail), Password: pw, UserAttributes: [{ Name: 'email', Value: mailOf(mail) }] });
export const confirm = (mail, code) => idp('ConfirmSignUp', { ClientId: CFG.clientId, Username: mailOf(mail), ConfirmationCode: String(code).trim() });
export const resend = (mail) => idp('ResendConfirmationCode', { ClientId: CFG.clientId, Username: mailOf(mail) });
export const forgot = (mail) => idp('ForgotPassword', { ClientId: CFG.clientId, Username: mailOf(mail) });
export const resetPassword = (mail, code, pw) => idp('ConfirmForgotPassword', { ClientId: CFG.clientId, Username: mailOf(mail), ConfirmationCode: String(code).trim(), Password: pw });
export async function signIn(mail, pw) {
  const j = await idp('InitiateAuth', { ClientId: CFG.clientId, AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: mailOf(mail), PASSWORD: pw } });
  if (!j.AuthenticationResult) throw new CloudError('reto', 'Esta cuenta necesita un paso extra que el juego todavía no maneja.');
  takeTokens(j.AuthenticationResult, mailOf(mail));
}

let refreshing = null;
async function accessToken() {
  loadS();
  if (!S || !S.refresh) throw new CloudError('sin_sesion', 'Iniciá sesión.');
  if (S.access && S.exp - 60e3 > Date.now()) return S.access;
  if (!refreshing) {
    refreshing = idp('InitiateAuth', { ClientId: CFG.clientId, AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: S.refresh } })
      .then((j) => takeTokens(j.AuthenticationResult))
      .catch((e) => { if (e.code === 'NotAuthorizedException') { S = null; saveS(); throw new CloudError('sin_sesion', 'Tu sesión venció. Entrá de nuevo.'); } throw e; })
      .finally(() => { refreshing = null; });
  }
  await refreshing;
  return S.access;
}

export async function api(method, path, body) {
  const tok = await accessToken();
  let r;
  try {
    r = await fetch(CFG.api.replace(/\/+$/, '') + path, { method, headers: body ? { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' } : { Authorization: `Bearer ${tok}` }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) { throw new CloudError('red', 'No se pudo conectar con el servidor.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { S = null; saveS(); }
  if (!r.ok) throw new CloudError(j.error || `http_${r.status}`, API_MSG[j.error] || 'El servidor no pudo hacer eso. Probá de nuevo.');
  return j;
}

export async function signOut() {
  const s = loadS(); S = null; saveS();
  if (s && s.refresh) { try { await idp('RevokeToken', { ClientId: CFG.clientId, Token: s.refresh }); } catch (e) { /* igual se cierra en este navegador */ } }
}
export async function deleteAccount() {
  await api('DELETE', '/me');
  const tok = await accessToken();
  await idp('DeleteUser', { AccessToken: tok });
  S = null; saveS();
}
