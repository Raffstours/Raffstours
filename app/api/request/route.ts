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
  ages: z
    .string()
    .regex(/^\d{1,3},\d{1,3},\d{1,3}$/)
    .optional(),
  submission: z.uuid().optional(),
  reviewedPrice: z.number().int().positive().optional(),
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
  const { token, submission, ...d } = parsed.data;
  if (!(await checkHuman(token || ""))) return reject(403);
  if (
    (d.children > 0 && !d.ages) ||
    (d.ages &&
      d.ages.split(",").reduce((s, n) => s + Number(n), 0) !== d.children) ||
    (d.preference === "Email" && !d.contact.includes("@")) ||
    (d.preference === "Phone" && d.contact.includes("@")) ||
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
  const submissionId = submission
    ? await hash(submission + JSON.stringify(d) + (u?.id || "guest"))
    : key();
  const prior = () =>
    sql(
      "SELECT reference FROM enquiries WHERE submission=?",
      submissionId,
    ).first<{ reference: string }>();
  const retry = (reference: string) =>
    Response.json(
      { reference, repeated: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  const old = await prior();
  if (old) return retry(old.reference);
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
  if (dep) {
    if (dep.price !== d.reviewedPrice) return reject(412);
    d.date = dep.day;
    d.month = months[Number(dep.day.slice(5, 7)) - 1];
  } else if (d.date) d.month = months[Number(d.date.slice(5, 7)) - 1];
  const jobs = [
    sql(
      "INSERT INTO enquiries(reference,ip_hash,request,uid,consent,status,language,submission) SELECT ?,?,?,?,CURRENT_TIMESTAMP,?,?,? WHERE (SELECT count(*) FROM enquiries WHERE ip_hash=? AND created>datetime('now','-10 minutes'))<10",
      reference,
      ip,
      JSON.stringify(d),
      u?.id || null,
      dep ? "held" : "new",
      await locale(),
      submissionId,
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
    if (!result[0].meta.changes) {
      const duplicate = await prior();
      return duplicate ? retry(duplicate.reference) : reject(429);
    }
  } catch (e) {
    const existing = await prior();
    if (existing) return retry(existing.reference);
    if (String(e).includes("Changed departure")) return reject(412);
    if (String(e).includes("No seats")) return reject(409);
    throw e;
  }
  return Response.json(
    { reference, held: !!dep },
    { headers: { "Cache-Control": "no-store" } },
  );
}
