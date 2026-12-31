import { preservesKnownMissingAttachments } from './attachment-integrity.js';
import { preservesProtectedInvoices } from './invoice-integrity.js';
import { authorizeMaster, reply, masterConfig, masterHeaders, masterEndpoint, MASTER_KEY, writesEnabled } from './security.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const fields = 'device_key,payload,updated_at,updated_by';
const unavailable = () => reply({ configured: false, error: 'Cloudserver is nog niet ingericht.' }, 503);
const conflict = () => reply({ conflict: true, error: 'Cloudversie gewijzigd. Er is niets overschreven.' }, 409);

function allowedKey(req) {
  const keys = new URL(req.url).searchParams.getAll('device_key');
  return keys.length === 0 || (keys.length === 1 && keys[0] === MASTER_KEY);
}
async function readRow(cfg) {
  const res = await fetch(masterEndpoint(cfg, fields), {
    headers: masterHeaders(cfg), cache: 'no-store', redirect: 'error'
  });
  if (!res.ok) throw new Error('master read failed');
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('unexpected master result');
  return rows[0] || null;
}
export async function GET(req) {
  const denied = await authorizeMaster(req);
  if (denied) return denied;
  if (!allowedKey(req)) return reply({ error: 'Ongeldige administratie.' }, 400);
  const cfg = masterConfig();
  if (!cfg) return unavailable();
  try {
    return reply({ configured: true, row: await readRow(cfg), readOnly: !writesEnabled() });
  } catch { return reply({ error: 'Cloudgegevens tijdelijk niet beschikbaar.' }, 502); }
}
export async function POST(req) {
  const denied = await authorizeMaster(req);
  if (denied) return denied;
  if (!allowedKey(req)) return reply({ error: 'Ongeldige administratie.' }, 400);
  if (!writesEnabled()) return reply({ readOnly: true, error: 'Testmodus: cloudgegevens zijn alleen-lezen.' }, 403);
  const cfg = masterConfig();
  if (!cfg) return unavailable();
  let body;
  try { body = await req.json(); } catch { return reply({ error: 'Ongeldige gegevens.' }, 400); }
  if (!body || (body.device_key !== undefined && body.device_key !== MASTER_KEY) ||
      !body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload) ||
      !['klanten','projecten','uren'].every(k => Array.isArray(body.payload[k])))
    return reply({ error: 'Ongeldige administratiegegevens.' }, 400);
  if (body.force) return conflict();
  try {
    const current = await readRow(cfg);
    // Compare the exact server revision, including subsecond precision; no missing-base bypass.
    if (current ? (!current.updated_at || body.base_updated_at !== current.updated_at) : body.base_updated_at != null)
      return conflict();
    if (current && !preservesProtectedInvoices(current.payload, body.payload))
      return reply({ conflict: true, protectedInvoices: true, error: 'Historische of definitieve factuurgegevens en gekoppelde betalingen mogen niet worden verwijderd of gewijzigd. Niets overschreven.' }, 409);
    if (!preservesKnownMissingAttachments(current?.payload, body.payload))
      return reply({ conflict: true, protectedAttachments: true, error: 'Nieuwe of gewijzigde benoemde bijlagen zonder inhoud mogen niet automatisch worden opgeslagen. Niets overschreven.' }, 409);
    const previousMs = current ? Date.parse(current.updated_at) : 0;
    if (current && !Number.isFinite(previousMs)) return conflict();
    const change = {
      payload: body.payload,
      updated_at: new Date(Math.max(Date.now(), previousMs + 1)).toISOString(),
      updated_by: String(body.updated_by || 'GIO master').slice(0, 120)
    };
    // A concurrent update changes the revision, making this PATCH affect zero rows.
    // First insert uses the primary key constraint without an upsert that could overwrite.
    const endpoint = current
      ? masterEndpoint(cfg, fields) + '&updated_at=eq.' + encodeURIComponent(current.updated_at)
      : cfg.url + '/rest/v1/gio_sync_state?select=' + fields;
    const res = await fetch(endpoint, {
      method: current ? 'PATCH' : 'POST',
      headers: masterHeaders(cfg), cache: 'no-store', redirect: 'error',
      body: JSON.stringify(current ? change : { device_key: MASTER_KEY, ...change })
    });
    if (res.status === 409) return conflict();
    if (!res.ok) return reply({ error: 'Cloud opslaan mislukt.' }, 502);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length !== 1 || !rows[0].updated_at) return conflict();
    return reply({ configured: true, row: rows[0], readOnly: false });
  } catch { return reply({ error: 'Cloud tijdelijk niet beschikbaar.' }, 502); }
}
