import { Pool } from "pg";

let pool: Pool | undefined;
let ready: Promise<unknown> | undefined;

async function photoDatabase() {
  if (!pool) {
    const url = new URL(process.env.DATABASE_URL!);
    url.pathname = "/soiree_photos";
    pool = new Pool({ connectionString: url.toString(), max: 2, connectionTimeoutMillis: 10000 });
  }
  ready ??= pool.query(`CREATE TABLE IF NOT EXISTS public.camera_photos (
    id uuid PRIMARY KEY,
    captured_at timestamptz NOT NULL DEFAULT now(),
    jpeg bytea NOT NULL
  )`).catch(error => { ready = undefined; throw error; });
  await ready;
  return pool;
}

export async function POST(request: Request) {
  const id = request.headers.get("x-photo-id") ?? "";
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return new Response(null, { status: 400 });
  if (request.headers.get("content-type") !== "image/jpeg") return new Response(null, { status: 415 });
  const limit = 2 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit) return new Response(null, { status: 413 });
  const jpeg = Buffer.from(await request.arrayBuffer());
  if (jpeg.length > limit) return new Response(null, { status: 413 });
  if (jpeg.length < 4 || jpeg.readUInt16BE(0) !== 0xffd8 || jpeg.readUInt16BE(jpeg.length - 2) !== 0xffd9)
    return new Response(null, { status: 400 });
  try {
    const db = await photoDatabase();
    await db.query("INSERT INTO public.camera_photos (id, jpeg) VALUES ($1,$2) ON CONFLICT (id) DO NOTHING", [id, jpeg]);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
