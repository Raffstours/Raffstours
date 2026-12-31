import type { DocumentData } from "./store";
import { store, today, money, options } from "./store";
import { getText, localized } from "./locale";
import {
  columns,
  daily,
  lines,
  sections,
  verifiedPrice,
  rateValid,
} from "./product";
import { Rate } from "./rate";
import { Download } from "./itinerary-download";
import { Tools } from "./explore";
import { PrintTrip, CompareBar } from "./shortlist";
import { Share, Estimator } from "./extras";
import { Feedback } from "./reviews";
import { publicPath } from "./catalog";
import { departures } from "./booking";
import { filters, bookingParams } from "./discovery";
import { places, slug } from "./data";
import { Photo } from "./published";
import Zoom from "./album";
import { Guide } from "./guide";
type Product = DocumentData;
export async function Connections({ p }: { p: Product }) {
  const tr = await getText(),
    localize = await localized(),
    { all } = await store(),
    a = p.profile || {};
  const ids = p.related || [];
  const related = ids.length
    ? await all<{ kind: string; slug: string; live: string }>(
        "SELECT kind,slug,live FROM content WHERE id IN (SELECT value FROM json_each(?)) AND live IS NOT NULL AND kind!='hotel'",
        JSON.stringify(ids),
      )
    : [];
  const questions = lines(a.faq).map(columns);
  return (
    <>
      {a.map && (
        <p>
          <a href={a.map} rel="noopener noreferrer">
            {tr("Open regional map")} ↗
          </a>{" "}
          · {a.route || tr(p.place)}
        </p>
      )}
      {!!questions.length && (
        <section>
          <h3>{tr("Planning questions")}</h3>
          {questions.map(([q, v], i) => (
            <details key={i}>
              <summary>{q}</summary>
              <p>{v}</p>
            </details>
          ))}
        </section>
      )}
      {!!related.length && (
        <div className="links">
          {related.map((r) => {
            const d = localize(JSON.parse(r.live) as Product);
            return (
              <a
                href={publicPath(r.kind, r.slug, JSON.parse(r.live).body)}
                key={r.kind + r.slug}
              >
                {d.title} →
              </a>
            );
          })}
        </div>
      )}
    </>
  );
}
export async function Facts({
  p,
  overview = false,
}: {
  p: Product;
  overview?: boolean;
}) {
  const tr = await getText(),
    a = p.profile || {};
  return (
    <>
      {Object.entries(sections)
        .slice(overview ? 1 : 2)
        .map(([title, values]) => {
          const rows = Object.entries(values).filter(
            ([k]) =>
              a[k] &&
              k !== "validUntil" &&
              k !== "map" &&
              (k !== "entry" || !!a.checked),
          );
          if (!rows.length) return null;
          return (
            <section key={title}>
              <h3>{tr(title)}</h3>
              <dl className="facts">
                {rows.map(([k, label]) => (
                  <div key={k}>
                    <dt>{tr(label)}</dt>
                    <dd>{a[k]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
    </>
  );
}
export async function Byline({ p }: { p: Product }) {
  const tr = await getText(),
    a = p.profile || {};
  return (
    <p className="byline">
      {[
        a.category,
        a.author,
        a.checked && tr("Last checked") + " · " + a.checked,
      ]
        .filter(Boolean)
        .join("   /   ")}{" "}
      {a.source && (
        <a href={a.source} rel="noopener noreferrer">
          {tr("Source")} ↗
        </a>
      )}
    </p>
  );
}
export async function ProductPage({
  p,
  name,
  url,
  q,
  sampleImage,
  sample = false,
}: {
  p: Product;
  name: string;
  url: string;
  q: Record<string, string>;
  sampleImage?: { src: string; alt: string };
  sample?: boolean;
}) {
  const tr = await getText(),
    a = p.profile || {},
    itinerary = lines(p.body),
    dates = (await departures()).filter((d) => d.trip === name),
    day = today(),
    price = verifiedPrice(p, day),
    { preview } = await store();
  const query = filters(q),
    params = bookingParams(Object.fromEntries(query));
  query.delete("departure");
  const back = q.from === "day" ? "/one-day-trips" : "/packages";
  const target = "/book?trip=" + encodeURIComponent(name) + "&" + params;
  const details = lines(a.daily);
  const rates =
    a.validUntil >= day && a.checked <= day && a.occupancy && a.fees && a.policy
      ? lines(a.rates)
          .filter(rateValid)
          .map(columns)
          .filter((r) => r[2] >= day)
      : [];
  const facts = [
    ["Travel style", p.traits?.style?.map(tr).join(", ")],
    ["Accommodation", p.traits?.accommodation?.map(tr).join(", ")],
    ["Pickup", p.pickup],
    ["Drop-off", a.drop],
    ["Start city", a.start],
    ["End city", a.end],
    ["Group size", p.groupSize || a.group],
    ["Age policy", a.ages],
    ["Physical level", a.level],
    ["Transport", p.transport],
    ["Accessibility", p.traits?.access?.map(tr).join(", ")],
  ].filter(([, v]) => v);
  const duration =
    itinerary.length +
    " " +
    tr(itinerary.length === 1 ? "day" : "days") +
    (a.nights ? " · " + a.nights + " " + tr("Nights") : "");
  const text = [
    "Raffs Tours and Safaris",
    p.title,
    p.place,
    duration,
    sample ? tr("Sample itinerary") : a.summary,
    ...facts.map(([k, v]) => tr(k!) + " · " + v),
    ...itinerary.map(
      (line, i) =>
        tr("Day") +
        " " +
        (i + 1) +
        " — " +
        line +
        "\n" +
        columns(details[i] || "")
          .map((v, j) => (v ? tr(daily[j]) + " · " + v : ""))
          .filter(Boolean)
          .join("\n"),
    ),
    p.details,
    p.included && tr("Included") + " · " + p.included,
    p.excluded && tr("Excluded") + " · " + p.excluded,
    tr("Wildlife sightings and migration timing cannot be guaranteed."),
    "https://raffstours.com" + url,
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <article className="expedition">
      <div className="trail">
        <a href="/">{tr("Home")}</a> /{" "}
        <a className="return" href={back + "?" + query}>
          {tr(back === "/packages" ? "Packages" : "One-Day Trips")}
        </a>{" "}
        / {p.title}
      </div>
      <div className="kicker">
        {[p.place && tr(p.place), p.country, a.category]
          .filter(Boolean)
          .join(" · ")}
      </div>
      <h2 role="heading" aria-level={1}>
        {p.title}
      </h2>
      <div className="trip-layout">
        <div className="itinerary">
          {sampleImage ? (
            <img
              className="feature-image"
              src={sampleImage.src}
              alt={tr(sampleImage.alt)}
            />
          ) : p.media ? (
            <Zoom>
              <Photo id={p.media} />
            </Zoom>
          ) : null}
          {p.album?.length ? (
            <div className="grid3">
              {p.album.map((id) => (
                <Zoom key={id}>
                  <Photo id={id} />
                </Zoom>
              ))}
            </div>
          ) : null}
          {a.credit && (
            <small>
              {tr("Media credit")} · {a.credit}
            </small>
          )}
          {sample ? (
            <p className="byline">
              {tr("Sample itinerary")} · {tr("Illustrative preview")}
            </p>
          ) : (
            <Byline p={p} />
          )}
          {a.summary && <p className="lead-copy">{a.summary}</p>}
          {a.highlights && (
            <section>
              <h3>{tr("Highlights")}</h3>
              <p>{a.highlights}</p>
            </section>
          )}
          <section>
            <h3>{tr("Trip at a glance")}</h3>
            <dl className="facts">
              <div>
                <dt>{tr("Duration")}</dt>
                <dd>{duration}</dd>
              </div>
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{tr(k!)}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {a.route && (
              <p>
                {tr("Route")} · {a.route}
              </p>
            )}
            {preview && places.includes(p.place) && (
              <a href={"/destinations/" + slug(p.place)}>{tr(p.place)} →</a>
            )}
          </section>
          <section>
            <h3>{tr("Itinerary")}</h3>
            <ol className="day-list">
              {itinerary.map((line, i) => (
                <li key={i}>
                  <strong>
                    {tr("Day")} {i + 1}
                  </strong>
                  <p>{line}</p>
                  {columns(details[i] || "").map((v, j) =>
                    v ? (
                      <p key={j}>
                        <b>{tr(daily[j])}</b> · {v}
                      </p>
                    ) : null,
                  )}
                </li>
              ))}
            </ol>
            <p>
              {tr(
                "Wildlife sightings and migration timing cannot be guaranteed.",
              )}
            </p>
          </section>
          <div className="cost-pair">
            {[
              ["Included", p.included],
              ["Excluded", p.excluded],
            ].map(([label, value]) => (
              <section key={label}>
                <h3>{tr(label!)}</h3>
                {value || tr("Confirm with Raffs")}
              </section>
            ))}
          </div>
          {p.details && <p className="whitespace-pre-line">{p.details}</p>}
          {p.extra && <p>{p.extra}</p>}
          <Facts p={p} />
          {rates.length > 0 && (
            <section>
              <h3>{tr("Seasonal prices")}</h3>
              {rates.map(
                (
                  [label, start, end, currency, amount, basis, eligibility],
                  i,
                ) => (
                  <div key={i} className="panel">
                    <b>{label}</b>
                    <p>
                      {start} – {end} · {eligibility}
                    </p>
                    <Rate
                      amount={Math.round(+amount * 100)}
                      currency={currency}
                      basis={basis}
                    />
                  </div>
                ),
              )}
              <p>
                {tr(
                  "Base subtotals exclude adjustments. Ask for a written total.",
                )}
              </p>
            </section>
          )}
          {dates.length > 0 && (
            <section id="departures">
              <h3>{tr("Scheduled departure")}</h3>
              {dates.map((d) => (
                <p key={d.id}>
                  {d.day} {d.start_time && d.start_time + " EAT"} ·{" "}
                  {money(d.price)} {tr("per person")} · {d.available}{" "}
                  {tr("seats")}{" "}
                  {d.available > 0 && (
                    <a
                      href={
                        "/book?" +
                        new URLSearchParams({
                          ...Object.fromEntries(params),
                          trip: name,
                          departure: d.id,
                          date: d.day,
                        })
                      }
                    >
                      {tr("Check availability")} →
                    </a>
                  )}
                </p>
              ))}
            </section>
          )}
          <p>
            {tr(
              "Request a group quote in KES. We’ll confirm pickup, departure times, group limits, age rules, accommodation, inclusions and exclusions before booking.",
            )}
          </p>
          <div className="links">
            <a href="/cancellations">{tr("Cancellation terms")}</a>
            <a href="/help">{tr("Planning questions")}</a>
            <a href="/accessibility">{tr("Accessibility")}</a>
          </div>
          <Guide place={p.place} />
          <Connections p={p} />
          <Feedback trip={name} />
          <a
            href={"/packages?" + new URLSearchParams({ destination: p.place })}
          >
            {tr("Explore Packages")} →
          </a>
        </div>
        <aside className="trip-box">
          <div className="kicker">{tr("Duration")}</div>
          <h3>{duration}</h3>
          {price ? (
            <>
              <strong>
                {money(price)} {tr("per person")}
              </strong>
              {(await options()).estimator === "on" && (
                <Estimator rate={price} />
              )}
            </>
          ) : null}
          {price || rates.length > 0 ? (
            <p>
              {tr("Price valid until")} · {a.validUntil}
            </p>
          ) : null}
          {dates.length ? (
            <a href="#departures">{tr("Scheduled departure")} ↓</a>
          ) : (
            <p>{tr("By request")}</p>
          )}
          <a className="btn quote-action" href={target}>
            {tr("Request a quote")}
          </a>
          <Tools name={name} url={url} />
          <CompareBar />
          <div className="links">
            <Share path={url} />
            <PrintTrip />
            <Download text={text} />
          </div>
        </aside>
      </div>
    </article>
  );
}
