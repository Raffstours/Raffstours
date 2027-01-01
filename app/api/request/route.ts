import { allowedDuringPreview } from "../../preview-access";
import { translate } from "../../translate";
import {
  options,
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
import {
  accommodation,
  bases,
  currencies,
  cleanContact,
  currentStatus,
} from "../../enquiry";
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
  submission: z.uuid(),
  source: z.literal("Safari enquiry").default("Safari enquiry"),
  accommodation: z.enum(accommodation).optional(),
  endDate: z.union([z.iso.date(), z.literal("")]).optional(),
  year: z
    .string()
    .regex(/^(?:20\d{2})?$/)
    .optional(),
  budget: z
    .string()
    .regex(/^(?:[1-9]\d{0,8}(?:\.\d{1,2})?)?$/)
    .optional(),
  basis: z.enum(bases).optional(),
  currency: z.enum(currencies).optional(),
  waitlist: z.union([z.iso.date(), z.literal("")]).optional(),
  assisted: z.enum(["Phone", "WhatsApp", "Office"]).optional(),
  dropoff: z.string().trim().max(120).optional(),
  duration: z
    .string()
    .regex(/^(?:[1-9]\d{0,2})?$/)
    .optional(),
  interests: z.string().trim().max(300).optional(),
  pickup: z.string().trim().max(120).optional(),
  style: z.enum(["Flexible", "Private", "Shared"]).optional(),
  callback: z.string().trim().max(100).optional(),
  reviewedPrice: z.number().int().positive().optional(),
  name: z.string().trim().min(2).max(100),
  contact: z
    .string()
    .max(150)
    .transform(cleanContact)
    .pipe(z.union([z.email(), z.string().regex(/^\+?\d{9,15}$/)])),
  notes: z.string().max(1500).optional(),
  date: z.union([z.iso.date(), z.literal("")]).optional(),
  preference: z.enum(["Phone", "Email", "Either"]),
  addons: z.string().max(300).optional(),
  departure: z.string().max(80).optional(),
  consent: z.literal(true),
  token: z.string().max(2048).optional(),
});
const contactForm = body
  .pick({
    name: true,
    contact: true,
    preference: true,
    callback: true,
    submission: true,
    consent: true,
    token: true,
  })
  .extend({
    source: z.literal("General enquiry"),
    notes: z.string().trim().min(3).max(1000),
  })
  .strict();

