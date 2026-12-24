import { getText, localized } from "./locale";
import Request from "./request";
import { store, published, today, current } from "./store";
export default async function Booking({ q }: { q: Record<string, string> }) {
  const tr = await getText(),
    localize = await localized();
  const { conf, local, preview } = await store(),
    user = await current();
  if (!local && (!conf("TURNSTILE_SITE") || !conf("TURNSTILE_SECRET"))) {
    return (
      <div className="notice">
        {typeof q.trip === "string" && <h3>{tr(q.trip.slice(0, 140))}</h3>}
        <p>
          {tr(
            "Call our team for dates, availability and a personalised quote.",
          )}
        </p>
        <a className="btn" href="tel:+254112634313">
          {tr("Call")} 0112634313
        </a>
      </div>
    );
  }
  const dates = await departures();
  return (
    <>
      {!user && (
        <p>
          <a className="underline" href="/account">
            {tr("Sign in or create an account")}
          </a>{" "}
          {tr("to track your trips, or continue as a guest.")}
        </p>
      )}
      <Request
        preview={preview}
        q={q}
        site={conf("TURNSTILE_SITE")}
        dates={dates}
        email={user?.email || ""}
        extra={(await published("package")).map((p) => ({
          name: p.title,
          label: localize(p).title,
        }))}
      />
    </>
  );
}
export async function departures() {
  const { all } = await store();
  return all<{
    trip: string;
    id: string;
    day: string;
    price: number;
    available: number;
  }>(
    "SELECT *,capacity-coalesce((SELECT sum(seats) FROM holds WHERE departure=departures.id AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0) available FROM departures WHERE active=1 AND day>=? ORDER BY day",
    today(),
  );
}
