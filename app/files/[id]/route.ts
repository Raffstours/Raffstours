import { current, store } from "../../store";
export async function GET(
  r: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params,
    { sql, env } = await store(),
    u = await current();
  const fail = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private,no-store" },
    });
  if (!u) return fail();
  const item = await sql(
    "SELECT object_key FROM invoices JOIN enquiries ON ref=reference WHERE invoices.id=? AND uid=?",
    id,
    u.id,
  ).first<{ object_key: string }>();
  if (!item) return fail();
  const file = await env.PRIVATE_DOCS?.get(item.object_key);
  if (!file) return fail();
  return new Response(file.body, {
    headers: {
      "Cache-Control": "private,no-store",
      "Content-Type": "text/plain",
      "Content-Disposition": 'attachment; filename="raffs-invoice.txt"',
    },
  });
}
