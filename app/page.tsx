import { Feedback } from "./reviews";
import { getText, localized } from "./locale";
import { Hero, Finder } from "./ui";
import { store, today, published } from "./store";
import { Published, Photo } from "./published";
import { Featured, finderPlaces } from "./explore";
import { places, regions, slug, pics } from "./data";
import { ArrowUpRight, Route, CalendarRange, FileCheck2 } from "lucide-react";

export default async function Home() {
  const tr = await getText(),
    localize = await localized(),
    { preview } = await store();
  const destinations = (await published("destination")).map((p) => ({
    ...localize(p),
    pic: -1,
  }));
  if (preview)
    for (const i of [0, 1, 2, 5])
      if (!destinations.some((d) => d.slug === slug(places[i])))
        destinations.push({
          title: tr(places[i]),
          place: places[i],
          slug: slug(places[i]),
          pic: i === 5 ? 3 : i,
          media: "",
          body: "",
          details: "",
          price: 0,
          extra: "",
          id: places[i],
        });
  const routes = await finderPlaces();
  return (
    <>
      <Hero />
      <Finder destinations={routes} year={+today().slice(0, 4)} />
      <div className="wrap">
        <div className="trust">
          {[Route, CalendarRange, FileCheck2].map((Icon, i) => (
            <div key={i}>
              <Icon aria-hidden size={23} />
              {tr(
                [
                  "Tailor your itinerary",
                  "Choose flexible dates",
                  "Review a written quote",
                ][i],
              )}
            </div>
          ))}
        </div>
        <section className="shelf">
          <div className="kicker">{tr("Explore Kenya")}</div>
          <div className="split">
            <h2>{tr("Featured safaris")}</h2>
            <a href="/packages">{tr("View all packages →")}</a>
          </div>
          {routes.length ? (
            <Featured />
          ) : (
            <a href="/book" className="btn">
              {tr("Request a custom quote")}
            </a>
          )}
        </section>
        {destinations.length > 0 && (
          <section className="shelf">
            <div className="split">
              <h2>{tr("Destinations")}</h2>
              <a href="/destinations">{tr("Explore Kenya")} →</a>
            </div>
            <div className="atlas">
              {destinations.slice(0, 4).map((d) => (
                <a key={d.slug} href={"/destinations/" + d.slug}>
                  {d.media ? (
                    <Photo id={d.media} />
                  ) : d.pic >= 0 ? (
                    <img
                      loading="lazy"
                      src={"/" + d.pic + ".webp"}
                      alt={tr(pics[d.pic])}
                    />
                  ) : null}
                  <span>
                    <small>{tr(regions[places.indexOf(d.place)] || "")}</small>
                    {d.title} ↗
                  </span>
                </a>
              ))}
            </div>
          </section>
        )}
        <section className="shelf">
          <div className="kicker">{tr("Experiences")}</div>
          <h2>{tr("Travel your way")}</h2>
          <div className="collections">
            {[
              [
                "Family safaris",
                "Shorter drives and time to explore together.",
                "/family-safaris",
              ],
              [
                "Wildlife",
                "Explore the plains and look for wildlife.",
                "/packages?activity=Wildlife",
              ],
              [
                "Beach",
                "Spend a few days by the Indian Ocean.",
                "/packages?activity=Beach",
              ],
              [
                "Unique packages",
                "Plan a birthday, honeymoon or surprise escape.",
                "/unique-packages",
              ],
              [
                "One-Day Trips",
                "Make the most of a single day.",
                "/one-day-trips",
              ],
              [
                "Culture",
                "Ask about a community-led visit.",
                "/packages?activity=Culture",
              ],
            ].map(([title, desc, url]) => (
              <a href={url} key={url}>
                <h3>
                  {tr(title)}
                  <ArrowUpRight size={20} />
                </h3>
                {tr(desc)}
              </a>
            ))}
          </div>
        </section>
        <section className="custom-plan">
          <div>
            <div className="kicker">{tr("Plan My Safari")}</div>
            <h2>{tr("Create your own itinerary")}</h2>
            <p>
              {tr(
                "Tell us where you would like to go, who is coming and what matters most.",
              )}
            </p>
          </div>
          <a className="btn" href="/book">
            {tr("Request a custom quote")}
          </a>
        </section>
        <section className="shelf">
          <h2>{tr("Why travel with Raffs?")}</h2>
          <p className="text">
            {tr(
              "Choose your pace, request changes and review your quote before availability is confirmed. Keep your reference to follow up with our team.",
            )}
          </p>
          <div className="links">
            <a href="/about">{tr("About Us")} →</a>
            <a href="/gallery">{tr("Gallery")} →</a>
          </div>
          <Feedback />
          <Published kind="testimonial" />
        </section>
        <section id="questions" className="shelf">
          <div className="split">
            <h2>{tr("Planning questions")}</h2>
            <a href="/blog">{tr("Travel guides")} →</a>
          </div>
          {[
            [
              "Can I change the route?",
              "Share your preferred stops and dates in the enquiry form.",
            ],
            [
              "Does a quote reserve my trip?",
              "No. A reservation requires availability checks and a separate confirmation.",
            ],
            [
              "How do I follow my enquiry?",
              "Sign in with the same email and link this reference to track replies.",
            ],
          ].map(([a, b]) => (
            <details key={a}>
              <summary>{tr(a)}</summary>
              <p>{tr(b)}</p>
            </details>
          ))}
          <Published kind="faq" />
          <div className="links">
            <a href="/book" className="btn">
              {tr("Plan My Safari")}
            </a>
            <a href="/contact">{tr("Get in Touch")} →</a>
          </div>
        </section>
      </div>
    </>
  );
}
