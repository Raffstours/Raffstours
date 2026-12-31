import { current, store, type User, type RecordRow } from "./store";
import { getText } from "./locale";
import { statusLabels } from "./enquiry";
import { profile, delegate, checklist } from "./desk-actions";
import { briefing, checks, type Assignment } from "./desk";

export async function ProfilePanel({ user }: { user: User }) {
  const { sql, all } = await store(),
    tr = await getText();
  const p = await sql(
    "SELECT * FROM traveller_profiles WHERE uid=?",
    user.id,
  ).first<{
    display_name: string;
    zone: string;
    updates: number;
    reminders: number;
  }>();
  const invite = await sql(
    "SELECT duty,expires FROM staff_grants WHERE uid=? AND accepted IS NULL AND expires>unixepoch()",
    user.id,
  ).first<{ duty: string; expires: number }>();
  const requests = await all<{ created: string; outcome: string }>(
    "SELECT created,outcome FROM privacy_requests WHERE uid=? ORDER BY created DESC LIMIT 5",
    user.id,
  );
  return (
    <>
      {invite && (
        <form action={profile} className="notice">
          <h3>
            {tr("Staff invitation")} · {tr(invite.duty)}
          </h3>
          <p>
            {tr("Valid until")} {new Date(invite.expires * 1000).toISOString()}
          </p>
          <input type="hidden" name="duty" value={invite.duty} />
          <button name="intent" value="accept">
            {tr("Accept and sign in with MFA")}
          </button>
        </form>
      )}
      <form action={profile}>
        <div className="columns">
          <label>
            {tr("Preferred name")}
            <input
              name="display"
              maxLength={70}
              autoComplete="given-name"
              defaultValue={p?.display_name}
            />
          </label>
          <label>
            {tr("Time zone")}
            <input
              name="zone"
              required
              maxLength={80}
              list="zones"
              defaultValue={p?.zone || "Africa/Nairobi"}
            />
            <datalist id="zones">
              {[
                "Africa/Nairobi",
                "Africa/Johannesburg",
                "Asia/Dubai",
                "Europe/London",
                "Europe/Paris",
                "America/New_York",
                "America/Los_Angeles",
                "Australia/Sydney",
                "UTC",
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </datalist>
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            name="updates"
            defaultChecked={p ? !!p.updates : true}
          />{" "}
          {tr("Booking updates by email")}
        </label>
        <label>
          <input
            type="checkbox"
            name="reminders"
            defaultChecked={!!p?.reminders}
          />{" "}
          {tr("Email reminder three days before travel")}
        </label>
        <small>
          {tr(
            "Delivery depends on email setup. Your account remains the source of booking updates.",
          )}
        </small>
        <button name="intent" value="preferences">
          {tr("Save preferences")}
        </button>
      </form>
      <h3>{tr("Privacy requests")}</h3>
      {requests.map((r, i) => (
        <p key={i}>
          {r.created} UTC · {r.outcome || tr("Under review")}
        </p>
      ))}
      {!requests.some((r) => !r.outcome) && (
        <form action={profile}>
          <label>
            <input type="checkbox" required name="review" />{" "}
            {tr(
              "Request deletion subject to legal retention review. This does not cancel a trip.",
            )}
          </label>
          <button name="intent" value="privacy">
            {tr("Request deletion review")}
          </button>
        </form>
      )}
    </>
  );
}
export async function TripFilters({
  rows,
  filter,
}: {
  rows: RecordRow[];
  filter: string;
}) {
  const tr = await getText(),
    u = await current(),
    { sql } = await store();
  const pref = await sql(
    "SELECT display_name FROM traveller_profiles WHERE uid=?",
    u!.id,
  ).first<{ display_name: string }>();
  return (
    <>
      <div className="journey-banner">
        <div>
          <small>{tr("My Raffs")}</small>
          <h3>{pref?.display_name || tr("Your travel plans")}</h3>
        </div>
        <a href="/packages">{tr("Find your next safari →")}</a>
      </div>
      {rows.length > 0 && (
        <div className="desk-tags">
          {["", ...new Set(rows.map((r) => r.status))].map((k) => (
            <a
              aria-current={filter === k ? "page" : undefined}
              href={"/account?filter=" + encodeURIComponent(k)}
              key={k}
            >
              {tr(k ? statusLabels[k] || k : "All statuses")} ·{" "}
              {rows.filter((r) => !k || r.status === k).length}
            </a>
          ))}
        </div>
      )}
    </>
  );
}
export async function AssignmentForm({ row }: { row: RecordRow }) {
  if ((await current())?.role !== "admin") return null;
  const { all } = await store(),
    tr = await getText(),
    agents = await all<{ id: string; email: string }>(
      "SELECT id,email FROM principals WHERE role IN ('agent','admin') ORDER BY email",
    );
  return (
    <form action={delegate}>
      <input type="hidden" name="ref" value={row.reference} />
      <label>
        {tr("Consultant")}
        <select required name="consultant" defaultValue={row.consultant || ""}>
          <option value="">—</option>
          {agents.map((a) => (
            <option value={a.id} key={a.id}>
              {a.email}
            </option>
          ))}
        </select>
      </label>
      <button>{tr("Assign consultant")}</button>
    </form>
  );
}
export async function Journey({
  row,
  team,
}: {
  row: RecordRow;
  team: boolean;
}) {
  const { sql, all } = await store(),
    tr = await getText(),
    u = await current();
  if (!u || (team ? !["admin", "agent"].includes(u.role) : u.id !== row.uid))
    return null;
  const ref = row.reference;
  const zone =
    (await sql(
      "SELECT zone FROM traveller_profiles WHERE uid=?",
      u.id,
    ).first<string>("zone")) || "Africa/Nairobi";
  const events = await all<{ label: string; created: string }>(
    "SELECT label,created FROM timeline WHERE ref=? ORDER BY id",
    ref,
  );
  const channel = team
    ? await sql(
        "SELECT source,campaign,region FROM channel_tags WHERE ref=?",
        ref,
      ).first<{ source: string; campaign: string; region: string }>()
    : null;
  const scheduled = ["confirmed", "completed"].includes(row.status);
  const d = scheduled
    ? await sql("SELECT * FROM dispatch WHERE ref=?", ref).first<Assignment>()
    : null;
  const saved =
    !team && scheduled
      ? JSON.parse(
          (await sql(
            "SELECT items FROM trip_checklist WHERE ref=?",
            ref,
          ).first<string>("items")) || "[]",
        )
      : [];
  return (
    <>
      {channel && (
        <p>
          {tr("Source")} · {channel.source} {channel.campaign} {channel.region}
        </p>
      )}
      <h4>
        {tr("Activity")} · {zone}
      </h4>
      <ol className="steps">
        {events.map((event, i) => (
          <li key={i}>
            {tr(statusLabels[event.label] || event.label)}
            <small>
              {new Date(event.created.replace(" ", "T") + "Z").toLocaleString(
                "sv-SE",
                { timeZone: zone },
              )}
            </small>
          </li>
        ))}
      </ol>
      {scheduled && (
        <>
          <h4>{tr("Travel briefing")}</h4>
          {d ? (
            <>
              {Object.entries(briefing).map(([k, label]) => (
                <p key={k}>
                  <b>{tr(label)}</b> · {d[k as keyof Assignment]}
                </p>
              ))}
            </>
          ) : (
            <p>{tr("Your team has not assigned travel logistics yet.")}</p>
          )}
          {!team && (
            <a
              className="underline"
              href={"/account/brief/" + encodeURIComponent(ref)}
            >
              {tr("Download offline trip summary")} ↓
            </a>
          )}
          {!team && row.status === "confirmed" && (
            <form className="checklist" action={checklist}>
              <input type="hidden" name="ref" value={ref} />
              <h4>{tr("Before departure")}</h4>
              {checks.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    name="check"
                    defaultChecked={saved.includes(k)}
                    value={k}
                  />{" "}
                  {tr(k)}
                </label>
              ))}
              <button>{tr("Save checklist")}</button>
            </form>
          )}
        </>
      )}
    </>
  );
}
