import { ProfilePanel, TripFilters } from "../my-trips";
import { Shared } from "../quote-view";
import { getText } from "../locale";
import { current, enabled, store, RecordRow, today } from "../store";
import { revokeAll } from "../security";
import { Login } from "../login";
import { Shell, Ticket } from "../portal";
import { personal } from "../work";
import { Planner } from "../widgets";
import { SyncSaved } from "../shortlist";
import { trips } from "../data";
export async function generateMetadata() {
  return { title: (await getText())("My account"), robots: { index: false } };
}
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const tr = await getText();
  const u = await current(),
    { tab = "trips", notice, filter = "" } = await searchParams;
  if (!u) return <Login notice={notice} />;
  const { all, sql } = await store();
  const owned = await all<RecordRow>(
    "SELECT reference,uid,request,status,created,updated,language,travel_end FROM enquiries WHERE uid=? ORDER BY created DESC",
    u.id,
  );
  const rows = owned.filter((r) => !filter || r.status === filter);
  const fav = await all<{ trip: string }>(
    "SELECT * FROM favourites WHERE uid=?",
    u.id,
  );
  const plan = await sql("SELECT days FROM plans WHERE uid=?", u.id).first<{
    days: string;
  }>();
  const past = (r: RecordRow) =>
    ["completed", "cancelled", "resolved"].includes(r.status) ||
    (r.travel_end ||
      JSON.parse(r.request).endDate ||
      JSON.parse(r.request).date ||
      "9999") < today();
  return (
    <Shell tab={tab} user={u} notice={notice}>
      <SyncSaved />
      {tab === "profile" ? (
        <section className="panel">
          <h3>{tr("Your information")}</h3>
          <p>{u.email}</p>
          <ProfilePanel user={u} />
          <a href="/account/export">{tr("Download my data")} ↓</a>
          <form action={revokeAll}>
            <button>{tr("Sign out everywhere")}</button>
          </form>
        </section>
      ) : tab === "itinerary" && (await enabled("planner")) ? (
        <Planner initial={JSON.parse(plan?.days || "[]")} />
      ) : tab === "saved" ? (
        <>
          <h3>{tr("Saved safaris")}</h3>
          {!fav.length && (
            <a href="/packages">
              {tr("Explore packages to save your first trip →")}
            </a>
          )}
          {fav.map(({ trip }) => (
            <form className="panel split" key={trip} action={personal}>
              <input type="hidden" name="value" value={trip} />
              <a
                href={
                  trips.find((t) => t.name === trip)?.url ||
                  "/book?trip=" + encodeURIComponent(trip)
                }
              >
                {tr(trip)}
              </a>
              <button name="action" value="remove">
                {tr("Remove")}
              </button>
            </form>
          ))}
        </>
      ) : (
        <>
          <Shared email={u.email} />
          <TripFilters rows={owned} filter={filter} />
          {[false, true].map((p) => (
            <div key={String(p)}>
              <h3>
                {p ? tr("Past & cancelled") : tr("Upcoming trips & enquiries")}
              </h3>
              {rows
                .filter((r) => past(r) === p)
                .map((r) => (
                  <Ticket row={r} key={r.reference} />
                ))}
              {!rows.some((r) => past(r) === p) && (
                <p>
                  {p ? (
                    tr("No past trips yet.")
                  ) : (
                    <a href="/packages">{tr("Find your next safari →")}</a>
                  )}
                </p>
              )}
            </div>
          ))}
          <form action={personal} className="panel">
            <h3>{tr("Link a guest request")}</h3>
            <p>
              {tr(
                "Use a reference submitted with your verified email address.",
              )}
            </p>
            <label>
              {tr("Reference")}
              <input name="value" required placeholder={tr("RF-…")} />
            </label>
            <button name="action" value="claim">
              {tr("Link request")}
            </button>
          </form>
        </>
      )}
    </Shell>
  );
}
