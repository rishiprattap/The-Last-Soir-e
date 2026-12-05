import { redirect } from "next/navigation";
import Link from "next/link";
import { isOrganizer } from "../../organizer";
import { photoDatabase } from "../../../lib/photo-database";
import "./photos.css";

export const dynamic = "force-dynamic";
const pageSize = 24;
const formatDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function PhotosPage({searchParams}: {searchParams: Promise<{page?: string}>}) {
  if (!(await isOrganizer())) redirect("/admin/login");
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) redirect("/admin/photos");
  let rows: {id: string; captured_at: Date}[] = [];
  let failed = false;
  try {
    const db = await photoDatabase();
    rows = (await db.query("SELECT id, captured_at FROM public.camera_photos ORDER BY captured_at DESC, id DESC LIMIT $1 OFFSET $2", [pageSize + 1, (page - 1) * pageSize])).rows;
  } catch { failed = true; }
  return <main className="party-gallery">
    <Link href="/admin">← Organizer dashboard</Link>
    <h1>Party photos</h1>
    {failed ? <p role="alert">Photos could not be loaded. <a href="/admin/photos">Try again</a></p> :
      <>{rows.length === 0 && <p>{page === 1 ? "Guest camera uploads will appear here." : "No more photos on this page."}</p>}
      <div className="party-photo-grid">{rows.slice(0,pageSize).map(({id,captured_at}) => {
        const label = formatDate.format(captured_at) + " IST";
        const url = "/api/admin/photos/" + id;
        return <figure key={id}><a href={url} target="_blank" rel="noreferrer">
          <img src={url} loading="lazy" width="900" height="1080" alt={"Open party photo from " + label}/>
        </a><figcaption>{label}</figcaption></figure>;
      })}</div>
      <nav aria-label="Photo pages">{page > 1 && <Link href={"/admin/photos?page=" + (page-1)}>← Previous</Link>}
      {rows.length > pageSize && <Link href={"/admin/photos?page=" + (page+1)}>Next photos →</Link>}</nav></>}
  </main>;
}
