import { options, send, store } from "./store";
import { translate } from "./translate";
import { allowedDuringPreview } from "./preview-access";

// The outbox is already committed. A transport failure must not make the
// caller retry a saved message. Scheduled and manual runs recover queued jobs.
export async function dispatchReply(id: unknown) {
  if (typeof id !== "number") return;
  try {
    await flush(id);
  } catch {
    console.warn("Reply saved. Delivery deferred.");
  }
}
export async function flush(replyId?: number) {
  const { sql, all, conf, origin } = await store();
  const config = await options();
  const tasks = await all<{
    id: string;
    recipient: string;
    body: string;
    reminder_ref: string | null;
    reply_id: number | null;
  }>(
    "SELECT * FROM jobs WHERE state='queued' AND due<=unixepoch()" +
      (replyId === undefined ? "" : " AND reply_id=?") +
      " ORDER BY due LIMIT 10",
    ...(replyId === undefined ? [] : [replyId]),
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
    const target =
      job.reply_id === null
        ? null
        : await sql(
            "SELECT ref,sender,language FROM reply_targets WHERE reply_id=? AND email=?",
            job.reply_id,
            job.recipient,
          ).first<{ ref: string; sender: string; language: string }>();
    const allowed =
      job.reply_id !== null
        ? !!target && !sms && allowedDuringPreview(conf, job.recipient)
        : sms ||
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
      } else {
        const body = target
          ? [
              translate(target.language || "en")(job.body),
              target.ref,
              origin +
                (target.sender === "staff"
                  ? "/account"
                  : "/admin?tab=requests&q=" + encodeURIComponent(target.ref)),
            ].join("\n\n")
          : job.body;
        ok = await send(job.recipient, body, job.id);
      }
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
