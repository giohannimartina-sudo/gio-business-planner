export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const problem = (status, error) => Response.json({error}, {status});
const conflict = () => problem(409, 'Cloudversie gewijzigd. Niets overschreven.');

async function sync(req, write) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const authorization = req.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return problem(401, 'Log eerst in bij Cloud.');
  if (!url || !apikey) return problem(503, 'Supabase is niet ingesteld.');
  const headers = {apikey, authorization, 'Content-Type':'application/json', Prefer:'return=representation'};
  const options = {headers, cache:'no-store'};
  try {
    // Dezelfde sessie en RLS als planner_data. Accepteer geen account-ID uit de aanvraag.
    const auth = await fetch(url + '/auth/v1/user', options);
    if (!auth.ok) return problem(401, 'Cloudsessie verlopen.');
    const {id} = await auth.json();
    if (!id) return problem(401, 'Ongeldige sessie.');
    const table = url + '/rest/v1/planner_data';
    const own = table + '?user_id=eq.' + encodeURIComponent(id);
    let response;
    if (write) {
      const body = await req.json().catch(()=>null);
      if (!body?.payload || !['klanten','projecten','uren'].every(k=>Array.isArray(body.payload[k])))
        return problem(400,'Onvolledige plannergegevens.');
      const base = body.base_updated_at;
      if (base !== null && (typeof base !== 'string' || !Number.isFinite(Date.parse(base))))
        return problem(400,'Ongeldige cloudversie.');
      const updated_at = new Date(Math.max(Date.now(),base ? Date.parse(base)+1 : 0)).toISOString();
      // De primaire sleutel beschermt de eerste INSERT. De PATCH controleert de versie atomair.
      response = await fetch(base ? own+'&updated_at=eq.'+encodeURIComponent(base) : table,{
        ...options,method:base?'PATCH':'POST',
        body:JSON.stringify({user_id:id,data:body.payload,updated_at})
      });
    } else {
      response = await fetch(own+'&select=data,updated_at',options);
    }
    if (response.status===409) return conflict();
    if (!response.ok) return problem(502,'Plannergegevens niet bereikbaar.');
    const rows = await response.json();
    if (write && rows.length!==1) return conflict();
    const row = rows[0];
    return Response.json({configured:true,user_id:id,row:row?{payload:row.data,updated_at:row.updated_at}:null},
      {headers:{'Cache-Control':'private, no-store'}});
  } catch {
    return problem(502,'Cloudverbinding mislukt.');
  }
}
export const GET = req => sync(req,false);
export const POST = req => sync(req,true);
