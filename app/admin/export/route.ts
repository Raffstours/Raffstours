import { current, store } from "../../store";
import { range } from "../../report";
import { csv, privateHeaders } from "../../desk";
export async function GET(request: Request) {
  const u = await current();
  if (!u || !["admin", "finance"].includes(u.role))
    return new Response(null, { status: 403, headers: privateHeaders });
  const { sql, all } = await store();
  const logged = await sql(
    "INSERT INTO audit(actor,action,target) SELECT ?,'Cost export','KES' WHERE (SELECT count(*) FROM audit WHERE actor=? AND action='Cost export' AND created>datetime('now','-10 minutes'))<10",
    u.id,
    u.id,
  ).run();
  if (!logged.meta.changes)
    return new Response(null, { status: 429, headers: privateHeaders });
  const rows = await all<{
    ref: string;
    start: string;
    finish: string;
    total: number;
    costs: number;
    entries: number;
  }>(
    "SELECT * FROM cost_report WHERE start BETWEEN ? AND ? ORDER BY start,ref",
    ...range(Object.fromEntries(new URL(request.url).searchParams)),
  );
  return new Response(
    csv([
      [
        "Reference",
        "Start EAT",
        "End EAT",
        "Contract KES cents",
        "Expenses KES cents",
        "Expense entries",
      ],
      ...rows.map((r) => [
        r.ref,
        r.start,
        r.finish,
        r.total,
        r.costs,
        r.entries,
      ]),
    ]),
    {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="raffs-costs.csv"',
      },
    },
  );
}
