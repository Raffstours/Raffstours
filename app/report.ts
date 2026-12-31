import { requireUser, store } from "./store";
import { z } from "zod";
export const range = (p: Record<string, string>) => [
  z.iso.date().safeParse(p.from).success ? p.from : "0001-01-01",
  z.iso.date().safeParse(p.to).success ? p.to : "9999-12-31",
];
export async function report(p: Record<string, string>) {
  await requireUser(["admin", "agent"]);
  const { sql } = await store();
  const filter = ["trip", "region", "source", "campaign", "consultant"].map(
    (k) => (typeof p[k] === "string" ? p[k].trim().slice(0, 140) : ""),
  );
  const data = await sql(
    `WITH selected AS (SELECT s.* FROM pipeline s LEFT JOIN users u ON s.consultant=u.id WHERE date(s.created,'+3 hours') BETWEEN ? AND ?
 AND instr(lower(coalesce(s.trip,'')),lower(?))>0 AND instr(lower(coalesce(s.region,'')),lower(?))>0 AND instr(lower(s.source),lower(?))>0 AND instr(lower(coalesce(s.campaign,'')),lower(?))>0 AND instr(lower(coalesce(u.email,'')),lower(?))>0)
 SELECT count(*) n,count(first_reply) replied,avg((julianday(first_reply)-julianday(created))*24) hours,coalesce(sum(status='cancelled'),0) lost,coalesce(sum(offered),0) offered,coalesce(sum(won),0) won,coalesce(sum(won*offered),0) converted,
 (SELECT count(*) FROM (SELECT uid FROM selected WHERE uid IS NOT NULL AND won=1 GROUP BY uid HAVING count(*)>1)) repeat FROM selected`,
    ...range(p),
    ...filter,
  ).first<{
    n: number;
    hours: number | null;
    lost: number;
    replied: number;
    offered: number;
    won: number;
    converted: number;
    repeat: number;
  }>();
  return data!;
}
