"use server";
import { fields, prepareQuote } from "./quotation";
import { attributes } from "./discovery";
export async function saveChoices(input: string[], remove: boolean) {
  const u = await requireUser(),
    { env, sql, preview } = await store();
  if (!Array.isArray(input) || typeof remove !== "boolean") return [];
  const available = new Set([
    ...(preview ? trips.map((t) => t.name) : []),
    ...(await published("package")).map((p) => p.title),
  ]);
  const valid = [...new Set(input.slice(0, 50))].filter((n) =>
    available.has(n),
  );
  if (valid.length)
    await env.DB.batch(
      valid.map((n) =>
        sql(
          remove
            ? "DELETE FROM favourites WHERE uid=? AND trip=?"
            : "INSERT OR IGNORE INTO favourites(uid,trip) VALUES(?,?)",
          u.id,
          n,
        ),
      ),
    );
  return valid;
}
import { issue, readProfile, lines } from "./product";
import { leadActions } from "./lead";
import { translate } from "./translate";
import { redirect } from "next/navigation";
import { imageSize } from "image-size";
import { z } from "zod";
import {
  store,
  requireUser,
  RecordRow,
  now,
  key,
  today,
  published,
  options,
  money,
  enabled,
} from "./store";
import { flush, dispatchReply } from "./notifications";
import { trips, months, parties } from "./data";
const get = (f: FormData, k: string) => String(f.get(k) || "").trim();
const note = (url: string, msg: string): never =>
  redirect(
    url + (url.includes("?") ? "&" : "?") + "notice=" + encodeURIComponent(msg),
  );
