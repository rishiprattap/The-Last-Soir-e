import { isOrganizer } from "../../../../organizer";
import { photoDatabase } from "../../../../../lib/photo-database";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, {params}: {params: Promise<{id: string}>}) {
  const headers = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"};
  if (!(await isOrganizer())) return new Response(null, {status: 403, headers});
  const {id} = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return new Response(null, {status: 404, headers});
  try {
    const db = await photoDatabase();
    const {rows} = await db.query("SELECT jpeg FROM public.camera_photos WHERE id = $1", [id]);
    if (!rows.length) return new Response(null, {status: 404, headers});
    return new Response(new Uint8Array(rows[0].jpeg), {headers: {...headers, "Content-Type": "image/jpeg"}});
  } catch { return new Response(null, {status: 503, headers}); }
}
