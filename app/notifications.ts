import { options, send, store } from "./store";
export async function flush() {
  const { sql, all, conf } = await store();
  const config = await options();
  const tasks = await all<{
    id: string;
    recipient: string;
    body: string;
    reminder_ref: string | null;
  }>(
    "SELECT * FROM jobs WHERE state='queued' AND due<=unixepoch() ORDER BY due LIMIT 10",
  );
  for (const job of tasks) {
    const sms = job.recipient.startsWith("sms:");
    if (
      !(
        await sql(
          "UPDATE jobs SET due=unixepoch()+300,attempts=attempts+1 WHERE id=? AND state='queued' AND due<=unixepoch()",
          job.id,
        ).run()
      ).meta.changes
    )
      continue;
    const allowed =
      sms ||
      (await sql(
        job.reminder_ref
          ? "SELECT 1 FROM confirmed_work w JOIN enquiries e ON e.reference=w.ref JOIN users u ON u.id=e.uid JOIN traveller_profiles p ON p.uid=e.uid WHERE p.reminders=1 AND w.status='confirmed' AND w.start=date('now','+3 hours','+3 days') AND u.email=? AND w.ref=?"
          : "SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM users u JOIN traveller_profiles p ON p.uid=u.id WHERE u.email=? AND p.updates=0)",
        job.recipient,
        ...(job.reminder_ref ? [job.reminder_ref] : []),
      ).first());
    if (!allowed || config[sms ? "sms" : "email"] !== "on") {
      await sql("UPDATE jobs SET state='suppressed' WHERE id=?", job.id).run();
      continue;
    }
    let ok = false;
    try {
      if (sms) {
        const url = conf("SMS_URL");
        if (url.startsWith("https://") && conf("SMS_TOKEN"))
          ok = (
            await fetch(url, {
              method: "POST",
              headers: {
                Authorization: "Bearer " + conf("SMS_TOKEN"),
                "Content-Type": "application/json",
                "Idempotency-Key": job.id,
              },
              body: JSON.stringify({
                to: job.recipient.slice(4),
                text: job.body,
              }),
            })
          ).ok;
      } else ok = await send(job.recipient, job.body, job.id);
    } catch {
      ok = false;
    }
    await sql(
      "UPDATE jobs SET state=CASE WHEN ?=1 THEN 'sent' WHEN attempts>=6 THEN 'failed' ELSE 'queued' END WHERE id=?",
      Number(ok),
      job.id,
    ).run();
  }
  await sql(
    "DELETE FROM local_mail WHERE created<datetime('now','-1 day')",
  ).run();
  return tasks.length;
}
