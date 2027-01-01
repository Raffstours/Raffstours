import "server-only";
import { allowedDuringPreview } from "./preview-access";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies, headers } from "next/headers";
import { getIronSession } from "iron-session";
import { redirect } from "next/navigation";
export type User = {
  id: string;
  email: string;
  role:
    | "traveller"
    | "admin"
    | "editor"
    | "agent"
    | "finance"
    | "support"
    | "operations";
  code: string;
  last_step: number;
};
export type RecordRow = {
  language: string;
  follow_up: string | null;
  staff_note: string;
  travel_end?: string | null;
  consultant?: string | null;
  consultant_email?: string | null;
  reference: string;
  uid: string;
  status: string;
  request: string;
  created: string;
  updated: string;
};
export type DocumentData = {
  profile?: import("./product").Profile;
  related?: string[];
  evidence?: string;
  traits?: import("./discovery").Traits;
  pickup?: string;
  transport?: string;
  groupSize?: string;
  included?: string;
  excluded?: string;
  country?: string;
  months?: string[];
  parties?: string[];
  translations?: Partial<
    Record<"fr" | "sw", { title: string; body: string; details: string }>
  >;
  title: string;
  body: string;
  place: string;
  media: string;
  album?: string[];
  details: string;
  price: number;
  extra: string;
};
export type Content = {
  id: string;
  slug: string;
  kind: string;
  draft: string;
  live: string | null;
  state: string;
  updated: string;
};
export const now = () => Math.floor(Date.now() / 1000);
export const key = () => crypto.randomUUID();
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Nairobi" }).format(
    new Date(),
  );
export const money = (n: number) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES" }).format(
    n / 100,
  );
export async function store() {
  const host = (await headers()).get("host") || "";
  const { env } = await getCloudflareContext({ async: true });
  const conf = (k: string) =>
    (env as unknown as Record<string, string>)[k] || process.env[k] || "";
  const sql = (query: string, ...args: (number | string | null)[]) =>
    env.DB.prepare(query).bind(...args);
  const all = async <T>(query: string, ...args: (number | string | null)[]) =>
    (await sql(query, ...args).all<T>()).results;

  const local =
    !["production", "staging", "prelaunch"].includes(conf("STAGE")) &&
    /^(localhost|127[.]0[.]0[.]1)(:[0-9]+)?$/.test(host);
  return {
    sql,
    all,
    env,
    conf,
    local,
    intakeReady:
      local ||
      !!(
        host &&
        conf("SITE_URL") === "https://" + host &&
        conf("SESSION_KEY").length >= 32 &&
        conf("TURNSTILE_SITE") &&
        conf("TURNSTILE_SECRET")
      ),
    preview: local || ["staging", "prelaunch"].includes(conf("STAGE")),
    origin: local
      ? "http://" + host
      : conf("SITE_URL") || "https://raffstours.com",
    dev: local && conf("DEV_INBOX") === "1",
  };
}
export async function session() {
  const { conf, local } = await store();
  if (conf("SESSION_KEY").length < 32) return null;
  return getIronSession<{ sid?: string; challenge?: string; staff?: boolean }>(
    await cookies(),
    {
      cookieName: "raffs_session",
      password: conf("SESSION_KEY"),
      ttl: 86400 * 7,
      cookieOptions: {
        secure: !local,
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      },
    },
  );
}
export async function current() {
  const s = await session();
  if (!s?.sid) return null;
  return (await store())
    .sql(
      "SELECT p.* FROM principals p JOIN sessions ON uid=p.id WHERE sessions.id=? AND expires>unixepoch() AND (role='traveller' OR mfa=1)",
      s.sid,
    )
    .first<User>();
}
export async function requireUser(roles?: string[]) {
  const u = await current();
  if (!u) redirect(roles ? "/admin" : "/account");
  if (roles && !roles.includes(u.role))
    redirect("/account?notice=Access+restricted");
  return u;
}
export async function published(kind: string) {
  const { all } = await store();
  return (
    await all<Pick<Content, "id" | "slug" | "live">>(
      "SELECT id,slug,live FROM content WHERE kind=? AND live IS NOT NULL ORDER BY updated DESC",
      kind,
    )
  ).map((r) => ({
    ...(JSON.parse(r.live!) as DocumentData),
    id: r.id,
    slug: r.slug,
  }));
}
export async function enabled(name: string) {
  const config = await options();
  return (config[name] ?? ((await store()).preview ? "on" : "off")) === "on";
}
export async function options() {
  const { all } = await store();
  return Object.fromEntries(
    (
      await all<{ name: string; value: string }>(
        "SELECT name,value FROM settings",
      )
    ).map((r) => [r.name, r.value]),
  ) as Record<string, string>;
}
export async function send(email: string, body: string, id: string) {
  const { dev, sql, conf } = await store();
  if (dev) {
    await sql(
      "INSERT OR IGNORE INTO local_mail(id,email,body) VALUES(?,?,?)",
      id,
      email,
      body,
    ).run();
    return true;
  }
  if (
    !allowedDuringPreview(conf, email) ||
    !conf("RESEND_KEY") ||
    !conf("MAIL_FROM")
  )
    return false;
  try {
    return (
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + conf("RESEND_KEY"),
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify({
          from: conf("MAIL_FROM"),
          to: [email],
          subject: "Raffs Tours and Safaris",
          text: body,
        }),
      })
    ).ok;
  } catch {
    return false;
  }
}
export async function checkHuman(token: string) {
  const { conf, local, origin } = await store();
  if (!conf("TURNSTILE_SECRET")) return local;
  if (!token) return false;
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: conf("TURNSTILE_SECRET"),
          response: token,
        }),
      },
    );
    if (!res.ok) return false;
    const result = (await res.json()) as { success: boolean; hostname: string };
    return (
      result.success === true &&
      (local || result.hostname === new URL(origin).hostname)
    );
  } catch {
    return false;
  }
}
export async function hash(value: string) {
  const { conf } = await store();
  const bytes = new TextEncoder().encode(conf("SESSION_KEY") + ":" + value);
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
