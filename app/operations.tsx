import { getText } from "./locale";
import { store, money, key, today, requireUser, enabled } from "./store";
import { roles, briefing, type Assignment, costCategories } from "./desk";
import {
  teamAction,
  dispatchTrip,
  recordCost,
  handleCase,
} from "./desk-actions";
import { report, range } from "./report";

type Params = Record<string, string>;
export async function Governance() {
  await requireUser(["admin"]);
  const tr = await getText(),
    { all } = await store();
  const people = await all<{
    id: string;
    email: string;
    role: string;
    duty: string;
    expired: number;
  }>(
    "SELECT p.id,p.email,p.role,g.duty,(g.expires<=unixepoch()) expired FROM principals p LEFT JOIN staff_grants g ON g.uid=p.id WHERE p.role!='traveller' OR g.uid IS NOT NULL ORDER BY p.email",
  );
  const pending = await all<{ id: string; email: string; created: string }>(
    "SELECT r.id,u.email,r.created FROM privacy_requests r JOIN users u ON u.id=r.uid WHERE reviewed IS NULL ORDER BY r.created",
  );
  return (
    <div className="columns">
      <section className="panel">
        <h3>{tr("Review staff access")}</h3>
        <p>
          {tr(
            "Invite an existing verified account after MFA setup. Invitations expire in 48 hours and appear under Profile.",
          )}
        </p>
        <form action={teamAction}>
          <label>
            {tr("Staff email")}
            <input type="email" name="inviteEmail" required />
          </label>
          <label>
            {tr("Role")}
            <select name="duty">
              {roles.map((r) => (
                <option value={r} key={r}>
                  {tr(r)}
                </option>
              ))}
            </select>
          </label>
          <button name="intent" value="invite">
            {tr("Invite staff")}
          </button>
        </form>
        {people.map((p) => (
          <form key={p.id} action={teamAction} className="desk-row">
            <div>
              {p.email}
              <small>
                {tr(p.duty || p.role)}{" "}
                {p.role === "traveller" &&
                  " · " + tr(p.expired ? "Expired" : "Pending")}
              </small>
            </div>
            <input type="hidden" name="uid" value={p.id} />
            {p.role !== "admin" && (
              <button name="intent" value="remove">
                {tr("Remove access")}
              </button>
            )}
          </form>
        ))}
      </section>
      <section className="panel">
        <h3>
          {tr("Privacy requests")} · {pending.length}
        </h3>
        {pending.map((p) => (
          <form key={p.id} action={teamAction}>
            <b>{p.email}</b>
            <small>{p.created} UTC</small>
            <input type="hidden" name="uid" value={p.id} />
            <label>
              {tr("Review outcome visible to traveller")}
              <textarea name="outcome" minLength={5} maxLength={400} required />
            </label>
            <button name="intent" value="review">
              {tr("Record review")}
            </button>
          </form>
        ))}
      </section>
    </div>
  );
}
export async function Dispatch({ p }: { p: Params }) {
  const user = await requireUser(["admin", "operations"]),
    { all, sql } = await store(),
    tr = await getText();
  const day = /^\d{4}-\d\d-\d\d$/.test(p.day) ? p.day : "";
  const rows = await all<{
    ref: string;
    start: string;
    finish: string;
    trip: string;
    party: number;
    lead: string;
    contact: string;
  }>(
    "SELECT w.ref,w.start,w.finish,w.trip,w.party,json_extract(e.request,'$.name') lead,json_extract(e.request,'$.contact') contact FROM confirmed_work w JOIN enquiries e ON e.reference=w.ref WHERE w.status='confirmed' AND (?='' OR ? BETWEEN w.start AND w.finish) ORDER BY w.start",
    day,
    day,
  );
  return (
    <section>
      <h3>
        {tr("Departure manifest")} · {rows.length}
      </h3>
      <form className="desk-tools">
        <input type="hidden" name="tab" value="operations" />
        <label>
          {tr("Travel date")} · EAT
          <input name="day" type="date" defaultValue={day} />
        </label>
        <button>{tr("Filter")}</button>
        <a href="/admin?tab=operations">{tr("All dates")}</a>
      </form>
      {!rows.length && <p>{tr("No confirmed departures")}</p>}
      {await Promise.all(
        rows.map(async (r) => {
          const d = await sql(
            "SELECT * FROM dispatch WHERE ref=?",
            r.ref,
          ).first<Assignment>();
          const notes = await all<{
            category: string;
            detail: string;
            created: string;
          }>(
            "SELECT category,detail,created FROM operation_notes WHERE ref=? ORDER BY id DESC",
            r.ref,
          );
          return (
            <details className="panel" key={r.ref}>
              <summary>
                <b>
                  {r.start} — {r.finish} · {r.trip}
                </b>{" "}
                · {r.ref} · {tr("Travellers")} {r.party} ·{" "}
                {tr(d ? "Assigned" : "Needs assignment")}
              </summary>
              <p>
                {r.lead} · {r.contact}
              </p>
              <div className="columns">
                <form action={dispatchTrip}>
                  <h4>{tr("Visible to the traveller")}</h4>
                  <input type="hidden" name="ref" value={r.ref} />
                  {Object.entries(briefing).map(([k, label]) => (
                    <label key={k}>
                      {tr(label)}
                      <input
                        name={k}
                        required
                        maxLength={300}
                        defaultValue={d?.[k as keyof Assignment]}
                      />
                    </label>
                  ))}
                  <label>
                    {tr("Vehicle seats")}
                    <input
                      name="seats"
                      type="number"
                      min={r.party}
                      max={500}
                      required
                      defaultValue={d?.seats}
                    />
                  </label>
                  <label>
                    <input name="verified" type="checkbox" required />{" "}
                    {tr(
                      "I verified maintenance, capacity, supplier and team availability.",
                    )}
                  </label>
                  <button name="intent" value="assign">
                    {tr("Save assignment")}
                  </button>
                </form>
                <form action={dispatchTrip}>
                  <h4>{tr("Private operations log")}</h4>
                  <input type="hidden" name="ref" value={r.ref} />
                  <label>
                    {tr("Category")}
                    <select name="category">
                      {["Incident", "Supplier", "Access needs"].map((k) => (
                        <option value={k} key={k}>
                          {tr(k)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {tr("Record only necessary details with permission.")}
                    <textarea
                      name="detail"
                      required
                      minLength={3}
                      maxLength={800}
                    />
                  </label>
                  <button name="intent" value="note">
                    {tr("Add note")}
                  </button>
                  {notes.map((n, i) => (
                    <div key={i}>
                      <small>
                        {n.created} UTC · {tr(n.category)}
                      </small>
                      <p>{n.detail}</p>
                    </div>
                  ))}
                </form>
              </div>
            </details>
          );
        }),
      )}
      {user.role === "admin" && (
        <a href="/admin?tab=dates">{tr("Departure dates")}</a>
      )}
    </section>
  );
}
export async function Cases() {
  const u = await requireUser(["admin", "support"]),
    tr = await getText(),
    { all } = await store();
  if (!(await enabled("inbox"))) return <p>{tr("Inbox disabled")}</p>;
  const rows = await all<{
    id: number;
    ref: string;
    handler: string;
    category: string;
    body: string;
    created: string;
  }>(
    "SELECT c.id,c.ref,c.handler,c.created,c.category,m.body FROM service_cases c JOIN messages m ON c.message_id=m.id WHERE c.closed IS NULL AND (c.handler IS NULL OR c.handler=?) ORDER BY c.created",
    u.id,
  );
  return (
    <section>
      <h3>
        {tr("Open cases")} · {rows.length}
      </h3>
      {rows.map((c) => (
        <form key={c.id} className="panel" action={handleCase}>
          <b>
            {c.ref} ·{" "}
            {tr(c.category === "change" ? "Change requested" : "Complaint")}
          </b>
          <small>{c.created} UTC</small>
          <input type="hidden" name="case" value={c.id} />
          {!c.handler ? (
            <button name="intent" value="take">
              {tr("Assign to me")}
            </button>
          ) : (
            <>
              <p>{c.body}</p>
              <label>
                {tr("Reply")}
                <textarea
                  name="reply"
                  required
                  minLength={3}
                  maxLength={1000}
                />
              </label>
              <label>
                <input name="resolve" type="checkbox" />{" "}
                {tr("Close with this resolution")}
              </label>
              <button name="intent" value="reply">
                {tr("Send message")}
              </button>
            </>
          )}
        </form>
      ))}
    </section>
  );
}
async function DateFilter({ p, tab }: { p: Params; tab: string }) {
  const tr = await getText();
  return (
    <form className="desk-tools">
      <input type="hidden" name="tab" value={tab} />
      {[
        "from",
        "to",
        ...(tab === "reports"
          ? ["trip", "region", "source", "campaign", "consultant"]
          : []),
      ].map((k) => (
        <label key={k}>
          {tr(k)}
          <input
            type={k === "from" || k === "to" ? "date" : "text"}
            name={k}
            defaultValue={p[k]}
            maxLength={140}
          />
        </label>
      ))}
      <button>{tr("Filter")}</button>
      <a href={"/admin?tab=" + tab}>{tr("Clear")}</a>
    </form>
  );
}
export async function Finance({ p }: { p: Params }) {
  await requireUser(["admin", "finance"]);
  const { all } = await store(),
    tr = await getText();
  const rows = await all<{
    ref: string;
    start: string;
    total: number;
    costs: number;
    entries: number;
  }>(
    "SELECT * FROM cost_report WHERE start BETWEEN ? AND ? ORDER BY start",
    ...range(p),
  );
  const value = rows.reduce((s, r) => s + r.total, 0),
    costs = rows.reduce((s, r) => s + r.costs, 0);
  return (
    <section>
      <h3>{tr("Booked value by trip start")}</h3>
      <DateFilter p={p} tab="finance" />
      <div className="columns">
        <div className="panel">
          {tr("Contract value")}
          <h3>{money(value)}</h3>
        </div>
        <div className="panel">
          {tr("Recorded expenses")}
          <h3>{money(costs)}</h3>
        </div>
      </div>
      <p>
        {tr(
          "Confirmed and completed contracts only. Payment reconciliation is unavailable.",
        )}
      </p>
      {!rows.length && <p>{tr("No confirmed departures")}</p>}
      <a
        className="underline"
        href={
          "/admin/export?" +
          new URLSearchParams({ from: p.from || "", to: p.to || "" })
        }
      >
        {tr("Download cost report")} · CSV
      </a>
      {rows.map((r) => (
        <details key={r.ref} className="panel">
          <summary>
            {r.start} · {r.ref} · {money(r.total)}
          </summary>
          <p>
            {tr("Recorded expenses")} · {money(r.costs)}
          </p>
          {r.entries > 0 && (
            <p>
              {tr("Estimated margin before unrecorded costs")} ·{" "}
              {money(r.total - r.costs)}
            </p>
          )}

          <form action={recordCost}>
            <input type="hidden" name="entry" value={key()} />
            <input type="hidden" name="ref" value={r.ref} />
            <label>
              {tr("Category")}
              <select name="costType">
                {costCategories.map((c) => (
                  <option key={c} value={c}>
                    {tr(c)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("Amount")} · KES
              <input
                type="number"
                step="0.01"
                min="0.01"
                name="amount"
                required
              />
            </label>
            <label>
              <input required type="checkbox" name="verified" />{" "}
              {tr("I checked this expense against the source document.")}
            </label>
            <button>{tr("Record expense")}</button>
          </form>
        </details>
      ))}
    </section>
  );
}
export async function Metrics() {
  await requireUser(["admin", "agent"]);
  const { sql } = await store(),
    tr = await getText();
  const counts = await sql(
    "SELECT (SELECT count(*) FROM enquiries WHERE status='confirmed') booked,(SELECT count(*) FROM service_cases WHERE closed IS NULL) cases,(SELECT count(*) FROM enquiries WHERE status NOT IN ('cancelled','completed','resolved') AND follow_up<=?) due,(SELECT count(*) FROM pipeline WHERE status='quoted' AND approved IS NOT NULL) accepted",
    today(),
  ).first<Record<string, number>>();
  return (
    <div className="desk-stats">
      {Object.entries({
        booked: "Reservation confirmed",
        cases: "Open cases",
        due: "Follow-ups due",
        accepted: "Approved proposals",
      }).map(([k, v]) => (
        <a
          key={k}
          href={
            "/admin?tab=requests&status=" + (k === "booked" ? "confirmed" : k)
          }
        >
          <strong>{counts?.[k] || 0}</strong>
          {tr(v)}
        </a>
      ))}
    </div>
  );
}
export async function Insights({ p }: { p: Params }) {
  const tr = await getText(),
    data = await report(p);
  return (
    <>
      <h3>{tr("Conversion by enquiry date")}</h3>
      <DateFilter p={p} tab="reports" />
      <p>
        {tr(
          "Safari enquiries only. Each reference counts once. Bookings include later cancellations.",
        )}
      </p>
      <div className="desk-stats">
        {Object.entries({
          "Total enquiries": data.n,
          "Written proposals": data.offered,
          Bookings: data.won,
          "Repeat customers": data.repeat,
        }).map(([k, n]) => (
          <div key={k}>
            <strong>{n}</strong>
            {tr(k)}
          </div>
        ))}
      </div>
      <p>
        {tr("Enquiries to proposals")} ·{" "}
        {data.n ? Math.round((data.offered * 100) / data.n) + "%" : "—"} ·{" "}
        {tr("Proposals to bookings")} ·{" "}
        {data.offered
          ? Math.round((data.converted * 100) / data.offered) + "%"
          : "—"}
      </p>
      <p>
        {tr("Average hours to first staff message")} ·{" "}
        {data.hours === null ? "—" : data.hours.toFixed(1)} ({data.replied})
      </p>
      <p>
        {tr("Cancelled")} · {data.lost}
      </p>
      <small>
        {tr(
          "Repeat customers have multiple booked references in this selection.",
        )}
      </small>
    </>
  );
}
