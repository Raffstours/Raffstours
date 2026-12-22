import {
  current,
  store,
  published,
  now,
  key,
  today,
  hash,
  checkHuman,
} from "../../store";
import { trips, months, parties } from "../../data";
import { locale } from "../../locale";
import { z } from "zod";
const body = z.object({
  trip: z.string().min(1).max(180),
  month: z.enum(["Flexible", ...months]),
  party: z.enum(["Flexible", ...parties]),
  adults: z.coerce.number().int().min(1).max(500),
  children: z.coerce.number().int().min(0).max(500),
  ages: z.string().max(120).optional(),
  name: z.string().trim().min(2).max(100),
  contact: z.union([
    z.email(),
    z
      .string()
      .regex(/^\+?[\d ]{9,20}$/)
      .refine((v) => v.replace(/\D/g, "").length >= 9),
  ]),
  notes: z.string().max(1500).optional(),
  date: z.union([z.iso.date(), z.literal("")]).optional(),
  preference: z.enum(["Phone", "Email", "Either"]),
  addons: z.string().max(300).optional(),
  departure: z.string().max(80).optional(),
  consent: z.literal(true),
  token: z.string().max(2048).optional(),
});
export async function POST(r: Request) {
  const reject = (status = 400) => new Response(null, { status });
  const { env, sql, origin, preview } = await store();
  if (
    r.headers.get("origin") !== origin ||
    r.headers.get("content-type") !== "application/json"
  )
    return reject(403);
  if (Number(r.headers.get("content-length")) > 10000) return reject(413);
  const parsed = body.safeParse(await r.json().catch(() => null));
  if (!parsed.success) return reject();
  const { token, ...d } = parsed.data;
  if (!(await checkHuman(token || ""))) return reject(403);
  if (
    (d.children && !d.ages?.trim()) ||
    (d.date && d.date < today()) ||
    ![
      "Custom trip or enquiry",
      ...(preview ? trips : []).map((t) => t.name),
      ...(await published("package")).map((t) => t.title),
    ].includes(d.trip)
  )
    return reject();
  const u = await current(),
    reference = "RF-" + key().slice(0, 13).toUpperCase(),
    ip = await hash((r.headers.get("cf-connecting-ip") || "local") + today());
  const count = d.adults + d.children,
    expires = now() + 900;
  const dep = d.departure
    ? await sql(
        "SELECT * FROM departures WHERE id=? AND trip=? AND day>=? AND active=1",
        d.departure,
        d.trip,
        today(),
      ).first<{ day: string; price: number; id: string }>()
    : null;
  if (d.departure && !dep) return reject(409);
  if (dep) d.date = dep.day;
  const jobs = [
    sql(
      "INSERT INTO enquiries(reference,ip_hash,request,uid,consent,status,language) SELECT ?,?,?,?,CURRENT_TIMESTAMP,?,? WHERE (SELECT count(*) FROM enquiries WHERE ip_hash=? AND created>datetime('now','-10 minutes'))<10",
      reference,
      ip,
      JSON.stringify(d),
      u?.id || null,
      dep ? "held" : "new",
      await locale(),
      ip,
    ),
  ];
  if (dep) {
    jobs.push(
      sql(
        "INSERT INTO holds(ref,departure,seats,expires) SELECT reference,?,?,? FROM enquiries WHERE reference=?",
        dep.id,
        count,
        expires,
        reference,
      ),
      sql(
        "INSERT INTO quotes(id,ref,items,total,expires) SELECT ?,reference,?,?,? FROM enquiries WHERE reference=?",
        key(),
        JSON.stringify([
          {
            label: count + " travellers × KES " + dep.price / 100,
            amount: dep.price * count,
          },
        ]),
        dep.price * count,
        expires,
        reference,
      ),
    );
  }
  try {
    const result = await env.DB.batch(jobs);
    if (!result[0].meta.changes) return reject(429);
  } catch (e) {
    if (String(e).includes("No seats")) return reject(409);
    throw e;
  }
  return Response.json(
    { reference, held: !!dep },
    { headers: { "Cache-Control": "no-store" } },
  );
}
