import { Journey, AssignmentForm } from "./my-trips";
import { QuoteEditor, QuotePanel } from "./quote-view";
import type { Quote } from "./quotation";
import { Invite } from "./reviews";
import { leadActions } from "./lead";
import { getText, locale } from "./locale";
import { logout } from "./sign-in";
import { store, enabled, now, RecordRow, User } from "./store";
import { today } from "./store";
import { currentStatus, statusLabels } from "./enquiry";
import { manage, message, personal } from "./work";
export async function Shell({
  user,
  admin = false,
  tab,
  notice,
  children,
}: {
  user: User;
  admin?: boolean;
  tab: string;
  notice?: string;
  children: React.ReactNode;
}) {
  const tr = await getText();
  const links = admin
    ? [
        ...(["admin", "agent", "editor"].includes(user.role)
          ? ["overview"]
          : []),
        ...(["admin", "agent"].includes(user.role)
          ? ["requests", ...((await enabled("reports")) ? ["reports"] : [])]
          : []),
        ...(["admin", "editor"].includes(user.role)
          ? ["content", "media", "dates"]
          : []),
        ...["operations", "support", "finance"].filter(
          (d) => user.role === "admin" || user.role === d,
        ),
        ...(user.role === "admin" ? ["team", "settings", "audit"] : []),
      ]
    : [
        "trips",
        "saved",
        ...((await enabled("planner")) ? ["itinerary"] : []),
        "referrals",
        "profile",
      ];
  return (
    <section className="portal wrap block">
      <div className="kicker">
        {admin ? tr("Team workspace") : tr("My Raffs")}
      </div>
      <div className="split">
        <h2>{admin ? tr("Safari operations") : tr("My journeys")}</h2>
        <form action={logout}>
          <small>{user.email}</small> <button>{tr("Sign out")}</button>
        </form>
      </div>
      <div className="tabs">
        {links.map((l) => (
          <a
            key={l}
            aria-current={l === tab ? "page" : undefined}
            href={
              l === "referrals"
                ? "/referrals"
                : (admin ? "/admin" : "/account") + "?tab=" + l
            }
          >
            {tr(l)}
          </a>
        ))}
        {user.role !== "traveller" && (
          <a href={admin ? "/account" : "/admin"}>
            {admin ? tr("My account") : tr("Admin")}
          </a>
        )}
      </div>
      {notice && (
        <p role="status" className="notice">
          {tr(notice)}
        </p>
      )}
      {children}
    </section>
  );
}
export async function Ticket({
  row,
  team = false,
}: {
  row: RecordRow;
  team?: boolean;
}) {
  const tr = await getText();
  const { sql, all } = await store(),
    ref = row.reference,
    d = JSON.parse(row.request);
  const cases = await all<{
    id: number;
    category: string;
    closed: string | null;
    message_id: number;
    resolution: string | null;
  }>(
    "SELECT id,category,closed,message_id,resolution FROM service_cases WHERE ref=?",
    ref,
  );
  const outcome = team
    ? await sql("SELECT reason FROM lead_outcomes WHERE ref=?", ref).first<{
        reason: string;
      }>()
    : null;
  const general = d.source === "General enquiry";
  const actions = leadActions(row.status, general);
  const code = await locale(),
    format = code === "fr" ? "fr-FR" : code === "sw" ? "sw-KE" : "en-KE";
  const [messages, quotes, files, hold] = await Promise.all([
    all<{
      id: number;
      body: string;
      sender: "staff" | "traveller" | null;
      created: string;
    }>(
      "SELECT id,body,sender,created FROM messages WHERE ref=? ORDER BY id",
      ref,
    ),
    all<Quote>(
      "SELECT * FROM quote_history WHERE ref=? ORDER BY version DESC",
      ref,
    ),
    all<{ id: string }>("SELECT id FROM invoices WHERE ref=?", ref),
    sql(
      "SELECT * FROM holds JOIN departures ON departure=id WHERE ref=?",
      ref,
    ).first<{ day: string; seats: number; expires: number; state: string }>(),
  ]);
  const ongoing =
    row.status === "confirmed" &&
    quotes[0]?.document &&
    JSON.parse(quotes[0].document).start <= today() &&
    row.travel_end &&
    row.travel_end >= today();
  const status = currentStatus(
    row.status,
    hold?.state ?? null,
    hold?.expires ?? null,
    now(),
  ).status;
  const valid =
    quotes[0]?.expires > now() &&
    (!hold || (hold.state === "held" && hold.expires > now()));
  return (
    <details className="panel ticket">
      <summary>
        <span className="pill">{tr(statusLabels[status] || status)}</span>
        <strong>{tr(general ? d.source : d.trip)}</strong> ·{" "}
        {team ? d.name : tr(d.party || "Contact Us")}{" "}
        <small>
          {cases.some((c) => !c.closed) && tr("Open cases") + " · "}
          {ref} ·{" "}
          {new Date(row.created.replace(" ", "T") + "Z").toLocaleDateString(
            format,
            { timeZone: "Africa/Nairobi" },
          )}
        </small>
      </summary>
      <div className="columns">
        <div>
          {ongoing && <strong>{tr("In progress")}</strong>}
          <h3>{tr(general ? "General enquiry" : "Trip details")}</h3>
          {outcome && (
            <p>
              {tr("Internal cancellation or supplier unavailability reason")} ·{" "}
              {outcome.reason}
            </p>
          )}
          <Journey row={row} team={team} />
          {team && actions.length > 0 && <AssignmentForm row={row} />}
          {team && row.consultant_email && (
            <p>
              {tr("Consultant")} · {row.consultant_email}
            </p>
          )}
          {Object.entries(d)
            .filter(
              ([k]) =>
                !["reviewedPrice", "departure"].includes(k) &&
                (!general || k !== "trip"),
            )
            .map(([k, v]) =>
              v ? (
                <p key={k}>
                  <b className="capitalize">
                    {tr(k === "endDate" ? "Trip end date" : k)}
                  </b>{" "}
                  ·{" "}
                  {[
                    "trip",
                    "source",
                    "style",
                    "basis",
                    "accommodation",
                    "month",
                    "party",
                    "preference",
                    "consent",
                  ].includes(k)
                    ? tr(String(v))
                    : String(v)}
                </p>
              ) : null,
            )}
          {hold && (
            <p>
              {hold.day} · {hold.seats} {tr("seats ·")}{" "}
              {tr(
                hold.state === "held" && hold.expires < now()
                  ? "expired"
                  : hold.state,
              )}
            </p>
          )}
          {quotes[0] && (
            <QuotePanel
              q={quotes[0]}
              team={team}
              active={actions.includes("confirmed")}
              valid={valid}
            />
          )}
          {quotes.length > 1 && (
            <details>
              <summary>
                {tr("Previous versions")} ({quotes.length - 1})
              </summary>
              {quotes.slice(1).map((q) => (
                <QuotePanel
                  key={q.id}
                  history
                  q={q}
                  team={team}
                  active={false}
                  valid={false}
                />
              ))}
            </details>
          )}
          {!team &&
            files.map((file, i) => (
              <p key={file.id}>
                <a href={"/files/" + file.id}>
                  {tr("Download invoice")} {i + 1} ↓
                </a>
              </p>
            ))}
        </div>
        <div>
          {team && (
            <form action={manage}>
              <input type="hidden" name="ref" value={ref} />
              {!row.consultant && actions.length > 0 && (
                <button name="action" value="take">
                  {tr("Assign to me")}
                </button>
              )}
              {!general &&
                row.uid &&
                quotes.length > 0 &&
                !quotes[0].outcome &&
                (valid || row.status === "confirmed") &&
                actions.length > 0 && (
                  <button name="action" value="invoice">
                    {tr("Create invoice")}
                  </button>
                )}
              {actions.length > 0 && <p>{tr("Status")}</p>}
              {actions
                .filter(
                  (a) => !["confirmed", "completed", "cancelled"].includes(a),
                )
                .map((a) => (
                  <button key={a} name="action" value={a}>
                    {tr(a)}
                  </button>
                ))}
            </form>
          )}
          {team && actions.includes("cancelled") && row.consultant && (
            <details className="translations">
              <summary>{tr("Cancel request")}</summary>
              <form action={manage}>
                <input type="hidden" name="ref" value={ref} />
                <label>
                  {tr(
                    "Internal cancellation or supplier unavailability reason",
                  )}
                  <textarea
                    name="lostReason"
                    required
                    minLength={3}
                    maxLength={500}
                  />
                </label>
                <button name="action" value="cancelled">
                  {tr("Cancel request")}
                </button>
              </form>
            </details>
          )}
          {team &&
            row.consultant &&
            !general &&
            actions.length > 0 &&
            row.status !== "confirmed" &&
            status !== "expired" && (
              <QuoteEditor reference={ref} request={d} latest={quotes[0]} />
            )}
          {team &&
            row.consultant &&
            ((actions.includes("confirmed") &&
              valid &&
              !!quotes[0]?.approved &&
              !!quotes[0]?.started) ||
              (actions.includes("completed") &&
                row.travel_end &&
                row.travel_end <= today())) && (
              <form action={manage}>
                <input type="hidden" name="ref" value={ref} />
                {row.status !== "confirmed" && (
                  <>
                    <input type="hidden" name="quote_id" value={quotes[0].id} />
                    <label>
                      {tr("Supplier confirmation reference")}
                      <input
                        name="supplier_reference"
                        required
                        minLength={3}
                        maxLength={120}
                      />
                    </label>
                    <label>
                      {tr("Trip end date")}
                      <input
                        type="date"
                        name="travel_end"
                        defaultValue={
                          quotes[0]?.document
                            ? JSON.parse(quotes[0].document).finish
                            : ""
                        }
                        min={d.date > today() ? d.date : today()}
                        required
                      />
                    </label>
                  </>
                )}
                <label>
                  <input type="checkbox" required name="verified" value="yes" />{" "}
                  {tr(
                    row.status === "confirmed"
                      ? "I verified that the trip has ended."
                      : "I verified availability with the supplier.",
                  )}
                </label>
                <button
                  name="action"
                  value={row.status === "confirmed" ? "completed" : "confirmed"}
                >
                  {tr(
                    row.status === "confirmed"
                      ? "Complete trip"
                      : "Confirm reservation",
                  )}
                </button>
              </form>
            )}
          {team && (
            <form action={manage}>
              <input type="hidden" name="ref" value={ref} />
              <label>
                {tr("Follow-up date")}
                <input
                  type="date"
                  name="date"
                  defaultValue={row.follow_up || ""}
                />
              </label>
              <label>
                {tr("Private staff note")}
                <textarea
                  name="memo"
                  maxLength={1200}
                  defaultValue={row.staff_note}
                />
              </label>
              <button name="action" value="followup">
                {tr("Save changes")}
              </button>
            </form>
          )}
          {!team && row.status === "completed" && <Invite reference={ref} />}
          <h3>{tr("Messages & changes")}</h3>
          {(!row.uid && !(team && d.contact?.includes("@"))) ||
          !(await enabled("inbox")) ? (
            <p>
              {tr("Please use the phone numbers below to discuss changes.")}
            </p>
          ) : (
            <>
              {cases.map((c) => (
                <div key={c.id} className="notice">
                  <strong>
                    {tr(
                      c.category === "change"
                        ? "Change requested"
                        : "Complaint",
                    )}{" "}
                    · {tr(c.closed ? "Resolved" : "Open")}
                  </strong>
                  <p>{messages.find((m) => m.id === c.message_id)?.body}</p>
                  {c.resolution && (
                    <p>
                      {tr("Resolution")} · {c.resolution}
                    </p>
                  )}
                  {team && !c.closed && (
                    <form action={manage}>
                      <input type="hidden" name="ref" value={ref} />
                      <input type="hidden" name="case" value={c.id} />
                      <button name="action" value="closeCase">
                        {tr("Close after replying")}
                      </button>
                    </form>
                  )}
                </div>
              ))}
              {messages.map((m, i) => (
                <p key={i}>
                  <b>
                    {m.sender === "staff"
                      ? "Raffs"
                      : m.sender === "traveller"
                        ? tr("Traveller")
                        : tr("Previous message")}
                  </b>{" "}
                  · {m.body}
                </p>
              ))}
              {!row.uid && (
                <p>
                  {tr(
                    "Replies become visible when the guest links this enquiry.",
                  )}
                </p>
              )}
              <form action={message}>
                <input type="hidden" name="ref" value={ref} />
                {!team && (
                  <label>
                    {tr("Message type")}
                    <select name="category">
                      <option value="message">{tr("Message")}</option>
                      <option value="change">{tr("Change requested")}</option>
                      <option value="complaint">{tr("Complaint")}</option>
                    </select>
                  </label>
                )}
                {!team && (
                  <label>
                    {tr("Request topic")}
                    <select name="topic">
                      {[
                        "General",
                        "Reschedule",
                        "Cancellation",
                        "Accessibility",
                        "Dietary needs",
                        "Traveller details",
                        "Quote revision",
                      ].map((t) => (
                        <option key={t} value={t}>
                          {tr(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <input type="hidden" name="team" value={team ? "yes" : "no"} />
                <label>
                  {team ? tr("Reply") : tr("Message or request a change")}
                  <textarea required name="body" maxLength={1600} />
                </label>
                <button className="btn">{tr("Send message")}</button>
              </form>
            </>
          )}
        </div>
      </div>
    </details>
  );
}
