import { Pool } from "pg";

let pool: Pool | undefined;
let ready: Promise<unknown> | undefined;

export async function photoDatabase() {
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