export async function POST(r: Request) {
  const reject = (status = 400) => new Response(null, { status });
  const { env, sql, origin, preview, local, intakeReady, conf } = await store();
  if (
    !intakeReady ||
    r.headers.get("origin") !== origin ||
    r.headers.get("content-type") !== "application/json"
  )
    return reject(403);
  if (Number(r.headers.get("content-length")) > 10000) return reject(413);
  const u = await current();
  if (!allowedDuringPreview(conf, u?.email)) return reject(403);
  const raw = await r.json().catch(() => null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return reject();
  const { attribution: tags, ...payload } = raw as Record<string, unknown>;
  const attribution = z
    .object({
      region: z.string().optional(),
      utm_source: z.string().optional(),
      utm_campaign: z.string().optional(),
    })
    .safeParse(tags).data;
  const parsed = z.union([body, contactForm]).safeParse(payload);
  if (!parsed.success) return reject();
  const { token, submission, ...fields } = parsed.data;
  const general = fields.source === "General enquiry";
  const d = general ? { ...fields, trip: "Custom trip or enquiry" } : fields;
  const trip = fields.source === "Safari enquiry" ? fields : null;
  if (!(await checkHuman(token || ""))) return reject(403);
  const reference = "RF-" + key().slice(0, 13).toUpperCase(),
    ip = await hash((r.headers.get("cf-connecting-ip") || "local") + today());
  if (trip?.assisted && (!u || !["admin", "agent"].includes(u.role)))
    return reject(403);
  const submissionId = await hash(
    submission + JSON.stringify(d) + (u?.id || "guest"),
  );
  const retryKey = await hash("request:" + submission);
  type Saved = {
    reference: string;
    created: string;
    status: string;
    hold: string | null;
    expires: number | null;
    submission: string;
  };
  const prior = () =>
    sql(
      "SELECT e.reference,e.created,e.status,e.submission,h.state AS hold,h.expires FROM enquiries e LEFT JOIN holds h ON h.ref=e.reference WHERE e.retry_key=? OR e.submission=? LIMIT 1",
      retryKey,
      submissionId,
    ).first<Saved>();
  const reply = (row: Saved, repeated = true) =>
    row.submission !== submissionId
      ? reject(409)
      : Response.json(
          {
            reference: row.reference,
            created: row.created,
            repeated,
            ...currentStatus(row.status, row.hold, row.expires, now()),
          },
          { headers: { "Cache-Control": "private, no-store" } },
        );
  const old = await prior();
  if (old) return reply(old);
  if (
    (trip?.waitlist && (trip.departure || trip.date !== trip.waitlist)) ||
    (trip?.budget && (!trip.currency || !trip.basis)) ||
    (trip?.endDate && trip.endDate < (trip.date || today())) ||
    (trip?.year &&
      !trip.date &&
      (trip.year < today().slice(0, 4) ||
        (trip.month !== "Flexible" &&
          trip.year +
            "-" +
            String(months.indexOf(trip.month) + 1).padStart(2, "0") <
            today().slice(0, 7)))) ||
    (trip && trip.children > 0 && !trip.ages) ||
    (trip?.ages &&
      trip.ages.split(",").reduce((s, n) => s + Number(n), 0) !==
        trip.children) ||
    (d.preference === "Email" && !d.contact.includes("@")) ||
    (d.preference === "Phone" && d.contact.includes("@")) ||
    (trip?.date && trip.date < today()) ||
    ![
      "Custom trip or enquiry",
      ...(preview ? trips : []).map((t) => t.name),
      ...(await published("package")).map((t) => t.title),
    ].includes(d.trip)
  )
    return reject();
  const count = trip ? trip.adults + trip.children : 0,
    expires = now() + 900;
  if (
    trip?.departure &&
    !local &&
    !(await published("package")).some((p) => p.title === trip.trip)
  )
    return reject(409);
  const dep = trip?.departure
    ? await sql(
        "SELECT * FROM departures WHERE id=? AND trip=? AND day>=? AND active=1",
        trip.departure,
        d.trip,
        today(),
      ).first<{ day: string; price: number; id: string }>()
    : null;
  if (trip?.departure && !dep) return reject(409);
  if (dep && trip) {
    if (dep.price !== trip.reviewedPrice) return reject(412);
    if (trip.endDate && trip.endDate < dep.day) return reject();
    trip.date = dep.day;
    trip.month = months[Number(dep.day.slice(5, 7)) - 1];
  } else if (trip?.date) trip.month = months[Number(trip.date.slice(5, 7)) - 1];
  if (trip?.date) trip.year = trip.date.slice(0, 4);
  const jobs = [
    sql(
      "INSERT INTO enquiries(reference,ip_hash,request,uid,consent,status,language,submission,retry_key) SELECT ?,?,?,?,CURRENT_TIMESTAMP,?,?,?,? WHERE (SELECT count(*) FROM enquiries WHERE ip_hash=? AND created>datetime('now','-10 minutes'))<10",
      reference,
      ip,
      JSON.stringify(d),
      trip?.assisted ? null : u?.id || null,
      dep ? "held" : "new",
      await locale(),
      submissionId,
      retryKey,
      ip,
    ),
  ];
  const tag = (s: unknown) =>
    typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,59}$/.test(s)
      ? s
      : "";
  jobs.push(
    sql(
      "INSERT INTO channel_tags(ref,source,campaign,region) SELECT reference,?,?,? FROM enquiries WHERE reference=?",
      trip?.assisted || tag(attribution?.utm_source) || "Direct",
      tag(attribution?.utm_campaign),
      tag(attribution?.region),
      reference,
    ),
  );
  if (trip?.waitlist) {
    const scheduled = await sql(
      "SELECT id FROM departures WHERE trip=? AND day=? AND active=1 AND (start_time IS NULL OR day||' '||start_time>strftime('%Y-%m-%d %H:%M','now','+3 hours'))",
      trip.trip,
      trip.waitlist,
    ).first<{ id: string }>();
    if (!scheduled) return reject(409);
    jobs.push(
      sql(
        "INSERT INTO waiting_list(ref,departure) SELECT reference,? FROM enquiries WHERE reference=?",
        scheduled.id,
        reference,
      ),
    );
  }
  if (trip?.assisted && u)
    jobs.push(
      sql(
        "UPDATE enquiries SET consultant=? WHERE reference=?",
        u.id,
        reference,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) SELECT ?,?,reference FROM enquiries WHERE reference=?",
        u.id,
        "assisted " + trip.assisted,
        reference,
      ),
    );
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
  if (u && !trip?.assisted && (await options()).email === "on") {
    const tr = translate(await locale());
    jobs.push(
      sql(
        "INSERT INTO jobs(id,recipient,body) SELECT ?,?,? FROM enquiries WHERE reference=? AND uid=?",
        key(),
        u.email,
        tr("Request received") +
          " · " +
          reference +
          " · " +
          tr("This is not a confirmed booking."),
        reference,
        u.id,
      ),
    );
  }
  try {
    const result = await env.DB.batch(jobs);
    if (!result[0].meta.changes) {
      const duplicate = await prior();
      return duplicate ? reply(duplicate) : reject(429);
    }
  } catch (e) {
    const existing = await prior();
    if (existing) return reply(existing);
    if (String(e).includes("Changed departure")) return reject(412);
    if (String(e).includes("No seats")) return reject(409);
    throw e;
  }
  const saved = await prior();
  return saved ? reply(saved, false) : reject(503);
}
