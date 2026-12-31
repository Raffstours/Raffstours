"use server";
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
import { flush } from "./notifications";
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
  if (action === "approve") {
    if (get(f, "approval") !== "yes") return bad();
    try {
      await sql(
        "INSERT INTO quote_approvals(quote_id,customer) VALUES(?,?)",
        value,
        u.id,
      ).run();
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
    body = get(f, "body");
  if (!body || body.length > 1600) bad();
  const r = await sql(
    "SELECT * FROM enquiries WHERE reference=? AND (uid=? OR ?=1)",
    ref,
    u.id,
    Number(team),
  ).first<RecordRow>();
  if (!r) return bad();
  await env.DB.batch([
    sql("INSERT INTO messages(ref,author,body) VALUES(?,?,?)", ref, u.id, body),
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
  if (action === "quote" || action === "invoice") {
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
    const items = get(f, "items")
      .split("\n")
      .map((line) => {
        const [label, price] = line.split("|");
        return { label: label.trim(), amount: Math.round(Number(price) * 100) };
      });
    const total = items.reduce((s, x) => s + x.amount, 0);
    if (
      items.some(
        (x) => !x.label || !Number.isSafeInteger(x.amount) || x.amount < 1,
      ) ||
      !Number.isSafeInteger(total) ||
      total > 1e12
    )
      return note(url, "Enter one description | KES amount per line");
    batch.push(
      sql(
        "INSERT INTO quotes(id,ref,items,total,expires) VALUES(?,?,?,?,?)",
        key(),
        ref,
        JSON.stringify(items),
        total,
        now() + 7 * 86400,
      ),
    );
    state = "quoted";
  } else if (action === "invoice") {
    if (!env.PRIVATE_DOCS)
      return note(url, "Private invoice storage is not configured.");
    const quote = await sql(
      "SELECT * FROM quotes WHERE rowid=(SELECT max(rowid) FROM quotes WHERE ref=?) AND expires>unixepoch()",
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
        tr("Invoice") + " " + id,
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
  } else if (action === "cancelled")
    batch.push(sql("UPDATE holds SET state='released' WHERE ref=?", ref));

  if (action !== "invoice")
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
          tr("Your request") +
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
        tr("Your request") +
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
      /Missing booking evidence|Invalid lead transition|Hold expired/.test(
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
    !["draft", "publish", "archive"].includes(action) ||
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
  if (action === "publish") {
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
      action,
    ),
    sql(
      "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
      u.id,
      action,
      id,
    ),
  ]);
  note(url + "&edit=" + id, "Saved as " + action);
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
    seats = Number(get(f, "capacity")),
    price = Math.round(Number(get(f, "price")) * 100);
  if (
    ![
      ...((await store()).local ? trips.map((t) => t.name) : []),
      ...(await published("package")).map((p) => p.title),
    ].includes(trip) ||
    !z.iso.date().safeParse(day).success ||
    day < today() ||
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
      "INSERT OR IGNORE INTO departures(id,trip,day,capacity,price) VALUES(?,?,?,?,?)",
      id,
      trip,
      day,
      seats,
      price,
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
