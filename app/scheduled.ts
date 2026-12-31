import { store, today, requireUser, key, options } from "./store";
import { issue } from "./product";
import { translate } from "./translate";
export async function publishDue() {
  const { all, sql, env } = await store();
  const items = await all<{
    id: string;
    kind: string;
    editor: string;
    payload: string;
  }>(
    "SELECT q.*,c.kind FROM publication_queue q JOIN content c ON c.id=q.id JOIN principals p ON p.id=q.editor WHERE p.role IN ('admin','editor') AND q.due<=unixepoch() ORDER BY q.due LIMIT 15",
  );
  let published = 0;
  for (const item of items) {
    const data = JSON.parse(item.payload);
    const invalid = issue(item.kind, data, today());
    const [result] = await env.DB.batch([
      sql(
        `UPDATE content SET live=?,state='publish',updated=CURRENT_TIMESTAMP WHERE id=? AND ?=0 AND
 EXISTS(SELECT 1 FROM publication_queue q JOIN principals p ON p.id=q.editor WHERE q.id=content.id AND q.editor=? AND p.role IN ('editor','admin') AND q.payload=? AND q.due<=unixepoch()) AND
 (kind!='package' OR (NOT EXISTS(SELECT 1 FROM content b WHERE b.kind='package' AND b.id<>content.id AND lower(json_extract(b.live,'$.title'))=lower(?)) AND
 NOT EXISTS(SELECT 1 FROM departures WHERE trip=json_extract(content.live,'$.title') AND trip<>?)))`,
        item.payload,
        item.id,
        Number(!!invalid),
        item.editor,
        item.payload,
        data.title,
        data.title,
      ),
      sql(
        "INSERT INTO audit(actor,action,target) SELECT ?,'Scheduled publication',? WHERE changes()=1",
        item.editor,
        item.id,
      ),
    ]);
    // D1 also counts rows removed by the schedule cleanup trigger.
    if (result.meta.changes > 0) published++;
  }
  return published;
}
export async function runPublication() {
  "use server";
  await requireUser(["admin", "editor"]);
  await publishDue();
  const { redirect } = await import("next/navigation");
  redirect("/admin?tab=content");
}
export async function enqueueReminders() {
  if ((await options()).email !== "on") return;
  const { sql, all, env } = await store();
  const due = await all<{ ref: string; language: string }>(
    "SELECT w.ref,e.language FROM confirmed_work w JOIN enquiries e ON e.reference=w.ref JOIN traveller_profiles p ON p.uid=e.uid WHERE p.reminders=1 AND w.status='confirmed' AND w.start=date('now','+3 hours','+3 days') AND NOT EXISTS(SELECT 1 FROM reminders_sent r WHERE r.ref=w.ref) LIMIT 30",
  );
  for (const r of due) {
    const tr = translate(r.language);
    await env.DB.batch([
      sql("INSERT OR IGNORE INTO reminders_sent(ref) VALUES(?)", r.ref),
      sql(
        "INSERT INTO jobs(id,recipient,body,reminder_ref) SELECT ?,u.email,?,? FROM enquiries e JOIN users u ON e.uid=u.id WHERE e.reference=? AND changes()=1",
        key(),
        tr("Departure in three days. Check My Raffs for your briefing.") +
          " " +
          r.ref,
        r.ref,
        r.ref,
      ),
    ]);
  }
}
