import { getText, localized } from "./locale";
import Request from "./request";
import { store, published, today, current } from "./store";
export default async function Booking({ q }: { q: Record<string, string> }) {
  const tr = await getText(),
    localize = await localized();
  const { conf, all, preview } = await store(),
    user = await current();
  const dates = await all<{
    trip: string;
    id: string;
    day: string;
    price: number;
    available: number;
  }>(
    "SELECT *,capacity-coalesce((SELECT sum(seats) FROM holds WHERE departure=departures.id AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0) available FROM departures WHERE active=1 AND day>=? ORDER BY day",
    today(),
  );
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
