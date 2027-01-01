"use server";
import { dispatchReply } from "./notifications";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, store, session, key, enabled } from "./store";
import { roles, checks, briefing, costCategories } from "./desk";
const val = (f: FormData, k: string) => String(f.get(k) || "").trim();
const finish = (tab: string, msg = "Changes saved"): never =>
  redirect(
    (tab === "profile" || tab === "trips" ? "/account" : "/admin") +
      "?tab=" +
      tab +
      "&notice=" +
      encodeURIComponent(msg),
  );
const invalid = (tab: string) =>
  finish(tab, "Please check the details and try again.");
const mfaKey = (id: string) => "MFA_" + id.toUpperCase().replaceAll("-", "_");
async function context(tab: string, access?: string[]) {
  const u = await requireUser(access),
    { sql, env, conf } = await store();
  const ok = await sql(
    "INSERT INTO action_limits(uid,area) SELECT ?,? WHERE (SELECT count(*) FROM action_limits WHERE uid=? AND area=? AND created>unixepoch()-600)<40",
    u.id,
    tab,
    u.id,
    tab,
  ).run();
  if (!ok.meta.changes) finish(tab, "Please try again later");
  const log = (verb: string, target: string) =>
    sql(
      "INSERT INTO audit(actor,action,target) SELECT ?,?,? WHERE changes()>0",
      u.id,
      verb,
      target,
    );
  return { u, sql, env, conf, log };
}
export async function profile(f: FormData) {
  const tab = "profile",
    { u, sql, env, conf, log } = await context(tab),
    action = val(f, "intent");
  if (action === "accept") {
    if (u.role !== "traveller" || !conf(mfaKey(u.id))) return invalid(tab);
    const result = await sql(
      "UPDATE staff_grants SET accepted=CURRENT_TIMESTAMP WHERE uid=? AND accepted IS NULL AND expires>unixepoch() AND duty=?",
      u.id,
      val(f, "duty"),
    ).run();
    if (!result.meta.changes) return invalid(tab);
    (await session())?.destroy();
    redirect("/admin");
  }
  if (action === "privacy") {
    if (!f.has("review")) return invalid(tab);
    await env.DB.batch([
      sql(
        "INSERT OR IGNORE INTO privacy_requests(id,uid) VALUES(?,?)",
        key(),
        u.id,
      ),
      log("Deletion review requested", u.id),
    ]);
    return finish(tab, "Request received");
  }
  if (action !== "preferences") return invalid(tab);
  const name = val(f, "display"),
    zone = val(f, "zone");
  if (name.length > 70 || zone.length > 80) return invalid(tab);
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    return invalid(tab);
  }
  await env.DB.batch([
    sql(
      "INSERT INTO traveller_profiles(uid,display_name,zone,updates,reminders) VALUES(?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET display_name=excluded.display_name,zone=excluded.zone,updates=excluded.updates,reminders=excluded.reminders,updated=CURRENT_TIMESTAMP",
      u.id,
      name,
      zone,
      Number(f.has("updates")),
      Number(f.has("reminders")),
    ),
    log("Preferences updated", u.id),
  ]);
  finish(tab);
}
export async function checklist(f: FormData) {
  const { u, sql } = await context("trips");
  const result = await sql(
    "INSERT INTO trip_checklist(ref,items) SELECT reference,? FROM enquiries WHERE reference=? AND uid=? AND status='confirmed' ON CONFLICT(ref) DO UPDATE SET items=excluded.items",
    JSON.stringify(checks.filter((c) => f.getAll("check").includes(c))),
    val(f, "ref"),
    u.id,
  ).run();
  finish("trips", result.meta.changes ? "Changes saved" : "Access restricted");
}
export async function teamAction(f: FormData) {
  const tab = "team",
    { u, sql, env, conf, log } = await context(tab, ["admin"]),
    action = val(f, "intent"),
    id = val(f, "uid");
  if (action === "review") {
    const outcome = val(f, "outcome");
    if (outcome.length < 5 || outcome.length > 400) return invalid(tab);
    await env.DB.batch([
      sql(
        "UPDATE privacy_requests SET outcome=?,reviewed=CURRENT_TIMESTAMP,reviewer=? WHERE id=? AND reviewed IS NULL",
        outcome,
        u.id,
        id,
      ),
      log("Privacy review", id),
    ]);
    return finish(tab);
  }
  if (action === "invite") {
    const role = val(f, "duty"),
      email = val(f, "inviteEmail").toLowerCase();
    const target = await sql(
      "SELECT id FROM principals WHERE email=? AND role='traveller'",
      email,
    ).first<{ id: string }>();
    if (!target || !roles.includes(role)) return invalid(tab);
    if (!conf(mfaKey(target.id)))
      return finish(tab, "Provision staff MFA first");
    const [, created] = await env.DB.batch([
      sql(
        "DELETE FROM staff_grants WHERE uid=? AND accepted IS NULL AND expires<=unixepoch()",
        target.id,
      ),
      sql(
        "INSERT OR IGNORE INTO staff_grants(uid,duty,issuer,expires) VALUES(?,?,?,unixepoch()+172800)",
        target.id,
        role,
        u.id,
      ),
      log("Invited " + role, target.id),
    ]);
    if (!created.meta.changes) return invalid(tab);
    return finish(tab, "Review staff access");
  }
  if (action === "remove" && id !== u.id) {
    await env.DB.batch([
      sql("DELETE FROM staff_grants WHERE uid=?", id),
      log("Removed grant", id),
      sql(
        "UPDATE users SET role='traveller' WHERE id=? AND role IN ('agent','editor')",
        id,
      ),
      log("Removed staff", id),
      sql(
        "UPDATE enquiries SET consultant=NULL WHERE consultant=? AND status NOT IN ('completed','cancelled','resolved') AND NOT EXISTS(SELECT 1 FROM principals WHERE id=? AND role IN ('admin','agent'))",
        id,
        id,
      ),
      sql(
        "UPDATE service_cases SET handler=NULL WHERE handler=? AND closed IS NULL AND NOT EXISTS(SELECT 1 FROM principals WHERE id=? AND role IN ('admin','support','agent'))",
        id,
        id,
      ),
    ]);
    return finish(tab);
  }
  invalid(tab);
}
export async function delegate(f: FormData) {
  const tab = "requests",
    { sql, log, env } = await context(tab, ["admin"]),
    ref = val(f, "ref"),
    id = val(f, "consultant");
  const result = await env.DB.batch([
    sql(
      "UPDATE enquiries SET consultant=?,updated=CURRENT_TIMESTAMP WHERE reference=? AND status NOT IN ('completed','cancelled','resolved') AND EXISTS(SELECT 1 FROM principals WHERE id=? AND role IN ('agent','admin'))",
      id,
      ref,
      id,
    ),
    log("Consultant assigned " + id, ref),
  ]);
  if (!result[0].meta.changes) return invalid(tab);
  redirect("/admin?tab=requests&q=" + encodeURIComponent(ref));
}
export async function handleCase(f: FormData) {
  const tab = "support",
    { sql, u, log, env } = await context(tab, ["admin", "support"]),
    id = val(f, "case"),
    text = val(f, "reply");
  if (!(await enabled("inbox"))) return invalid(tab);
  if (val(f, "intent") === "take") {
    const [saved] = await env.DB.batch([
      sql(
        "UPDATE service_cases SET handler=? WHERE id=? AND handler IS NULL AND closed IS NULL",
        u.id,
        id,
      ),
      log("Case assigned", id),
    ]);
    return finish(
      tab,
      saved.meta.changes ? "Assigned to you" : "Check assignment",
    );
  }
  if (text.length < 3 || text.length > 1000) return invalid(tab);
  const [result] = await env.DB.batch<{ id: number }>([
    sql(
      "INSERT INTO messages(ref,author,body,sender) SELECT ref,?,?,'staff' FROM service_cases WHERE id=? AND handler=? AND closed IS NULL RETURNING id",
      u.id,
      text,
      id,
      u.id,
    ),
    log("Support reply", id),
    sql(
      "UPDATE service_cases SET closed_by=?,resolution=?,closed=CURRENT_TIMESTAMP WHERE id=? AND handler=? AND closed IS NULL AND ?=1",
      u.id,
      text,
      id,
      u.id,
      Number(f.has("resolve")),
    ),
    log("Case closed", id),
  ]);
  await dispatchReply(result.results[0]?.id);
  finish(tab, result.meta.changes ? "Message saved" : "Check assignment");
}
export async function dispatchTrip(f: FormData) {
  const tab = "operations",
    { sql, u, log, env } = await context(tab, ["admin", "operations"]),
    ref = val(f, "ref");
  if (val(f, "intent") === "note") {
    const category = val(f, "category"),
      detail = val(f, "detail");
    if (
      !["Incident", "Supplier", "Access needs"].includes(category) ||
      detail.length < 3 ||
      detail.length > 800
    )
      return invalid(tab);
    const [saved] = await env.DB.batch([
      sql(
        "INSERT INTO operation_notes(ref,actor,category,detail) SELECT ref,?,?,? FROM confirmed_work WHERE ref=? AND status='confirmed'",
        u.id,
        category,
        detail,
        ref,
      ),
      log("Private operation note", ref),
    ]);
    return finish(
      tab,
      saved.meta.changes ? "Changes saved" : "Access restricted",
    );
  }
  const fields = Object.keys(briefing).map((k) =>
      val(f, k).replace(/\s+/g, " "),
    ),
    seats = Number(val(f, "seats"));
  if (
    !f.has("verified") ||
    fields.some((v) => !v || v.length > 300) ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 500
  )
    return invalid(tab);
  try {
    await env.DB.batch([
      sql("DELETE FROM dispatch WHERE ref=?", ref),
      sql(
        "INSERT INTO dispatch(ref,start,finish,pickup,driver,guide,languages,vehicle,stay,brief,seats) VALUES(?,(SELECT start FROM confirmed_work WHERE ref=?),(SELECT finish FROM confirmed_work WHERE ref=?),?,?,?,?,?,?,?,?)",
        ref,
        ref,
        ref,
        ...fields,
        seats,
      ),
      log("Verified vehicle and assigned team", ref),
    ]);
  } catch (e) {
    if (
      /Allocation conflict|Check booking and capacity|NOT NULL/.test(String(e))
    )
      return finish(tab, "Check dates, team availability and seats");
    throw e;
  }
  finish(tab);
}
export async function recordCost(f: FormData) {
  const tab = "finance",
    { sql, u, log, env } = await context(tab, ["admin", "finance"]),
    ref = val(f, "ref"),
    category = val(f, "costType"),
    price = val(f, "amount"),
    id = val(f, "entry");
  const [units, cents = ""] = price.split("."),
    amount = Number(units) * 100 + Number(cents.padEnd(2, "0"));
  if (
    !costCategories.includes(category) ||
    !/^\d{1,10}(\.\d{1,2})?$/.test(price) ||
    amount <= 0 ||
    !z.uuid().safeParse(id).success ||
    !f.has("verified")
  )
    return invalid(tab);
  const [saved] = await env.DB.batch([
    sql(
      "INSERT OR IGNORE INTO expenses(id,ref,actor,description,amount) SELECT ?,ref,?,?,? FROM confirmed_work WHERE ref=?",
      id,
      u.id,
      category,
      amount,
      ref,
    ),
    log("Recorded expense", ref),
  ]);
  finish(
    tab,
    saved.meta.changes
      ? "Changes saved"
      : "Please check the details and try again.",
  );
}
