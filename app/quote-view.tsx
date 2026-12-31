import { getText } from "./locale";
import { money, store, today, now } from "./store";
import { manage, personal } from "./work";
import { scope, type Terms, type Draft, type Quote } from "./quotation";
import { PrintTrip } from "./shortlist";

export async function QuoteEditor({
  reference,
  request,
  latest,
}: {
  reference: string;
  request: Draft;
  latest?: Quote;
}) {
  const tr = await getText(),
    { sql } = await store();
  const row = await sql(
    "SELECT body FROM quote_drafts WHERE ref=?",
    reference,
  ).first<{ body: string }>();
  const doc: Terms | null = latest?.document
    ? JSON.parse(latest.document)
    : null;
  const data: Draft = row
    ? JSON.parse(row.body)
    : {
        ...doc?.scope,
        start: doc?.start || request.date,
        finish: doc?.finish || request.endDate,
        deposit: doc ? (doc.deposit / 100).toFixed(2) : "",
        depositBy: doc?.depositBy,
        balanceBy: doc?.balanceBy,
        daysValid: "7",
        items: latest
          ? JSON.parse(latest.items)
              .map(
                (i: { label: string; amount: number }) =>
                  i.label + " | " + (i.amount / 100).toFixed(2),
              )
              .join("\n")
          : "",
      };
  return (
    <form action={manage} className="quote-editor">
      <input type="hidden" name="ref" value={reference} />
      <input type="hidden" name="previous" value={latest?.id || ""} />
      <h3>
        {tr(latest ? "Revise quote" : "Prepare quote")} · v
        {(latest?.version || 0) + 1}
      </h3>
      {row && <small>{tr("Private draft saved")}</small>}
      <p>
        {tr(
          "Write for the traveller. Include every mandatory cost and list optional extras separately.",
        )}
      </p>
      {Object.entries({ start: "Start date", finish: "Trip end date" }).map(
        ([key, label]) => (
          <label key={key}>
            {tr(label)}
            <input
              required
              type="date"
              name={key}
              min={today()}
              defaultValue={data[key]}
            />
          </label>
        ),
      )}
      {Object.entries(scope).map(([key, label]) => (
        <label key={key}>
          {tr(label)}
          <textarea
            required
            maxLength={2000}
            rows={key === "route" ? 4 : 2}
            name={key}
            defaultValue={data[key]}
          />
        </label>
      ))}
      <label>
        {tr("Quote items in KES, one per line")}
        <textarea
          required
          name="items"
          rows={4}
          maxLength={10000}
          defaultValue={data.items}
          placeholder={tr("Description | amount")}
        />
      </label>
      <label>
        {tr("Deposit")} · KES
        <input
          name="deposit"
          required
          type="number"
          min="0"
          step="0.01"
          defaultValue={data.deposit}
        />
      </label>
      <small>
        {tr(
          "Set a due date for each non-zero amount, no later than departure.",
        )}
      </small>
      {Object.entries({
        depositBy: "Deposit due",
        balanceBy: "Balance due",
      }).map(([key, label]) => (
        <label key={key}>
          {tr(label)}
          <input
            type="date"
            name={key}
            min={today()}
            defaultValue={data[key]}
          />
        </label>
      ))}
      <label>
        {tr("Validity in days")}
        <input
          type="number"
          min={1}
          max={90}
          name="daysValid"
          required
          defaultValue={data.daysValid}
        />
      </label>
      <small>
        {tr(
          "Validity ends sooner if a hold expires, a payment falls due or travel starts.",
        )}
      </small>
      <button name="action" value="draft" formNoValidate>
        {tr("Save private draft")}
      </button>
      <button name="action" value="quote">
        {tr("Issue quote")}
      </button>
    </form>
  );
}
export async function Statement({ q }: { q: Quote }) {
  const tr = await getText(),
    doc: Terms | null = q.document ? JSON.parse(q.document) : null;
  return (
    <article className="statement">
      <div className="kicker">Raffs Tours and Safaris</div>
      <h3>
        {tr("Quote")} · v{q.version}
      </h3>
      <small>
        {q.ref} · {q.created} UTC
      </small>
      {doc && (
        <>
          <h4>{doc.trip}</h4>
          <p>
            {doc.start} — {doc.finish}
          </p>
          <p>
            {tr("Adults")} {doc.adults} · {tr("Children")} {doc.children}
          </p>
        </>
      )}
      {JSON.parse(q.items).map(
        (item: { label: string; amount: number }, i: number) => (
          <div className="cost" key={i}>
            <span>
              {item.label.replace("travellers × KES", tr("travellers × KES"))}
            </span>
            <strong>{money(item.amount)}</strong>
          </div>
        ),
      )}
      <div className="cost">
        <strong>{tr("Quoted total")}</strong>
        <strong>{money(q.total)}</strong>
      </div>
      {doc && (
        <>
          <p>
            {tr("Average per traveller")} ·{" "}
            {money(Math.round(q.total / (doc.adults + doc.children)))}
          </p>
          <div className="schedule">
            <p>
              {tr("Deposit")} · {money(doc.deposit)} {doc.depositBy}
            </p>
            <p>
              {tr("Balance")} · {money(q.total - doc.deposit)} {doc.balanceBy}
            </p>
          </div>
          {Object.entries(scope).map(([k, label]) => (
            <section key={k}>
              <b>{tr(label)}</b>
              <p>{doc.scope[k]}</p>
            </section>
          ))}
        </>
      )}
      <p>
        {tr("Valid until")}{" "}
        {new Date(q.expires * 1000).toLocaleString("sv-SE", {
          timeZone: "Africa/Nairobi",
        })}{" "}
        EAT
      </p>
      <small>
        {tr("No payment collected.")} {tr("This quote is not a reservation.")}
      </small>
      {q.approved && (
        <p>
          {tr("Quote approved")} · {q.approved} UTC
        </p>
      )}
    </article>
  );
}
export async function QuotePanel({
  q,
  team,
  active,
  valid,
  history = false,
}: {
  q: Quote;
  team: boolean;
  active: boolean;
  valid: boolean;
  history?: boolean;
}) {
  const tr = await getText(),
    { all } = await store();
  const readers =
    !team && q.document
      ? await all<{ email: string }>(
          "SELECT email FROM quote_readers WHERE quote_id=?",
          q.id,
        )
      : [];
  const available = active && valid && !q.outcome && !history;
  const status = history
    ? "Superseded"
    : q.outcome === "withdrawn"
      ? "Quote withdrawn"
      : q.outcome
        ? "Quote declined"
        : !active
          ? ""
          : !valid
            ? "Quote expired"
            : q.started
              ? "Checking availability"
              : q.approved
                ? "Quote approved"
                : q.document
                  ? "Awaiting approval"
                  : "Estimate only";
  return (
    <div className="quote-panel">
      {status && <strong>{tr(status)}</strong>}
      <Statement q={q} />
      {q.reason && <p>{q.reason}</p>}
      <a className="underline" href={"/account/quote/" + q.id}>
        {tr("Print or save as PDF")}
      </a>
      {available && !q.approved && q.document && !team && (
        <form action={personal}>
          <input type="hidden" name="value" value={q.id} />
          <label>
            <input required type="checkbox" name="approval" value="yes" />{" "}
            {tr(
              "I accept the itinerary, price and cancellation terms of this version for availability checks only.",
            )}{" "}
            · v{q.version} · {money(q.total)}
          </label>
          <button name="action" value="approve">
            {tr("Approve quote")}
          </button>
        </form>
      )}
      {available && !q.approved && (
        <form action={team ? manage : personal}>
          <input type="hidden" name="ref" value={q.ref} />
          <input
            type="hidden"
            name={team ? "quote_id" : "value"}
            value={q.id}
          />
          <label>
            {tr("Reason visible to both parties")}
            <input name="reason" required minLength={3} maxLength={500} />
          </label>
          <button name="action" value={team ? "withdraw" : "decline"}>
            {tr(team ? "Withdraw quote" : "Decline quote")}
          </button>
        </form>
      )}
      {available && team && q.approved && !q.started && (
        <form action={manage}>
          <input type="hidden" name="ref" value={q.ref} />
          <input type="hidden" name="quote_id" value={q.id} />
          <button name="action" value="checking">
            {tr("Start supplier checks")}
          </button>
        </form>
      )}
      {!team && available && q.document && (
        <details>
          <summary>{tr("Share this version")}</summary>
          <form action={personal}>
            <input type="hidden" name="value" value={q.id} />
            <label>
              {tr("Traveller email")}
              <input type="email" name="reader" required />
            </label>
            <small>
              {tr(
                "Only share with permission. They can read and print this quote in My Raffs until it expires or is replaced. No email is sent.",
              )}
            </small>
            <button name="action" value="share">
              {tr("Allow access")}
            </button>
          </form>
        </details>
      )}
      {readers.map((r) => (
        <form key={r.email} action={personal}>
          <input type="hidden" name="value" value={q.id} />
          <input type="hidden" name="reader" value={r.email} />
          {r.email}
          <button name="action" value="revoke">
            {tr("Revoke access")}
          </button>
        </form>
      ))}
    </div>
  );
}
export const readerQuery = `SELECT h.* FROM quote_history h JOIN quote_readers r ON r.quote_id=h.id JOIN enquiries e ON e.reference=h.ref WHERE r.email=? AND h.document IS NOT NULL AND h.outcome IS NULL AND h.expires>unixepoch() AND e.status IN ('quoted','held','confirmed') AND h.id=(SELECT id FROM quotes WHERE ref=h.ref ORDER BY rowid DESC LIMIT 1)`;
export async function Shared({ email }: { email: string }) {
  const tr = await getText(),
    { all } = await store(),
    rows = await all<Quote>(readerQuery, email);
  return rows.length ? (
    <section className="panel">
      <h3>{tr("Shared with me")}</h3>
      {rows.map((q) => (
        <p key={q.id}>
          <a className="underline" href={"/account/quote/" + q.id}>
            {tr("Quote")} · {q.ref} · v{q.version}
          </a>
        </p>
      ))}
    </section>
  ) : null;
}
export async function Printable({ quote }: { quote: Quote }) {
  const tr = await getText(),
    { sql } = await store();
  const latest = await sql(
    "SELECT q.id,e.status FROM quotes q JOIN enquiries e ON q.ref=e.reference WHERE q.ref=? ORDER BY q.rowid DESC LIMIT 1",
    quote.ref,
  ).first<{ id: string; status: string }>();
  return (
    <div className="portal wrap block quote-print">
      <PrintTrip quote />
      <p>
        {tr(
          latest?.id !== quote.id
            ? "Superseded"
            : latest.status === "cancelled"
              ? "Cancelled"
              : quote.outcome === "withdrawn"
                ? "Quote withdrawn"
                : quote.outcome
                  ? "Quote declined"
                  : quote.expires <= now()
                    ? "Quote expired"
                    : "Quote",
        )}
      </p>
      <Statement q={quote} />
    </div>
  );
}
