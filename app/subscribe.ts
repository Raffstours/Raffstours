"use server";
import { getText } from "./locale";
import { store, checkHuman, key, send, options } from "./store";
import { redirect } from "next/navigation";
import { z } from "zod";
export async function subscribe(f: FormData) {
  const { sql, origin } = await store(),
    email = String(f.get("email")).trim().toLowerCase();
  if (
    (await options()).newsletter !== "on" ||
    !f.get("consent") ||
    !z.email().safeParse(email).success ||
    !(await checkHuman(String(f.get("cf-turnstile-response") || "")))
  )
    redirect("/newsletter?error=1");
  const tr = await getText();
  const id = key();
  const result = await sql(
    "INSERT INTO subscriptions(email,token) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET token=excluded.token,state='pending',updated=CURRENT_TIMESTAMP WHERE state!='active' AND updated<datetime('now','-5 minutes')",
    email,
    id,
  ).run();
  if (
    result.meta.changes &&
    !(await send(
      email,
      tr("Confirm your subscription at") +
        " " +
        origin +
        "/newsletter?token=" +
        id +
        " " +
        tr("or unsubscribe at") +
        " " +
        origin +
        "/newsletter?token=" +
        id +
        "&stop=1",
      id,
    ))
  )
    redirect("/newsletter?error=1");
  redirect("/newsletter");
}
export async function confirm(f: FormData) {
  const { sql } = await store(),
    stop = f.get("stop") === "1";
  const r = await sql(
    "UPDATE subscriptions SET state=?,updated=CURRENT_TIMESTAMP WHERE token=? AND (?=1 OR (state='pending' AND updated>datetime('now','-24 hours')))",
    stop ? "unsubscribed" : "active",
    String(f.get("token")),
    Number(stop),
  ).run();
  redirect("/newsletter?" + (r.meta.changes ? "done=1" : "error=1"));
}
