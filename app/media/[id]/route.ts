import { current, store } from "../../store";
export async function GET(
  r: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params,
    { env, sql } = await store();
  const live = await sql(
    "SELECT id FROM content WHERE json_extract(live,'$.media')=? OR EXISTS (SELECT 1 FROM json_each(live,'$.album') WHERE value=?) LIMIT 1",
    id,
    id,
  ).first();
  if (!live && !["admin", "editor"].includes((await current())?.role || ""))
    return new Response(null, { status: 404 });
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const obj = await env.MEDIA?.get(
    id + (new URL(r.url).searchParams.get("w") === "640" ? "/640" : ""),
  );
  if (!obj) return new Response(null, { status: 404 });
  return new Response(obj.body, {
    headers: {
      "Content-Type":
        obj.httpMetadata?.contentType || "application/octet-stream",
      "Cache-Control": live ? "public,max-age=300" : "private,no-store",
    },
  });
}
