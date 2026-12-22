"use server";
import { requireUser, store, session } from "./store";
import { redirect } from "next/navigation";
export async function revokeAll() {
  const u = await requireUser(),
    { sql, env } = await store();
  await env.DB.batch([
    sql("DELETE FROM sessions WHERE uid=?", u.id),
    sql("DELETE FROM challenges WHERE email=?", u.email),
  ]);
  (await session())?.destroy();
  redirect("/");
}
