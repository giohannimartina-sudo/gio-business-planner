// Controleer de eigen verbinding zonder een testregistratie te schrijven.
import {GET as readPlanner} from '../gio-sync/route.js';
export async function GET(req) {
  const response = await readPlanner(req);
  return Response.json({ok:response.ok},{status:response.status});
}
