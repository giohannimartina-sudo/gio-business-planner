import { authorizeMaster, reply, masterConfig, masterHeaders, masterEndpoint, writesEnabled } from '../gio-sync/security.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Diagnostics must never create or update records.
export async function GET(req) {
  const denied = await authorizeMaster(req);
  if (denied) return denied;
  const cfg = masterConfig();
  if (!cfg) return reply({ ok: false, configured: false, error: 'Cloudserver is nog niet ingericht.' }, 503);
  try {
    const res = await fetch(masterEndpoint(cfg, 'updated_at'), {
      headers: masterHeaders(cfg), cache: 'no-store', redirect: 'error'
    });
    if (!res.ok) return reply({ ok: false, error: 'Cloudcontrole mislukt.' }, 502);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length > 1) throw new Error('unexpected result');
    return reply({ ok: true, hasMaster: rows.length === 1, readOnly: !writesEnabled() });
  } catch { return reply({ ok: false, error: 'Cloudcontrole tijdelijk niet beschikbaar.' }, 502); }
}
