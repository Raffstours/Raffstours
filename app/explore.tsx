import { cache } from "react";
import { z } from "zod";
import {
  places,
  regions,
  trips,
  posts,
  slug,
  parties,
  months,
  pics,
} from "./data";
import { days, publicPath } from "./catalog";
import { published, current, store, today, money, DocumentData } from "./store";
import { getText, localized } from "./locale";
import { departures } from "./booking";
import {
  attributes,
  bookingParams,
  comparisonPath,
  filters,
  relevance,
} from "./discovery";
import { currencies, bases } from "./enquiry";
import { Photo } from "./published";
import { TripTools, CompareBar, PrintTrip } from "./shortlist";
import { Share } from "./extras";
import { ArrowUpRight, Search } from "lucide-react";

const favourites = cache(async () => {
  const u = await current();
  if (!u) return null;
  return new Set(
    (
      await (
        await store()
      ).all<{ trip: string }>("SELECT trip FROM favourites WHERE uid=?", u.id)
    ).map((f) => f.trip),
  );
});
export async function Tools({ name, url }: { name: string; url: string }) {
  const saved = await favourites();
  return <TripTools name={name} url={url} account={saved?.has(name) ?? null} />;
}
const activities = [
  "Wildlife",
  "Wildlife",
  "Beach",
  "Wildlife",
  "Hiking",
  "Wildlife",
  "Boat ride",
  "Cycling",
  "",
  "Culture",
  "Team building",
  "Wildlife",
];
type Route = Partial<DocumentData> & {
  url: string;
  name: string;
  title: string;
  place: string;
  lines: string[];
  pic?: number;
};
type Query = Record<string, string>;
const catalogue = cache(async () => {
  const tr = await getText(),
    localize = await localized(),
    { preview } = await store();
  const live: Route[] = (await published("package")).map((p) => ({
    ...p,
    url: publicPath("package", p.slug, p.body),
    name: p.title,
    title: localize(p).title,
    lines: days(localize(p).body),
  }));
  const routes: Route[] = preview
    ? trips
        .filter((t) => !live.some((p) => p.url === t.url || p.name === t.name))
        .map((t) => ({
          ...t,
          pic: [0, 1, 2, 5].includes(trips.indexOf(t)) ? t.pic : undefined,
          title: tr(t.name),
          country: "Kenya",
          lines: t.days.map(tr),
          traits: { activity: [activities[trips.indexOf(t)]].filter(Boolean) },
          parties: trips.indexOf(t) >= 10 ? ["Group"] : [],
        }))
    : [];
  return [...routes, ...live];
});
function region(place: string) {
  return regions[places.indexOf(place)] || "";
}
export async function finderPlaces() {
  return [...new Set((await catalogue()).map((t) => t.place).filter(Boolean))];
}
export async function Featured() {
  return <Results featured />;
}
export async function Results({
  input = {},
  dayOnly = false,
  featured = false,
}: {
  input?: Query;
  dayOnly?: boolean;
  featured?: boolean;
}) {
  const tr = await getText(),
    all = await catalogue(),
    dates = await departures(),
    { preview } = await store();
  const base = dayOnly ? "/one-day-trips" : "/packages",
    params = filters(input),
    q = Object.fromEntries(params);
  params.delete("departure");
  const now = today(),
    year = now.slice(0, 4);
  const error =
    (q.date && (!z.iso.date().safeParse(q.date).success || q.date < now)) ||
    (q.year && (!/^20\d\d$/.test(q.year) || q.year < year)) ||
    (q.year &&
      q.month &&
      q.year + "-" + String(months.indexOf(q.month) + 1).padStart(2, "0") <
        now.slice(0, 7)) ||
    (q.date &&
      ((q.year && q.date.slice(0, 4) !== q.year) ||
        (q.month && months[+q.date.slice(5, 7) - 1] !== q.month)));
  const invalid = ["adults", "children", "budget"].some(
    (k) =>
      q[k] &&
      (!/^\d+$/.test(q[k]) ||
        +q[k] < (k === "children" ? 0 : 1) ||
        +q[k] > (k === "budget" ? 999999999 : 500)),
  );
  const count = +(q.adults || 1) + +(q.children || 0);
  const month = q.date ? months[+q.date.slice(5, 7) - 1] : q.month;
  const chosen =
    typeof input.compare === "string"
      ? [...new Set(input.compare.split(","))].slice(0, 3)
      : [];
  const entries = all.map((t) => {
    const options = dates.filter(
      (d) =>
        d.trip === t.name &&
        d.available >= count &&
        (!q.date || q.date === d.day) &&
        (!month || month === months[+d.day.slice(5, 7) - 1]) &&
        (!q.year || q.year === d.day.slice(0, 4)),
    );
    const next = options[0],
      price = next?.price || 0;
    const score = relevance(
      q.search || "",
      [t.name, t.title, t.place, tr(t.place)].join(" "),
      [
        region(t.place),
        t.body,
        ...t.lines,
        ...Object.values(t.traits || {})
          .flat()
          .flatMap((a) => [a, tr(a)]),
        t.pickup,
        t.details,
        t.profile?.category,
        t.profile?.summary,
        t.profile?.highlights,
        ...(t.parties?.length ? t.parties : parties),
      ].join(" "),
    );
    return { t, next, price, score };
  });
  const chosenRows = chosen.flatMap((path) =>
    entries.filter((x) => x.t.url === path),
  );
  const duration = (t: Route) => {
    const key = t.lines.length + (t.lines.length === 1 ? " day" : " days");
    return tr(key) === key
      ? t.lines.length + " " + tr(t.lines.length === 1 ? "day" : "days")
      : tr(key);
  };
  const unknown = tr("Confirm with Raffs");
  const cost = (n: number) =>
    n ? money(n) + " " + tr("per person") : tr("Request a quote");
  if (chosen.length) {
    const rows = chosenRows.map(({ t, next, price }) => [
      duration(t),
      t.country,
      t.lines.map((line, i) => (
        <p key={i}>
          {i + 1}. {line}
        </p>
      )),
      t.traits?.style?.map(tr).join(", "),
      t.traits?.accommodation?.map(tr).join(", "),
      t.included,
      t.excluded,
      cost(price),
      next?.day,
      t.pickup,
      t.transport,
      t.parties?.map(tr).join(", "),
      t.groupSize,
      t.traits?.access?.map(tr).join(", "),
      <a key="terms" href="/cancellations">
        {unknown}
      </a>,
    ]);
    return (
      <section>
        <h3>{tr("Compare trips")}</h3>
        <div className="links">
          <a href={base}>{tr("Explore Packages")} →</a>
          {chosenRows.length > 0 && (
            <>
              <Share path={comparisonPath(chosenRows.map((x) => x.t.url))} />
              <PrintTrip />
            </>
          )}
        </div>
        {chosenRows.length < chosen.length && (
          <p>{tr("Some trips are no longer listed.")}</p>
        )}
        {rows.length > 0 && (
          <div
            className="matrix"
            tabIndex={0}
            role="region"
            aria-label={tr("Compare trips")}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{tr("Trip details")}</th>
                  {chosenRows.map(({ t }) => (
                    <th scope="col" key={t.url}>
                      <a href={t.url}>{t.title} ↗</a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  "Duration",
                  "Country",
                  "Itinerary",
                  "Travel style",
                  "Accommodation",
                  "Included",
                  "Excluded",
                  "Price",
                  "Next departure",
                  "Pickup",
                  "Transport",
                  "Travellers",
                  "Group size",
                  "Accessibility",
                  "Cancellation terms",
                ].map((key, i) => (
                  <tr key={key}>
                    <th scope="row">{tr(key)}</th>
                    {rows.map((r, j) => (
                      <td key={j}>{r[i] || unknown}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <CompareBar />
      </section>
    );
  }
  const traits = Object.keys(attributes) as (keyof typeof attributes)[];
  const matches = entries.filter(
    ({ t, score, next, price }) =>
      !error &&
      !invalid &&
      score &&
      (!dayOnly || t.lines.length === 1) &&
      (!q.destination || q.destination === t.place) &&
      (!q.region || q.region === region(t.place)) &&
      (!q.duration || t.lines.length === parseInt(q.duration)) &&
      (!q.party || !t.parties?.length || t.parties.includes(q.party)) &&
      (!month || !t.months?.length || t.months.includes(month)) &&
      traits.every((k) => !q[k] || t.traits?.[k]?.includes(q[k])) &&
      (!q.pickup || q.pickup === t.pickup) &&
      (!q.availability || (q.availability === "Scheduled" ? !!next : !next)) &&
      (!q.budget ||
        !price ||
        (q.currency && q.currency !== "KES") ||
        (q.basis !== "Per person" && !q.adults) ||
        price * (q.basis === "Per person" ? 1 : count) <= +q.budget * 100),
  );
  matches.sort((a, b) =>
    q.sort === "Shortest"
      ? a.t.lines.length - b.t.lines.length
      : q.sort === "Longest"
        ? b.t.lines.length - a.t.lines.length
        : q.sort === "Price"
          ? (a.price || Infinity) - (b.price || Infinity)
          : q.sort === "Next departure"
            ? (a.next?.day || "z").localeCompare(b.next?.day || "z")
            : b.score - a.score,
  );
  const related =
    q.search && !error && !invalid ? await searchMore(q.search, preview) : [];
  const select = (
    k: string,
    label: string,
    values: readonly string[],
    fallback = "Any",
  ) => (
    <label>
      {tr(label)}
      <select name={k} defaultValue={q[k] || ""}>
        <option value="">{tr(fallback)}</option>
        {values.map((v) => (
          <option key={v} value={v}>
            {tr(v)}
          </option>
        ))}
      </select>
    </label>
  );
  const num = (k: string, label: string, min: number, max: number) => (
    <label>
      {tr(label)}
      <input type="number" name={k} min={min} max={max} defaultValue={q[k]} />
    </label>
  );
  const unique = (values: (string | undefined)[]) => [
    ...new Set(values.filter((v): v is string => !!v)),
  ];
  const chip = (key: string) => {
    const p = new URLSearchParams(params);
    p.delete(key);
    return base + (p.size ? "?" + p : "");
  };
  const advanced = [
    "region",
    "date",
    "year",
    "adults",
    "children",
    "pickup",
    "availability",
    "budget",
    "basis",
    "currency",
    ...traits,
  ];
  return (
    <>
      {!featured && (
        <>
          <form className="discover" action={base}>
            <div className="filter-row">
              <label>
                {tr("Search")}
                <input
                  name="search"
                  type="search"
                  maxLength={120}
                  placeholder={tr("Trips, places and guides")}
                  defaultValue={q.search}
                />
              </label>
              {select(
                "destination",
                "Destination",
                unique(all.map((t) => t.place)),
              )}
              {select("month", "Travel month", months, "Flexible")}
              {select("party", "Travellers", parties)}
              {!dayOnly &&
                select(
                  "duration",
                  "Duration",
                  unique(
                    all.map(
                      (t) =>
                        t.lines.length +
                        " " +
                        (t.lines.length === 1 ? "day" : "days"),
                    ),
                  ).sort((a, b) => parseInt(a) - parseInt(b)),
                )}
            </div>
            <details
              open={advanced.some(
                (k) =>
                  q[k] &&
                  !(k === "currency" && q[k] === "KES") &&
                  !(k === "basis" && q[k] === "Whole group"),
              )}
            >
              <summary>{tr("More filters")}</summary>
              <div className="filter-row">
                {select(
                  "region",
                  "Region",
                  unique(all.map((t) => region(t.place))),
                )}
                {num("year", "Travel year", +year, 2099)}
                <label>
                  {tr("Preferred date")}
                  <input
                    type="date"
                    name="date"
                    min={now}
                    defaultValue={q.date}
                  />
                </label>
                {num("adults", "Adults", 1, 500)}
                {num("children", "Children", 0, 500)}
                {traits.map((k) => (
                  <div key={k}>
                    {select(
                      k,
                      {
                        style: "Travel style",
                        activity: "Activity",
                        accommodation: "Accommodation",
                        access: "Accessibility",
                      }[k],
                      attributes[k],
                    )}
                  </div>
                ))}
                {unique(all.map((t) => t.pickup)).length > 0 &&
                  select("pickup", "Pickup", unique(all.map((t) => t.pickup)))}
                {select("availability", "Availability", [
                  "Scheduled",
                  "By request",
                ])}
                {num("budget", "Estimated budget", 1, 999999999)}
                {select("currency", "Currency", currencies.slice(1), "KES")}
                {select("basis", "Budget basis", bases.slice(1), "Whole group")}
              </div>
              <p>
                {tr(
                  "Only listed features match these filters. Ask us about other needs.",
                )}
              </p>
            </details>
            <div className="filter-end">
              {select(
                "sort",
                "Sort by",
                ["Shortest", "Longest", "Price", "Next departure"],
                "Relevance",
              )}
              <a href={base}>{tr("Reset filters")}</a>
              <button className="btn">
                <Search size={18} />
                {tr("Find Trips")}
              </button>
            </div>
          </form>
          <div className="chips">
            {[...params].map(([k, v]) => (
              <a href={chip(k)} key={k}>
                {tr(k)} · {tr(v)} ×
              </a>
            ))}
          </div>
          {error || invalid ? (
            <p role="alert">
              {tr(
                error
                  ? "Check your travel dates"
                  : "Check traveller numbers and budget",
              )}
            </p>
          ) : (
            <p>
              {preview ? tr("Sample routes · ") : ""}
              {tr("Dates, age limits and budgets are confirmed by quote.")}
            </p>
          )}
          {q.budget && (
            <p className="notice">
              {tr(
                "Budget checks use the next listed KES rate. Group budgets need an adult count. Other currencies and unpriced trips require a quote.",
              )}
            </p>
          )}
          <div className="split">
            <h3>
              {tr("Matching trips")} · {matches.length}
            </h3>
            <CompareBar />
          </div>
          {!matches.length && (
            <p>{tr("No trips match. Try another duration or destination.")}</p>
          )}
        </>
      )}
      <div className="grid3 catalogue">
        {matches
          .slice(0, featured ? 3 : undefined)
          .map(({ t, price, next }) => (
            <div className="journey" key={t.url}>
              <a
                className="card"
                href={t.url + resultQuery(params, dayOnly, next?.id)}
              >
                {t.media ? (
                  <Photo id={t.media} />
                ) : t.pic !== undefined ? (
                  <img
                    loading="lazy"
                    src={"/" + t.pic + ".webp"}
                    alt={tr(pics[t.pic])}
                  />
                ) : (
                  <div className="region-tile">
                    {tr(t.place || "By request")}
                  </div>
                )}
                <small>
                  {tr(t.place)} · {duration(t)}
                </small>
                <h3>
                  {t.title}
                  <ArrowUpRight size={21} />
                </h3>
                <p>{(t.profile?.summary || t.lines[0])?.slice(0, 145)}</p>
                {t.traits?.style?.length ? (
                  <p>{t.traits.style.map(tr).join(" · ")}</p>
                ) : null}
                <strong>{cost(price)}</strong>
                {next && (
                  <p>
                    {next.day} · {next.available} {tr("seats")}
                  </p>
                )}
              </a>
              <Tools name={t.name} url={t.url} />
            </div>
          ))}
      </div>
      {featured ? (
        <CompareBar />
      ) : (
        <>
          {!!related.length && (
            <section>
              <h3>
                {tr("Places, experiences and guides")} · {related.length}
              </h3>
              <div className="links">
                {related.map((x) => (
                  <a href={x.url} key={x.url}>
                    {x.title} →
                  </a>
                ))}
              </div>
            </section>
          )}
          <a
            className="btn"
            href={
              "/book?" +
              bookingParams({
                ...q,
                ...(dayOnly && !q.party ? { party: "Group" } : {}),
              })
            }
          >
            {tr(dayOnly ? "Plan a group outing" : "Request a custom quote")}
          </a>
        </>
      )}
    </>
  );
}

function resultQuery(params: URLSearchParams, dayOnly: boolean, id?: string) {
  const values = new URLSearchParams(params);
  if (dayOnly) values.set("from", "day");
  if (id && (params.get("availability") === "Scheduled" || params.has("date")))
    values.set("departure", id);
  return values.size ? "?" + values : "";
}
async function searchMore(search: string, preview: boolean) {
  const tr = await getText(),
    localize = await localized();
  const links = preview
    ? [
        ...places.map((p, i) => ({
          title: tr(p),
          url: "/destinations/" + slug(p),
          body: p + " " + tr(regions[i]),
        })),
        ...posts.map(([kind, title, body]) => ({
          title: tr(title),
          url: "/blog/" + slug(title),
          body: tr(kind) + " " + tr(body),
        })),
      ]
    : [];
  for (const kind of ["destination", "experience", "post"]) {
    for (const doc of await published(kind)) {
      const p = localize(doc);
      links.push({
        title: p.title,
        url: publicPath(kind, doc.slug, doc.body),
        body: p.body + " " + p.place + " " + doc.title,
      });
    }
  }
  return links.filter((x) => relevance(search, x.title, x.body));
}
