import { getText } from "../locale";
import { requireUser, store } from "../store";
import { personal } from "../work";
import { Shell } from "../portal";
export async function generateMetadata() {
  return { title: (await getText())("Referrals"), robots: { index: false } };
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const tr = await getText();
  const u = await requireUser(),
    { sql } = await store();
  const count = await sql(
    "SELECT count(*) n FROM enquiries WHERE uid=? AND status='completed'",
    u.id,
  ).first<number>("n");
  const points = await sql(
    "SELECT sum(delta) n FROM points WHERE uid=?",
    u.id,
  ).first<number>("n");
  return (
    <Shell user={u} tab="referrals" notice={(await searchParams).notice}>
      <div className="panel">
        <h3>{tr("Your referral code")}</h3>
        <strong>{u.code}</strong>
        <p>
          {(count || 0) > 1 ? tr("Repeat traveller · ") : ""}
          {points || 0} {tr("points · Reward rules pending approval")}
        </p>
        <form action={personal}>
          <label>
            {tr("Who referred you?")}
            <input name="value" required />
          </label>
          <button name="action" value="refer">
            {tr("Apply code")}
          </button>
        </form>
      </div>
    </Shell>
  );
}
