import { getText, locale } from "./locale";
import { logout } from "./sign-in";
import { store, enabled, now, RecordRow, User, money } from "./store";
import { manage, message } from "./work";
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
  const code = await locale(),
    format = code === "fr" ? "fr-FR" : code === "sw" ? "sw-KE" : "en-KE";
  const [messages, quotes, files, hold] = await Promise.all([
    all<{ body: string; author: string; created: string }>(
      "SELECT * FROM messages WHERE ref=? ORDER BY id",
      ref,
    ),
    all<{ items: string; total: number; expires: number }>(
      "SELECT * FROM quotes WHERE ref=? ORDER BY rowid DESC LIMIT 1",
      ref,
    ),
    all<{ id: string }>("SELECT id FROM invoices WHERE ref=?", ref),
    sql(
      "SELECT * FROM holds JOIN departures ON departure=id WHERE ref=?",
      ref,
    ).first<{ day: string; seats: number; expires: number; state: string }>(),
  ]);
  return (
    <details className="panel ticket">
      <summary>
        <span className="pill">
          {tr(
            row.status === "held" && hold && hold.expires <= now()
              ? "expired"
              : row.status,
          )}
        </span>
        <strong>{tr(d.trip)}</strong> · {team ? d.name : tr(d.party)}{" "}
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
          <h3>{tr("Trip details")}</h3>
          {Object.entries(d)
            .filter(([k]) => k !== "reviewedPrice")
            .map(([k, v]) =>
              v ? (
                <p key={k}>
                  <b className="capitalize">{tr(k)}</b> ·{" "}
                  {["trip", "month", "party", "preference", "consent"].includes(
                    k,
                  )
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
              <button name="action" value="invoice">
                {tr("Create invoice")}
              </button>
              <hr />
              <p>{tr("Status")}</p>
              {["reviewing", "confirmed", "completed", "cancelled"].map((a) => (
                <button key={a} name="action" value={a}>
                  {tr(a)}
                </button>
              ))}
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
          <h3>{tr("Messages & changes")}</h3>
          {!row.uid || !(await enabled("inbox")) ? (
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
