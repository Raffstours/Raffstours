import { allowedDuringPreview } from "./preview-access";
import { getText, localized } from "./locale";
import Request from "./request";
import { store, published, today, current } from "./store";
export default async function Booking({
  q,
  general,
}: {
  q: Record<string, string>;
  general: boolean;
}) {
  const tr = await getText(),
    localize = await localized();
  const { conf, intakeReady, preview, dev } = await store(),
    user = await current();
  const canSignIn =
    dev ||
    !!(
      conf("RESEND_KEY") &&
      conf("MAIL_FROM") &&
      conf("SESSION_KEY").length >= 32
    );
  if (!intakeReady || !allowedDuringPreview(conf, user?.email)) {
    return (
      <div className="notice">
        {!general && typeof q.trip === "string" && (
          <h3>{tr(q.trip.slice(0, 140))}</h3>
        )}
        <p>
          {tr(
            "Call our team for dates, availability and a personalised quote.",
          )}
        </p>
        <a className="btn" href="tel:+254112634313">
          {tr("Call")} +254 112 634 313
        </a>
      </div>
    );
  }
  const dates = general ? [] : await departures();
  return (
    <>
      {!user && canSignIn && (
        <p>
          <a className="underline" href="/account">
            {tr("Sign in or create an account")}
          </a>{" "}
          {tr("to track your trips, or continue as a guest.")}
        </p>
      )}
      <Request
        general={general}
        canSignIn={canSignIn}
        preview={preview}
        q={q}
        site={conf("TURNSTILE_SITE")}
        dates={dates}
        assisted={
          !general &&
          q.assisted === "1" &&
          !!user &&
          ["agent", "admin"].includes(user.role)
        }
        email={user?.email || ""}
        extra={
          general
            ? []
            : (await published("package")).map((p) => ({
                name: p.title,
                label: localize(p).title,
              }))
        }
      />
    </>
  );
}
export async function departures() {
  const { all, local } = await store();
  return all<{
    trip: string;
    id: string;
    day: string;
    start_time: string | null;
    price: number;
    available: number;
  }>(
    "SELECT *,capacity-coalesce((SELECT sum(seats) FROM holds WHERE departure=departures.id AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0) available FROM departures WHERE active=1 AND day>=? AND (start_time IS NULL OR day||' '||start_time>strftime('%Y-%m-%d %H:%M','now','+3 hours')) AND (?=1 OR EXISTS(SELECT 1 FROM content WHERE kind='package' AND json_extract(live,'$.title')=departures.trip)) ORDER BY day",
    today(),
    Number(local),
  );
}