const bad = () => note("/account", "Please check the details and try again.");
const staff = ["agent", "admin"];
export async function personal(f: FormData) {
  const u = await requireUser(),
    { sql } = await store(),
    action = get(f, "action"),
    value = get(f, "value");
  if (action === "share" || action === "revoke") {
    const email = get(f, "reader").toLowerCase();
    if (!z.email().safeParse(email).success || email === u.email) return bad();
    const { env } = await store();
    const changed = await env.DB.batch([
      sql(
        action === "share"
          ? "INSERT OR IGNORE INTO quote_readers SELECT q.id,? FROM quotes q JOIN enquiries e ON e.reference=q.ref JOIN quote_terms t ON t.quote_id=q.id WHERE q.id=? AND e.uid=? AND q.expires>unixepoch() AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=q.ref) AND (SELECT count(*) FROM quote_readers WHERE quote_id=q.id)<12"
          : "DELETE FROM quote_readers WHERE email=? AND quote_id=? AND EXISTS(SELECT 1 FROM quotes q JOIN enquiries e ON e.reference=q.ref WHERE q.id=quote_readers.quote_id AND e.uid=?)",
        email,
        value,
        u.id,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) SELECT ?,?,? WHERE changes()=1",
        u.id,
        action,
        value,
      ),
    ]);
    return note(
      "/account",
      changed[0].meta.changes
        ? "Quote access updated"
        : "Please check the details and try again.",
    );
  }
  if (action === "decline") {
    const reason = get(f, "reason");
    if (reason.length < 3 || reason.length > 500) return bad();
    try {
      await sql(
        "INSERT INTO quote_closures(quote_id,actor,outcome,reason) VALUES(?,?,'declined',?)",
        value,
        u.id,
        reason,
      ).run();
    } catch (error) {
      if (!/Quote no longer available|UNIQUE constraint/.test(String(error)))
        throw error;
      return note("/account", "Quote no longer available");
    }
    return note("/account", "Quote declined");
  }
  if (action === "approve") {
    if (get(f, "approval") !== "yes") return bad();
    try {
      const { env } = await store();
      const tr = translate(
        (
          await sql(
            "SELECT language FROM enquiries WHERE uid=? AND reference=(SELECT ref FROM quotes WHERE id=?)",
            u.id,
            value,
          ).first<{ language: string }>()
        )?.language || "en",
      );
      await env.DB.batch([
        sql(
          "INSERT INTO quote_approvals(quote_id,customer) VALUES((SELECT quote_id FROM quote_terms WHERE quote_id=?),?)",
          value,
          u.id,
        ),
        ...((await options()).email === "on"
          ? [
              sql(
                "INSERT INTO jobs(id,recipient,body) SELECT ?,?,?||ref FROM quotes WHERE id=?",
                key(),
                u.email,
                tr("Quote approved. Awaiting availability checks.") + " · ",
                value,
              ),
            ]
          : []),
      ]);
    } catch (error) {
      if (!/Quote no longer available|UNIQUE constraint/.test(String(error)))
        throw error;
      return note("/account", "Quote no longer available");
    }
    return note("/account", "Quote approved. Awaiting availability checks.");
  } else if (action === "save" && value && value.length < 140) {
    await sql(
      "INSERT OR IGNORE INTO favourites VALUES(?,?)",
      u.id,
      value,
    ).run();
  } else if (action === "remove") {
    await sql(
      "DELETE FROM favourites WHERE uid=? AND trip=?",
      u.id,
      value,
    ).run();
  } else if (action === "plan") {
    if (!(await enabled("planner"))) return bad();
    const days = z
      .array(z.string().trim().min(1).max(180))
      .max(30)
      .parse(f.getAll("day"));
    await sql(
      "INSERT OR REPLACE INTO plans VALUES(?,?)",
      u.id,
      JSON.stringify(days),
    ).run();
  } else if (action === "refer") {
    const r = await sql(
      "INSERT OR IGNORE INTO referrals SELECT ?,id,CURRENT_TIMESTAMP FROM users WHERE code=? AND id<>?",
      u.id,
      value.toUpperCase(),
      u.id,
    ).run();
    note(
      "/referrals",
      r.meta.changes ? "Referral recorded" : "Invalid or already used code",
    );
  } else if (action === "claim") {
    const r = await sql(
      "UPDATE enquiries SET uid=? WHERE reference=? AND uid IS NULL AND lower(json_extract(request,'$.contact'))=?",
      u.id,
      value.toUpperCase(),
      u.email,
    ).run();
    if (!r.meta.changes)
      note(
        "/account",
        "No unlinked request matched that reference and verified email.",
      );
  } else bad();
  note("/account", "Changes saved");
}
export async function message(f: FormData) {
  if (!(await enabled("inbox"))) return bad();
  const team = get(f, "team") === "yes";
  const u = await requireUser(team ? staff : undefined),
    { sql, env } = await store(),
    ref = get(f, "ref"),
    topic = get(f, "topic"),
    body =
      (!team &&
      [
        "Reschedule",
        "Cancellation",
        "Accessibility",
        "Dietary needs",
        "Traveller details",
        "Quote revision",
      ].includes(topic)
        ? topic + " · "
        : "") + get(f, "body");
  if (!body || body.length > 1600) bad();
  const r = await sql(
    "SELECT * FROM enquiries WHERE reference=? AND (uid=? OR ?=1)",
    ref,
    u.id,
    Number(team),
  ).first<RecordRow>();
  if (!r) return bad();
  const permitted = await sql(
    "INSERT INTO action_limits(uid,area) SELECT ?,'message' WHERE (SELECT count(*) FROM action_limits WHERE uid=? AND area='message' AND created>unixepoch()-600)<30",
    u.id,
    u.id,
  ).run();
  if (!permitted.meta.changes)
    return note(
      team ? "/admin?tab=requests" : "/account",
      "Please try again later",
    );
  const [saved] = await env.DB.batch<{ id: number }>([
    sql(
      "INSERT INTO messages(ref,author,body,sender) VALUES(?,?,?,?) RETURNING id",
      ref,
      u.id,
      body,
      team ? "staff" : "traveller",
    ),
    ...(!team &&
    (["change", "complaint"].includes(get(f, "category")) ||
      body !== get(f, "body"))
      ? [
          sql(
            "INSERT INTO service_cases(ref,author,category,message_id) VALUES(?,?,?,last_insert_rowid())",
            ref,
            u.id,
            get(f, "category") === "complaint" ? "complaint" : "change",
          ),
        ]
      : []),
    sql(
      "UPDATE enquiries SET updated=CURRENT_TIMESTAMP WHERE reference=?",
      ref,
    ),
    sql(
      "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
      u.id,
      "message",
      ref,
    ),
  ]);
  await dispatchReply(saved.results[0]?.id);
  note(
    team ? "/admin?tab=requests&q=" + encodeURIComponent(ref) : "/account",
    "Message saved",
  );
}
export async function manage(f: FormData) {
  const u = await requireUser(staff),
    { sql, env } = await store(),
    ref = get(f, "ref"),
    action = get(f, "action");
  const r = await sql(
    "SELECT * FROM enquiries WHERE reference=?",
    ref,
  ).first<RecordRow>();
  const url = "/admin?tab=requests&q=" + encodeURIComponent(ref);
  if (!r) return bad();
  const batch = [
    sql(
      "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
      u.id,
      action,
      ref,
    ),
  ];
  const tr = translate(r.language);
  let invoiceObject = "";
  if (action === "closeCase") {
    const id = get(f, "case");
    const updated = await env.DB.batch([
      sql(
        "UPDATE service_cases SET resolution=(SELECT body FROM messages WHERE ref=service_cases.ref AND sender='staff' AND author=? ORDER BY id DESC LIMIT 1),closed=CURRENT_TIMESTAMP,closed_by=? WHERE ref=? AND id=? AND closed IS NULL AND EXISTS(SELECT 1 FROM messages WHERE ref=? AND id>service_cases.message_id AND sender='staff' AND author=?)",
        u.id,
        u.id,
        ref,
        id,
        ref,
        u.id,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) SELECT ?,'close case',? WHERE changes()=1",
        u.id,
        id,
      ),
    ]);
    return note(
      url,
      updated[0].meta.changes
        ? "Request updated"
        : "Reply before closing this case.",
    );
  }
  if (action === "followup") {
    const date = get(f, "date"),
      memo = get(f, "memo");
    if ((date && !z.iso.date().safeParse(date).success) || memo.length > 1200)
      return bad();
    await env.DB.batch([
      ...batch,
      sql(
        "UPDATE enquiries SET follow_up=?,staff_note=?,updated=CURRENT_TIMESTAMP WHERE reference=?",
        date || null,
        memo,
        ref,
      ),
    ]);
    return note(url, "Follow-up saved");
  }
  const general = JSON.parse(r.request).source === "General enquiry";
  if (action === "take") {
    const result = await env.DB.batch([
      sql(
        "UPDATE enquiries SET consultant=?,updated=CURRENT_TIMESTAMP WHERE reference=? AND consultant IS NULL AND status NOT IN ('completed','cancelled','resolved')",
        u.id,
        ref,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) SELECT ?,'take',? WHERE changes()=1",
        u.id,
        ref,
      ),
    ]);
    return note(
      url,
      result[0].meta.changes ? "Assigned to you" : "Check assignment",
    );
  }
  const draft = Object.fromEntries(fields.map((k) => [k, get(f, k)]));
  if (["draft", "quote", "checking", "withdraw"].includes(action)) {
    if (
      general ||
      r.consultant !== u.id ||
      !["new", "reviewing", "held", "quoted"].includes(r.status)
    )
      return note(url, "Check assignment");
    if (action === "draft" || action === "quote") {
      if (Object.values(draft).some((v) => v.length > 10000)) return bad();
      const save = sql(
        "INSERT INTO quote_drafts(ref,author,body) VALUES(?,?,?) ON CONFLICT(ref) DO UPDATE SET body=excluded.body,author=excluded.author,updated=CURRENT_TIMESTAMP",
        ref,
        u.id,
        JSON.stringify(draft),
      );
      if (action === "draft") {
        await env.DB.batch([...batch, save]);
        return note(url, "Private draft saved");
      }
      if (!prepareQuote(draft, JSON.parse(r.request), today())) {
        await save.run();
        return note(url, "Draft saved. Check costs, terms and due dates.");
      }
    }
  }
  if (
    action === "quote" ||
    action === "invoice" ||
    action === "checking" ||
    action === "withdraw"
  ) {
    if (
      general ||
      ["completed", "cancelled", "resolved"].includes(r.status) ||
      (r.status === "confirmed" && action === "quote")
    )
      return bad();
  } else if (!leadActions(r.status, general).includes(action)) return bad();
  const supplier = get(f, "supplier_reference"),
    end = get(f, "travel_end");
  if (
    (action === "confirmed" || action === "completed") &&
    (r.consultant !== u.id || get(f, "verified") !== "yes")
  )
    return note(url, "Check assignment");
  if (
    action === "confirmed" &&
    (supplier.length < 3 ||
      supplier.length > 120 ||
      !z.iso.date().safeParse(end).success ||
      end < today())
  )
    return note(url, "Check status and quote expiry");
  let state = action;
  if (action === "quote") {
    if (
      await sql(
        "SELECT 1 FROM holds WHERE ref=? AND (state!='held' OR expires<=unixepoch())",
        ref,
      ).first()
    )
      return note(
        url,
        "Hold expired or unavailable. Review capacity before rebooking.",
      );
    const prepared = prepareQuote(draft, JSON.parse(r.request), today())!;
    const { items, total, doc, days, cutoff } = prepared,
      id = key();
    const hold = await sql(
      "SELECT h.expires,d.day FROM holds h JOIN departures d ON h.departure=d.id WHERE h.ref=?",
      ref,
    ).first<{ expires: number; day: string }>();
    if (hold && hold.day !== doc.start)
      return note(url, "Check status and quote expiry");
    batch.push(
      sql(
        "INSERT INTO quotes(id,ref,items,total,expires) VALUES(?,?,?,?,?)",
        id,
        ref,
        JSON.stringify(items),
        total,
        Math.min(now() + days * 86400, cutoff, hold?.expires ?? Infinity),
      ),
      sql(
        "INSERT INTO quote_terms(quote_id,author,previous,document) VALUES(?,?,?,?)",
        id,
        u.id,
        get(f, "previous") || null,
        JSON.stringify(doc),
      ),
      sql("DELETE FROM quote_drafts WHERE ref=?", ref),
    );
    state = "quoted";
  } else if (action === "checking" || action === "withdraw") {
    const id = get(f, "quote_id"),
      reason = get(f, "reason");
    if (action === "withdraw" && (reason.length < 3 || reason.length > 500))
      return bad();
    if (
      !(await sql(
        "SELECT id FROM quotes WHERE id=? AND ref=?",
        id,
        ref,
      ).first())
    )
      return bad();
    batch.push(
      action === "checking"
        ? sql(
            "INSERT INTO supplier_checks(quote_id,actor) VALUES(?,?)",
            id,
            u.id,
          )
        : sql(
            "INSERT INTO quote_closures(quote_id,actor,outcome,reason) VALUES(?,?,'withdrawn',?)",
            id,
            u.id,
            reason,
          ),
    );
    state = r.status;
  } else if (action === "invoice") {
    if (!env.PRIVATE_DOCS)
      return note(url, "Private invoice storage is not configured.");
    const quote = await sql(
      "SELECT q.* FROM quotes q JOIN enquiries e ON e.reference=q.ref WHERE q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=?) AND (q.expires>unixepoch() OR e.confirmed_quote=q.id) AND NOT EXISTS(SELECT 1 FROM quote_closures WHERE quote_id=q.id)",
      ref,
    ).first<{ id: string; total: number; items: string }>();
    if (!quote || !r.uid)
      return note(
        url,
        "Link a verified traveller and prepare a current quote first.",
      );
    const id = key(),
      object = "invoices/" + id + ".txt";
    invoiceObject = object;
    await env.PRIVATE_DOCS.put(
      object,
      [
        "Raffs Tours and Safaris",
        tr("Pro forma invoice") + " " + id,
        tr("Reference") + " " + ref,
        today(),
        ...JSON.parse(quote.items).map(
          (i: { label: string; amount: number }) =>
            i.label.replace("travellers × KES", tr("travellers × KES")) +
            "   " +
            money(i.amount),
        ),
        tr("Total") + " " + money(quote.total),
        tr("No payment collected."),
      ].join("\n"),
    );
    batch.push(
      sql(
        "INSERT INTO invoices(id,ref,quote,object_key) VALUES(?,?,?,?)",
        id,
        ref,
        quote.id,
        object,
      ),
    );
    state = r.status;
  } else if (action === "confirmed") {
    const hold = await sql("SELECT * FROM holds WHERE ref=?", ref).first();
    if (hold) {
      const result = await sql(
        "UPDATE enquiries SET updated=CURRENT_TIMESTAMP WHERE reference=? AND EXISTS(SELECT 1 FROM holds WHERE ref=enquiries.reference AND state='held' AND expires>unixepoch())",
        ref,
      ).run();
      if (!result.meta.changes)
        return note(
          url,
          "Hold expired or unavailable. Review capacity before rebooking.",
        );
    }
  } else if (action === "cancelled") {
    const reason = get(f, "lostReason");
    if (r.consultant !== u.id || reason.length < 3 || reason.length > 500)
      return note(url, "Check assignment");
    batch.push(
      sql(
        "INSERT INTO lead_outcomes(ref,actor,reason) VALUES(?,?,?)",
        ref,
        u.id,
        reason,
      ),
      sql("UPDATE holds SET state='released' WHERE ref=?", ref),
    );
  }

  if (!["invoice", "checking", "withdraw"].includes(action))
    batch.push(
      action === "confirmed"
        ? sql(
            "UPDATE enquiries SET status='confirmed',supplier_reference=?,travel_end=?,confirmed_quote=?,updated=CURRENT_TIMESTAMP WHERE reference=?",
            supplier,
            end,
            get(f, "quote_id"),
            ref,
          )
        : sql(
            "UPDATE enquiries SET status=?,updated=CURRENT_TIMESTAMP WHERE reference=?",
            state,
            ref,
          ),
    );
  const cfg = await options(),
    contact = JSON.parse(r.request);
  const eventLabel = tr(
    action === "quote"
      ? get(f, "previous")
        ? "Revised quote"
        : "New quote"
      : action === "confirmed"
        ? "Reservation confirmed"
        : action === "completed"
          ? "Trip completed"
          : action === "withdraw"
            ? "Quote withdrawn"
            : action === "checking"
              ? "Checking availability"
              : action === "cancelled"
                ? "Cancelled"
                : "Your request",
  );
  if (
    cfg.sms === "on" &&
    contact.preference === "Phone" &&
    /^\+?[0-9 ]{9,20}$/.test(contact.contact)
  ) {
    batch.push(
      sql(
        "INSERT INTO jobs(id,recipient,body) VALUES(?,?,?)",
        key(),
        "sms:" + contact.contact,
        "Raffs Tours and Safaris · " +
          eventLabel +
          " " +
          ref +
          tr(" has an update. Please contact our team."),
      ),
    );
  }
  if (cfg.email === "on" && r.uid)
    batch.push(
      sql(
        "INSERT INTO jobs(id,recipient,body) SELECT ?,email,? FROM users WHERE id=?",
        key(),
        eventLabel +
          " " +
          ref +
          tr(" has an update. Sign in to your Raffs account."),
        r.uid,
      ),
    );
  try {
    await env.DB.batch(batch);
  } catch (error) {
    if (
      invoiceObject &&
      !(await sql(
        "SELECT id FROM invoices WHERE object_key=?",
        invoiceObject,
      ).first())
    )
      await env.PRIVATE_DOCS.delete(invoiceObject);
    if (
      /Missing booking evidence|Invalid lead transition|Hold expired|Quote no longer available|UNIQUE constraint/.test(
        String(error),
      )
    )
      return note(url, "Check status and quote expiry");
    throw error;
  }
  note(url, "Request updated");
}
export async function edit(f: FormData) {
  const u = await requireUser(["editor", "admin"]),
    { sql, env } = await store();
  const kind = get(f, "kind"),
    action = get(f, "action"),
    slug = get(f, "slug"),
    url = "/admin?tab=content";
  if (
    ![
      "package",
      "destination",
      "post",
      "testimonial",
      "faq",
      "hotel",
      "gallery",
      "page",
      "experience",
    ].includes(kind) ||
    !["draft", "publish", "archive", "schedule"].includes(action) ||
    !/^[a-z0-9-]{2,80}$/.test(slug)
  )
    return note(url, "Check the content type and URL slug");
  const id = kind + "-" + slug;
  const previous = await sql(
    "SELECT live,draft FROM content WHERE id=?",
    id,
  ).first<{ live: string | null; draft: string }>();
  if (action === "archive") {
    if (!previous) return bad();
    await env.DB.batch([
      sql(
        "UPDATE content SET live=NULL,state='archive',updated=CURRENT_TIMESTAMP WHERE id=?",
        id,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
        u.id,
        action,
        id,
      ),
    ]);
    return note(url + "&edit=" + id, "Saved as archive");
  }
  const related = [
    ...new Set(
      f
        .getAll("related")
        .map(String)
        .filter((v) => v !== id && /^[a-z0-9-]{2,100}$/.test(v)),
    ),
  ].slice(0, 16);
  const profile = readProfile(f);
  const data = {
    profile,
    related,
    traits: Object.fromEntries(
      Object.entries(attributes).map(([k, values]) => [
        k,
        values.filter((v) => f.getAll(k).includes(v)),
      ]),
    ),
    ...Object.fromEntries(
      [
        "pickup",
        "transport",
        "country",
        "groupSize",
        "included",
        "excluded",
      ].map((k) => [k, get(f, k).slice(0, 300)]),
    ),
    parties: parties.filter((a) => f.getAll("parties").includes(a)),
    months: months.filter((a) => f.getAll("months").includes(a)),
    translations: Object.fromEntries(
      ["fr", "sw"].map((lang) => [
        lang,
        Object.fromEntries(
          ["title", "body", "details"].map((k) => [
            k,
            get(f, lang + "_" + k).slice(0, 20000),
          ]),
        ),
      ]),
    ),
    title: get(f, "title"),
    body: get(f, "body"),
    place: get(f, "place"),
    details: get(f, "details"),
    media: get(f, "media"),
    album: [
      ...new Set(
        f
          .getAll("album")
          .map(String)
          .filter((id) => id && id !== get(f, "media")),
      ),
    ].slice(0, 12),
    price: Math.round(Number(get(f, "price")) * 100),
    extra: get(f, "extra"),
  };
  if (
    !data.title ||
    data.title.length > 140 ||
    !data.body ||
    data.body.length > 20000 ||
    !Number.isSafeInteger(data.price) ||
    data.price < 0
  )
    return note(url, "Check the title, body and price");
  for (const photo of [data.media, ...data.album].filter(Boolean)) {
    if (!(await sql("SELECT id FROM media WHERE id=?", photo).first()))
      return bad();
  }
  if (
    Object.values(profile).some((v) => v.length > 16000) ||
    JSON.stringify(data).length > 160000
  )
    return bad();
  const evidence = get(f, "evidence").slice(0, 250);
  const due = Math.floor(Date.parse(get(f, "publishAt") + ":00+03:00") / 1000);
  if (action === "schedule" && (!Number.isInteger(due) || due <= now()))
    return note(url, "Select a future publication time");
  if (action === "publish" || action === "schedule") {
    const problem = issue(kind, data, today());
    const previousLive = previous?.live ? JSON.parse(previous.live) : null;
    const planned = previous?.draft
      ? JSON.parse(previous.draft).profile?.conceptDays
      : null;
    if (
      planned &&
      kind === "package" &&
      Number(planned) !== lines(data.body).length
    )
      return note(url + "&edit=" + id, "Check the planned number of days");
    const reject = (msg: string) =>
      note(url + (previous ? "&edit=" + id : ""), msg);
    if (get(f, "attest") !== "yes" || !evidence)
      return reject(
        "Save a draft, supply evidence and verify before publication",
      );
    if (problem) return reject(problem);
    if (kind === "package") {
      if (
        previousLive &&
        (lines(previousLive.body).length === 1) !==
          (lines(data.body).length === 1)
      )
        return reject(
          "Preserve the existing route. Create a separate itinerary.",
        );
      if (
        previousLive &&
        previousLive.title !== data.title &&
        (await sql(
          "SELECT id FROM departures WHERE trip=? LIMIT 1",
          previousLive.title,
        ).first())
      )
        return reject("Resolve linked departures before renaming this trip");
      if (
        await sql(
          "SELECT id FROM content WHERE kind='package' AND id<>? AND lower(json_extract(live,'$.title'))=lower(?)",
          id,
          data.title,
        ).first()
      )
        return reject("Choose a distinct trip title");
    }
  }
  const json = JSON.stringify({ ...data, evidence });
  await env.DB.batch([
    sql(
      "INSERT INTO content(id,kind,slug,draft,live,state) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft, live=CASE WHEN excluded.state='draft' THEN content.live ELSE excluded.live END,state=excluded.state,updated=CURRENT_TIMESTAMP",
      id,
      kind,
      slug,
      json,
      action === "publish" ? JSON.stringify(data) : null,
      action === "schedule" ? "draft" : action,
    ),
    sql(
      "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
      u.id,
      action,
      id,
    ),
    ...(action === "schedule"
      ? [
          sql(
            "INSERT INTO publication_queue(id,editor,due,payload) VALUES(?,?,?,?)",
            id,
            u.id,
            due,
            JSON.stringify(data),
          ),
        ]
      : []),
  ]);
  note(
    url + "&edit=" + id,
    action === "schedule" ? "Scheduled" : "Saved as " + action,
  );
}
export async function upload(f: FormData) {
  const u = await requireUser(["admin", "editor"]),
    { env, sql } = await store(),
    file = f.get("photo"),
    alt = get(f, "alt"),
    url = "/admin?tab=media";
  if (!env.MEDIA) return note(url, "Media storage is not configured.");
  if (!(file instanceof File) || file.size > 4000000 || !alt)
    return note(url, "Choose a JPEG, PNG or WebP under 4 MB and add alt text.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let size;
  try {
    size = imageSize(bytes);
  } catch {
    return note(url, "Invalid image");
  }
  if (
    !["jpg", "png", "webp"].includes(size.type || "") ||
    size.width * size.height > 40000000
  )
    return note(url, "Unsupported image or dimensions");
  const id = key(),
    mime = "image/" + (size.type === "jpg" ? "jpeg" : size.type);
  const thumbnail = f.get("small");
  let small: Uint8Array | undefined;
  if (thumbnail instanceof File && thumbnail.size < 750000) {
    const v = new Uint8Array(await thumbnail.arrayBuffer());
    try {
      const dim = imageSize(v);
      if (dim.type === "webp" && dim.width === 640 && dim.height <= 2000)
        small = v;
    } catch {
      return note(url, "Invalid image");
    }
  }
  const translations = JSON.stringify(
    Object.fromEntries(
      ["sw", "fr"].map((k) => [
        k,
        {
          alt: get(f, k + "_alt").slice(0, 400),
          caption: get(f, k + "_caption").slice(0, 800),
        },
      ]),
    ),
  );
  try {
    await env.MEDIA.put(id, bytes, { httpMetadata: { contentType: mime } });
    if (small)
      await env.MEDIA.put(id + "/640", small, {
        httpMetadata: { contentType: "image/webp" },
      });
    await env.DB.batch([
      sql(
        "INSERT INTO media(id,owner,mime,size,width,height,alt,caption,small,translations) VALUES(?,?,?,?,?,?,?,?,?,?)",
        id,
        u.id,
        mime,
        file.size,
        size.width,
        size.height,
        alt,
        get(f, "caption"),
        Number(!!small),
        translations,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
        u.id,
        "upload",
        id,
      ),
    ]);
  } catch {
    await env.MEDIA.delete([id, id + "/640"]);
    return note(url, "Upload failed");
  }
  note(url, "Photo saved");
}
export async function departure(f: FormData) {
  const u = await requireUser(["admin", "editor"]),
    { sql, env } = await store(),
    trip = get(f, "trip"),
    day = get(f, "day"),
    resources = [0, 1, 2].map((i) => Number(get(f, "resource" + i))),
    start = get(f, "start_time"),
    seats = Number(get(f, "capacity")),
    price = Math.round(Number(get(f, "price")) * 100);
  if (
    ![
      ...((await store()).local ? trips.map((t) => t.name) : []),
      ...(await published("package")).map((p) => p.title),
    ].includes(trip) ||
    !z.iso.date().safeParse(day).success ||
    day < today() ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(start) ||
    resources.some((n) => !Number.isInteger(n) || n < seats || n > 500) ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 500 ||
    !Number.isSafeInteger(price) ||
    price < 1 ||
    price > 1e9
  )
    return bad();
  const id = key();
  const [insert] = await env.DB.batch([
    sql(
      "INSERT OR IGNORE INTO departures(id,trip,day,capacity,price,start_time,resources) VALUES(?,?,?,?,?,?,?)",
      id,
      trip,
      day,
      seats,
      price,
      start,
      JSON.stringify(resources),
    ),
    sql(
      "INSERT INTO audit(actor,action,target) SELECT ?,'add departure',? WHERE changes()=1",
      u.id,
      id,
    ),
  ]);
  note(
    "/admin?tab=dates",
    insert.meta.changes
      ? "Schedule refreshed. Existing departures are preserved."
      : "Departure already exists",
  );
}
export async function configure(f: FormData) {
  const u = await requireUser(["admin"]),
    { env, sql } = await store();
  const changes = [
    "hotel",
    "email",
    "newsletter",
    "rewards",
    "weather",
    "currency",
    "planner",
    "accessibility",
    "locale",
    "estimator",
    "inbox",
    "reports",
    "social",
    "analytics",
    "chat",
    "deposits",
    "sms",
  ].map((n) =>
    sql(
      "INSERT OR REPLACE INTO settings VALUES(?,?)",
      n,
      get(f, n) === "on" ? "on" : "off",
    ),
  );
  await env.DB.batch([
    ...changes,
    sql(
      "INSERT INTO audit(actor,action,target) VALUES(?,'configure','modules')",
      u.id,
    ),
  ]);
  note("/admin?tab=settings", "Preferences saved");
}
export async function deliver() {
  await requireUser(["admin", "agent"]);
  await flush();
  note("/admin?tab=requests", "Delivery run complete");
}
