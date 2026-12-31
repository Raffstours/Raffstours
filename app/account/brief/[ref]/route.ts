import { current, store } from "../../../store";
import { privateHeaders, briefing, type Assignment } from "../../../desk";
import { getText } from "../../../locale";
import { statusLabels } from "../../../enquiry";
import type { Terms } from "../../../quotation";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ ref: string }> },
) {
  const user = await current(),
    { ref } = await params,
    { sql } = await store();
  const item =
    user &&
    (await sql(
      "SELECT e.status,json_extract(e.request,'$.trip') trip,t.document FROM enquiries e LEFT JOIN quote_terms t ON t.quote_id=e.confirmed_quote WHERE e.reference=? AND e.uid=? AND e.status IN ('confirmed','completed')",
      ref,
      user.id,
    ).first<{ status: string; trip: string; document: string }>());
  if (!item)
    return new Response(null, { status: 404, headers: privateHeaders });
  const tr = await getText(),
    doc: Terms | null = item.document ? JSON.parse(item.document) : null,
    d = await sql(
      "SELECT * FROM dispatch WHERE ref=?",
      ref,
    ).first<Assignment>();
  const text = [
    "Raffs Tours and Safaris · +254 112 634 313",
    ref,
    tr(statusLabels[item.status]),
    item.trip,
    new Date().toISOString(),
    ...(doc
      ? [
          doc.start + " — " + doc.finish,
          doc.scope.route,
          doc.scope.stay,
          doc.scope.ride,
        ]
      : []),
    ...(d
      ? Object.entries(briefing).map(
          ([k, v]) => tr(v) + " · " + d[k as keyof Assignment],
        )
      : [tr("Your team has not assigned travel logistics yet.")]),
  ].join("\n\n");
  return new Response(text, {
    headers: {
      ...privateHeaders,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="raffs-trip.txt"',
    },
  });
}
