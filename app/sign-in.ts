"use server";
import { allowedDuringPreview } from "./preview-access";
import { getText } from "./locale";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { TOTP } from "otpauth";
import { z } from "zod";
import {
  session,
  store,
  checkHuman,
  hash,
  now,
  key,
  send,
  User,
} from "./store";
export async function start(f: FormData) {
  const tr = await getText();
  const s = await session(),
    { sql, dev, conf } = await store(),
    staff = f.get("staff") === "1",
    path = staff ? "/admin" : "/account";
  const email = z
    .email()
    .safeParse(String(f.get("email")).trim().toLowerCase());
  if (
    !s ||
    !email.success ||
    !allowedDuringPreview(conf, email.data) ||
    !(await checkHuman(String(f.get("cf-turnstile-response") || "")))
  )
    redirect(path + "?notice=Check+your+email+and+verification");
  const id = key(),
    ip = await hash((await headers()).get("cf-connecting-ip") || "local");
  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
  ).padStart(6, "0");
  const result = await sql(
    "INSERT INTO challenges(id,email,digest,expires,ip) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM challenges WHERE expires>unixepoch() AND (email=? OR ip=?))<?",
    id,
    email.data,
    await hash(id + code),
    now() + 600,
    ip,
    email.data,
    ip,
    dev ? 100 : 8,
  ).run();
  if (
    !result.meta.changes ||
    !(await send(
      email.data,
      tr("Your sign-in code is") +
        " " +
        code +
        tr(". Valid for 10 minutes. Never share this code."),
      id,
    ))
  )
    redirect(path + "?notice=Code+unavailable.+Please+try+again+later");
  s.challenge = id;
  s.staff = staff;
  await s.save();
  redirect(path);
}
export async function verify(f: FormData) {
  const s = await session(),
    { sql, conf, env } = await store();
  if (!s?.challenge) redirect("/account");
  const path = s.staff ? "/admin" : "/account",
    fail = path + "?notice=Invalid+or+expired+code";
  const row = await sql(
    "UPDATE challenges SET tries=tries+1 WHERE id=? AND expires>unixepoch() AND tries<5 RETURNING email,digest",
    s.challenge,
  ).first<{ email: string; digest: string }>();
  if (
    !row ||
    !allowedDuringPreview(conf, row.email) ||
    row.digest !== (await hash(s.challenge + String(f.get("code"))))
  )
    redirect(fail);
  const u = await sql(
    "SELECT * FROM principals WHERE email=?",
    row.email,
  ).first<User>();
  const staff = !!u && u.role !== "traveller";
  let step = 0;
  if (staff) {
    const secret = conf("MFA_" + u.id.replaceAll("-", "_").toUpperCase());
    if (!secret || !s.staff)
      redirect(s.staff ? fail : "/account?notice=Use+staff+sign+in");
    step = Math.floor(now() / 30);
    if (
      new TOTP({ secret }).validate({
        token: String(f.get("mfa")),
        window: 0,
      }) !== 0
    )
      redirect(fail);
  } else if (s.staff) redirect(fail);
  if (
    !(await sql("DELETE FROM challenges WHERE id=?", s.challenge).run()).meta
      .changes
  )
    redirect(fail);
  if (
    staff &&
    !(
      await sql(
        "UPDATE users SET last_step=? WHERE id=? AND last_step<?",
        step,
        u.id,
        step,
      ).run()
    ).meta.changes
  )
    redirect(fail);
  const sid = key();
  await env.DB.batch([
    sql(
      "INSERT OR IGNORE INTO users(id,email,code) VALUES(?,?,?)",
      key(),
      row.email,
      key().slice(0, 12).toUpperCase(),
    ),
    sql(
      "INSERT INTO sessions(id,uid,expires,mfa) SELECT ?,id,?,? FROM users WHERE email=?",
      sid,
      now() + (staff ? 28800 : 604800),
      Number(staff),
      row.email,
    ),
    sql("DELETE FROM sessions WHERE expires<=unixepoch() OR id=?", s.sid || ""),

    sql("DELETE FROM challenges WHERE expires<=unixepoch()"),
  ]);
  s.sid = sid;
  delete s.challenge;
  await s.save();
  redirect(path);
}
export async function logout() {
  const s = await session();
  if (s?.sid)
    await (await store()).sql("DELETE FROM sessions WHERE id=?", s.sid).run();
  s?.destroy();
  redirect("/");
}
