import { getText } from "./locale";
import { store } from "./store";
import { review } from "./review-action";
type Story = {
  alias: string;
  body: string;
  consent: string;
  reply: string;
  state: string;
  ref: string;
};
export async function Invite({ reference }: { reference: string }) {
  const tr = await getText(),
    row = await (
      await store()
    )
      .sql("SELECT state FROM traveller_reviews WHERE ref=?", reference)
      .first<{ state: string }>();
  return (
    <details className="panel">
      <summary>{tr("Review your trip")}</summary>
      <form action={review}>
        <input type="hidden" name="ref" value={reference} />
        {row ? (
          <>
            <p>{tr(row.state)}</p>
            {row.state !== "withdrawn" && (
              <button name="operation" value="withdraw">
                {tr("Withdraw review")}
              </button>
            )}
          </>
        ) : (
          <>
            <label>
              {tr("Public display name")}
              <input name="alias" required maxLength={50} />
            </label>
            <label>
              {tr("Your experience")}
              <textarea
                name="review"
                required
                minLength={10}
                maxLength={1600}
              />
            </label>
            <p>
              {tr(
                "Leave out names of other travellers, contact details and booking references.",
              )}
            </p>
            <label>
              <input type="checkbox" name="consent" value="yes" required />
              {tr(
                "I agree to publication of this review and display name after moderation.",
              )}
            </label>
            <button name="operation" value="submit">
              {tr("Submit for review")}
            </button>
          </>
        )}
      </form>
      <a href="/contact">{tr("Send private feedback")}</a>
    </details>
  );
}
export async function Moderation() {
  const tr = await getText(),
    rows = await (
      await store()
    ).all<Story>(
      "SELECT * FROM traveller_reviews WHERE state!='withdrawn' ORDER BY state='pending' DESC,consent DESC",
    );
  return rows.length ? (
    <details className="panel">
      <summary>
        {tr("Traveller reviews")} · {rows.length}
      </summary>
      {rows.map((r) => (
        <form action={review} key={r.ref}>
          <input type="hidden" name="ref" value={r.ref} />
          <p>
            {r.alias} · {r.consent} · {tr(r.state)}
          </p>
          <p>{r.body}</p>
          <label>
            {tr("Staff response")}
            <textarea name="reply" maxLength={800} defaultValue={r.reply} />
          </label>
          <label>
            <input required type="checkbox" name="moderated" value="yes" />
            {tr(
              "I checked consent, spam and personal data. Criticism is allowed.",
            )}
          </label>
          <button name="operation" value="approved">
            {tr("Publish review")}
          </button>
          <button name="operation" value="hidden">
            {tr("Hide review")}
          </button>
        </form>
      ))}
    </details>
  ) : null;
}
export async function Feedback({ trip = "" }: { trip?: string }) {
  const tr = await getText(),
    rows = await (
      await store()
    ).all<Pick<Story, "alias" | "body" | "consent" | "reply">>(
      "SELECT r.alias,r.body,r.consent,r.reply FROM traveller_reviews r JOIN enquiries e ON e.reference=r.ref AND e.uid=r.author WHERE r.state='approved' AND e.status='completed' AND (?='' OR json_extract(e.request,'$.trip')=?) ORDER BY r.consent DESC LIMIT 8",
      trip,
      trip,
    );
  return rows.length ? (
    <section>
      <h3>{tr("Traveller reviews")}</h3>
      {rows.map((r, i) => (
        <blockquote className="panel" key={i}>
          <small>
            {tr("Verified completed trip")} · {r.consent.slice(0, 10)}
          </small>
          <p>{r.body}</p>— {r.alias}
          {r.reply && (
            <p>
              <strong>Raffs</strong> · {r.reply}
            </p>
          )}
        </blockquote>
      ))}
    </section>
  ) : null;
}
