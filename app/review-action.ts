"use server";
import { requireUser, store } from "./store";
import { redirect } from "next/navigation";
export async function review(form: FormData) {
  const get = (k: string) => String(form.get(k) || "").trim();
  const action = get("operation"),
    ref = get("ref"),
    staff = ["approved", "hidden"].includes(action);
  const user = await requireUser(staff ? ["admin", "editor"] : ["traveller"]),
    { sql, env } = await store();
  const url = staff ? "/admin?tab=content" : "/account?tab=trips";
  const text = get("review"),
    alias = get("alias"),
    reply = get("reply");
  let op;
  if (staff && reply.length <= 800 && get("moderated") === "yes") {
    op = sql(
      "UPDATE traveller_reviews SET state=?,reply=?,moderated=CURRENT_TIMESTAMP WHERE ref=? AND state!='withdrawn'",
      action,
      reply,
      ref,
    );
  } else if (
    !staff &&
    action === "submit" &&
    get("consent") === "yes" &&
    alias &&
    alias.length <= 50 &&
    text.length >= 10 &&
    text.length <= 1600
  ) {
    op = sql(
      "INSERT OR IGNORE INTO traveller_reviews(ref,author,alias,body) SELECT reference,uid,?,? FROM enquiries WHERE reference=? AND uid=? AND status='completed'",
      alias,
      text,
      ref,
      user.id,
    );
  } else if (!staff && action === "withdraw") {
    op = sql(
      "UPDATE traveller_reviews SET state='withdrawn' WHERE ref=? AND author=? AND state!='withdrawn'",
      ref,
      user.id,
    );
  }
  if (!op) redirect(url + "&notice=Check+review+details");
  const [r] = await env.DB.batch([
    op,
    sql(
      "INSERT INTO audit(actor,action,target) SELECT ?,?,? WHERE changes()=1",
      user.id,
      "review_" + action,
      ref,
    ),
  ]);
  redirect(
    url +
      "&notice=" +
      (r.meta.changes ? "Review+updated" : "Check+review+details"),
  );
}
