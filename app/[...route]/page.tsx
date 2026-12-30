import { findLive } from "../catalog";
import Story, { generateMetadata as storyMeta } from "../stories/[id]/page";
import { getText } from "../locale";
import { Guide } from "../guide";
import { Share } from "../extras";
import { store } from "../store";
import { notFound } from "next/navigation";
import { Phones, Cards, Library } from "../ui";
import Booking from "../booking";
import { Results, Tools } from "../explore";
import { filters, bookingParams } from "../discovery";
import { CompareBar, PrintTrip } from "../shortlist";
import { Published } from "../published";
import { places, regions, slug, trips, posts, pics, nav, path } from "../data";
type Props = {
  params: Promise<{ route: string[] }>;
  searchParams: Promise<Record<string, string>>;
};
const copy: Record<string, string> = {
  about:
    "To Travel is to Live. At Raffs Tours and Safaris, we help families, couples, groups and solo travellers plan time in Kenya. Tell us where you’d like to go and how you like to travel.",
  privacy:
    "Draft for legal review. We store your contact details and trip preferences to respond to your request, along with a hashed network identifier for abuse prevention. No advertising cookies are enabled. Call us to request access, correction or deletion. Retention periods and processing partners await review.",
  terms:
    "Draft for legal review. Routes are suggestions. Sending an enquiry does not reserve seats. Review the written quote for dates, accommodation, inclusions, payment deadlines and final KES prices before accepting.",
  cancellations:
    "Draft for legal review. Call with your reference to request a change or cancellation. Fees, deadlines and refund timing depend on supplier terms and must be agreed in writing before booking.",
  "family-safaris":
    "Try a three-day Amboseli itinerary with a short afternoon drive, a morning by the marshes and a leisurely return. Ask about cots, meals, playgrounds and junior ranger activities. Suitability depends on ages and lodge policies.",
  "unique-packages":
    "Planning a honeymoon, proposal or birthday? Ask about a surprise itinerary, a community visit, local cooking or a conservation experience. Each activity needs confirmation.",
};
function resolve(parts: string[]) {
  const url = "/" + parts.join("/").replace(/%E2%80%99|[’']/gi, ""),
    trip = trips.find((t) => t.url === url),
    place = places.find((p) => "/destinations/" + slug(p) === url),
    post = posts.find((p) => "/blog/" + slug(p[1]) === url);
  const title =
    trip?.name ||
    place ||
    post?.[1] ||
    [
      ...nav,
      "Family Safaris",
      "Unique Packages",
      "Terms",
      "Privacy",
      "Cancellations",
      "Book",
    ].find((n) => path(n) === url);
  if (!title) notFound();
  return { url, trip, place, post, title };
}
export async function generateMetadata({ params }: Props) {
  const tr = await getText();
  const id = await findLive("/" + (await params).route.join("/"));
  if (id)
    return storyMeta({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    });
  const { title, url } = resolve((await params).route);
  return {
    title: tr(title),
    description:
      tr(title) + " | " + tr("Explore Kenya") + " · Raffs Tours and Safaris",
    alternates: { canonical: url },
    robots: { index: url != "/book" },
  };
}
export default async function Page({ params, searchParams }: Props) {
  const tr = await getText();
  const parts = (await params).route;
  const id = await findLive("/" + parts.join("/"));
  if (id)
    return (
      <Story params={Promise.resolve({ id })} searchParams={searchParams} />
    );
  const { trip: t, place, post, title } = resolve(parts),
    k = parts[0],
    q = await searchParams;
  const { preview } = await store();
  if (!preview && (t || post || place)) notFound();
  const query = filters(q);
  const back =
    k === "one-day-trips" && q.from === "day" ? "/one-day-trips" : "/packages";
  const matches = trips.filter((a) => a.place === place);
  return (
    <section className="wrap block">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: ["Home", title].map((name, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name,
                item: "https://raffstours.com/" + (i ? parts.join("/") : ""),
              })),
            },
            ...(post
              ? [
                  {
                    "@context": "https://schema.org",
                    "@type": "BlogPosting",
                    headline: title,
                    articleBody: post[2],
                  },
                ]
              : []),
          ]),
        }}
      />
      <div className="kicker">Raffs Tours and Safaris</div>
      <h2 role="heading" aria-level={1}>
        {k === "book" ? tr("Plan your trip") : tr(title)}
      </h2>
      {t ? (
        <div className="grid2 itinerary">
          <img
            className="detail"
            src={"/" + t.pic + ".webp"}
            alt={tr(pics[t.pic])}
          />
          <div className="text">
            <a className="return" href={back + "?" + query}>
              ← {tr("Explore Packages")}
            </a>
            <strong>
              {tr(t.place)} ·{" "}
              {tr(t.days.length + " day" + (t.days.length === 1 ? "" : "s"))}{" "}
              {tr("· Sample itinerary")}
            </strong>
            {t.days.map((d, i) => (
              <p key={d}>
                <b>
                  {tr("Day")} {i + 1}
                </b>{" "}
                — {tr(d)}
              </p>
            ))}
            <p>
              {tr(
                "Request a group quote in KES. We’ll confirm pickup, departure times, group limits, age rules, accommodation, inclusions and exclusions before booking.",
              )}
            </p>
            <p>
              <a href="/cancellations">{tr("Cancellation terms")}</a>
            </p>
            <a
              className="btn quote-action"
              href={
                "/book?trip=" +
                encodeURIComponent(t.name) +
                "&" +
                bookingParams(Object.fromEntries(query))
              }
            >
              {tr("Request a quote")}
            </a>
            <Tools name={t.name} url={t.url} />
            <CompareBar />
            <div className="links">
              <Share path={t.url} />
              <PrintTrip />
            </div>{" "}
          </div>
        </div>
      ) : place ? (
        <>
          <p>
            {tr(regions[places.indexOf(place)])} ·{" "}
            {matches[0].days.map(tr).join(" ")}{" "}
            {tr(
              "Ask about drive lengths and age restrictions when travelling with children.",
            )}
          </p>
          <Guide place={place} />
          <div className="links">
            <a href={"/packages?destination=" + encodeURIComponent(place)}>
              {tr("Explore Packages")} →
            </a>
            <a href={"/book?destination=" + encodeURIComponent(place)}>
              {tr("Plan My Safari")} →
            </a>
          </div>
          <Cards items={matches} />
        </>
      ) : post ? (
        <>
          <p className="text">{tr(post[2])}</p>
          <Share />
          <h2>{tr("Related trip")}</h2>
          <Cards items={[trips[post[3]]]} />
        </>
      ) : k === "destinations" ? (
        <>
          {preview &&
            Array.from(new Set(regions)).map((region) => (
              <section key={region}>
                <h3>{tr(region)}</h3>
                <div className="grid3">
                  {places.map(
                    (p, i) =>
                      regions[i] === region && (
                        <a
                          className="card"
                          key={p}
                          href={"/destinations/" + slug(p)}
                        >
                          <img
                            src={"/" + trips[i].pic + ".webp"}
                            alt={tr(pics[trips[i].pic])}
                          />
                          <h3>{tr(p)} →</h3>
                        </a>
                      ),
                  )}
                </div>
              </section>
            ))}
        </>
      ) : k === "packages" || k === "one-day-trips" ? (
        <Results input={q} dayOnly={k === "one-day-trips"} />
      ) : k === "gallery" || k === "blog" ? (
        preview ? (
          <Library blog={k === "blog"} />
        ) : null
      ) : k === "contact" || k === "book" ? (
        <>
          <Phones />
          <Booking q={q} general={k === "contact"} />
        </>
      ) : (
        <div className="text">
          <p>{tr(copy[k])}</p>
          {preview && k.includes("-") && <Cards />}
          <a className="btn" href="/contact">
            {tr("Get in Touch")}
          </a>
        </div>
      )}
      {parts.length === 1 && !["packages", "one-day-trips"].includes(k) && (
        <Published
          kind={
            (
              {
                packages: "package",
                "one-day-trips": "package",
                "family-safaris": "package",
                destinations: "destination",
                blog: "post",
                gallery: "gallery",
                about: "testimonial",
                contact: "faq",
                "unique-packages": "experience",
              } as Record<string, string>
            )[k] || "page"
          }
          filter={k}
          query={k === "family-safaris" ? { ...q, party: "Family" } : q}
        />
      )}
    </section>
  );
}
