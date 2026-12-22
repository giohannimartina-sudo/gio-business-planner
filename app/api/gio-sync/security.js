// Access tokens are verified against the login project, not the service-role project.
// A valid session alone is insufficient: only the configured owner may read the master.
export function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' } });
}
const clean = value => String(value || '').trim();
function projectUrl(value) {
  try {
    const u = new URL(clean(value));
    if (u.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(u.hostname) ||
        u.port || u.username || u.password || u.search || u.hash || u.pathname !== '/') return '';
    return u.origin;
  } catch { return ''; }
}
export async function authorizeMaster(req) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.headers.get('authorization') || '');
  if (!match) return reply({ error: 'Log eerst in bij Cloud Sync.' }, 401);
  const owner = clean(process.env.GIO_SYNC_OWNER_ID);
  const url = projectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!owner || !url || !key) return reply({ configured: false, error: 'Cloudbeveiliging is nog niet ingericht.' }, 503);
  try {
    const r = await fetch(url + '/auth/v1/user', {
      headers: { apikey: key, Authorization: 'Bearer ' + match[1] },
      cache: 'no-store', redirect: 'error'
    });
    if (r.status === 401 || r.status === 403 || r.status === 400)
      return reply({ error: 'Sessie verlopen. Log opnieuw in bij Cloud Sync.' }, 401);
    if (!r.ok) return reply({ error: 'Cloudlogin tijdelijk niet beschikbaar.' }, 503);
    const user = await r.json();
    if (user.id !== owner || user.is_anonymous === true)
      return reply({ error: 'Geen toegang tot deze administratie.' }, 403);
    return null;
  } catch {
    return reply({ error: 'Cloudlogin tijdelijk niet beschikbaar.' }, 503);
  }
}
export function masterConfig() {
  // Never send a secret to the login project as a fallback.
  const url = projectUrl(process.env.SUPABASE_URL);
  const secret = clean(process.env.SUPABASE_SECRET_KEY);
  const legacy = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || (secret && !secret.startsWith('sb_secret_')) || (!secret && !legacy)) return null;
  // Validate a legacy key's role locally before accepting it as a service credential.
  if (!secret) {
    try {
      if (JSON.parse(Buffer.from(legacy.split('.')[1], 'base64url').toString('utf8')).role !== 'service_role') return null;
    } catch { return null; }
  }
  return { url, key: secret || legacy, legacy: !secret };
}
export function masterHeaders(cfg) {
  return {
    apikey: cfg.key,
    ...(cfg.legacy ? { Authorization: 'Bearer ' + cfg.key } : {}),
    'Content-Type': 'application/json',
    Prefer: 'return=representation'
  };
}
export const MASTER_KEY = 'gio-master';
// Explicit opt-in; previews are always read-only until a separate reviewed release.
export function writesEnabled() {
  return process.env.VERCEL_ENV !== 'preview' && process.env.GIO_SYNC_ALLOW_WRITES === 'true';
}
export function masterEndpoint(cfg, select) {
  return cfg.url + '/rest/v1/gio_sync_state?device_key=eq.' + MASTER_KEY + '&select=' + select;
}
