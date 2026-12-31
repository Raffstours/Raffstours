import { Invite } from "./reviews";
import { leadActions } from "./lead";
import { getText, locale } from "./locale";
import { logout } from "./sign-in";
import { store, enabled, now, RecordRow, User, money } from "./store";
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
        "overview",
        ...(["admin", "agent"].includes(user.role)
          ? ["requests", ...((await enabled("reports")) ? ["reports"] : [])]
          : []),
        ...(["admin", "editor"].includes(user.role)
          ? ["content", "media", "dates"]
          : []),
        ...(user.role === "admin" ? ["settings", "audit"] : []),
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
  const general = d.source === "General enquiry";
  const actions = leadActions(row.status, general);
  const code = await locale(),
    format = code === "fr" ? "fr-FR" : code === "sw" ? "sw-KE" : "en-KE";
  const [messages, quotes, files, hold] = await Promise.all([
    all<{ body: string; author: string; created: string }>(
      "SELECT * FROM messages WHERE ref=? ORDER BY id",
      ref,
    ),
    all<{
      id: string;
      approved: number;
      items: string;
      total: number;
      expires: number;
    }>(
      "SELECT id,items,total,expires,EXISTS(SELECT 1 FROM quote_approvals WHERE quote_id=quotes.id) AS approved FROM quotes WHERE ref=? ORDER BY rowid DESC LIMIT 1",
      ref,
    ),
    all<{ id: string }>("SELECT id FROM invoices WHERE ref=?", ref),
    sql(
      "SELECT * FROM holds JOIN departures ON departure=id WHERE ref=?",
      ref,
    ).first<{ day: string; seats: number; expires: number; state: string }>(),
  ]);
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
          {ref} ·{" "}
          {new Date(row.created.replace(" ", "T") + "Z").toLocaleDateString(
            format,
            { timeZone: "Africa/Nairobi" },
          )}
        </small>
      </summary>
      <div className="columns">
        <div>
          <h3>{tr(general ? "General enquiry" : "Trip details")}</h3>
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
          {quotes.map((q) => (
            <div className="notice" key={q.expires}>
              {JSON.parse(q.items).map(
                (item: { label: string; amount: number }, i: number) => (
                  <p key={i}>
                    {item.label.replace(
                      "travellers × KES",
                      tr("travellers × KES"),
                    )}{" "}
                    · {money(item.amount)}
                  </p>
                ),
              )}
              <strong>
                {tr("Quoted total")} {money(q.total)}
              </strong>
              <p>
                {tr("Valid until")}{" "}
                {new Date(q.expires * 1000).toLocaleString(format, {
                  timeZone: "Africa/Nairobi",
                })}{" "}
                {tr("EAT")}
              </p>
              <small>{tr("Payment collection is offline.")}</small>
              {q.approved ? (
                <p>{tr("Quote approved")}</p>
              ) : !team && valid && actions.includes("confirmed") ? (
                <form action={personal}>
                  <input type="hidden" name="value" value={q.id} />
                  <label>
                    <input
                      required
                      type="checkbox"
                      name="approval"
                      value="yes"
                    />{" "}
                    {tr(
                      "I approve this quote for availability checks. This does not confirm a booking.",
                    )}
                  </label>
                  <button name="action" value="approve">
                    {tr("Approve quote")}
                  </button>
                </form>
              ) : null}
            </div>
          ))}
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
                actions.length > 0 &&
                row.status !== "confirmed" &&
                status !== "expired" && (
                  <>
                    <label>
                      {tr("Quote items in KES, one per line")}
                      <textarea
                        name="items"
                        placeholder={tr("Description | amount")}
                      />
                    </label>
                    <button name="action" value="quote">
                      {tr("Issue quote")}
                    </button>
                  </>
                )}
              {!general &&
                row.uid &&
                quotes.length > 0 &&
                actions.length > 0 && (
                  <button name="action" value="invoice">
                    {tr("Create invoice")}
                  </button>
                )}
              {actions.length > 0 && <p>{tr("Status")}</p>}
              {actions
                .filter((a) => !["confirmed", "completed"].includes(a))
                .map((a) => (
                  <button key={a} name="action" value={a}>
                    {tr(a)}
                  </button>
                ))}
            </form>
          )}
          {team &&
            row.consultant &&
            ((actions.includes("confirmed") &&
              valid &&
              !!quotes[0]?.approved) ||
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
              {messages.map((m, i) => (
                <p key={i}>
                  <b>{m.author === row.uid ? tr("Traveller") : "Raffs"}</b> ·{" "}
                  {m.body}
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
