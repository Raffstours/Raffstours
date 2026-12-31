"use client";
import { useText } from "./language";

import { T, Picker } from "./language";
import { useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  UserRound,
  Phone,
  Menu,
  X,
  ArrowRight,
  ArrowLeft,
  Pause,
  Play,
  MapPin,
  CalendarDays,
  Users,
  ChevronDown,
  Search,
  Clock3,
} from "lucide-react";
import {
  nav,
  path,
  trips,
  places,
  parties,
  months,
  pics,
  posts,
  slug,
} from "./data";
export function Phones() {
  return (
    <div className="links">
      {["0112634313", "0790277008"].map((p) => (
        <a key={p} href={"tel:+254" + p.slice(1)}>
          {p === "0112634313" ? "+254 112 634 313" : "+254 790 277 008"}
        </a>
      ))}
    </div>
  );
}
export function Header({
  languages,
  hotels,
  whatsapp,
}: {
  languages: boolean;
  hotels: boolean;
  whatsapp: string;
}) {
  const tr = useText();
  const trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLElement>(null);

  const [open, set] = useState(false),
    url = usePathname();
  useEffect(() => {
    if (open) menu.current?.querySelector("a")?.focus();
  }, [open]);
  return (
    <header
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          menu.current?.querySelector("details")?.removeAttribute("open");
          set(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          const expanded = menu.current?.querySelector("details[open]");
          if (expanded) {
            expanded.removeAttribute("open");
            expanded.querySelector("summary")?.focus();
            return;
          }
        }
        if (e.key === "Escape" && open) {
          set(false);
          trigger.current?.focus();
        }
      }}
    >
      <div className="wrap bar">
        <a href="/">
          <img
            src="/logo.png"
            alt="Raffs Tours and Safaris"
            width="82"
            height="74"
          />
        </a>
        <nav ref={menu} id="main-menu" className={open ? "open" : ""}>
          {(hotels
            ? [...nav.slice(0, 4), "Hotel Booking", ...nav.slice(4)]
            : nav
          ).map((n) => (
            <a
              key={n}
              aria-current={
                url === (n === "Hotel Booking" ? "/hotels" : path(n))
                  ? "page"
                  : undefined
              }
              href={n === "Hotel Booking" ? "/hotels" : path(n)}
            >
              <T text={n} />
            </a>
          ))}
          <details className="more-nav">
            <summary>{tr("Explore")}</summary>
            <div>
              {[
                ["Plan My Safari", "/book"],
                ["Family safaris", "/family-safaris"],
                ["Unique packages", "/unique-packages"],
                ["Saved safaris", "/account?tab=saved"],
                ["Planning questions", "/help"],
                ["Call", "tel:+254112634313"],
              ].map(([label, link]) => (
                <a key={link} href={link}>
                  {tr(label)}
                </a>
              ))}
            </div>
          </details>
        </nav>
        {languages && <Picker />}
        <a className="profile" href="/account" aria-label={tr("My account")}>
          <UserRound size={23} />
        </a>
        <a
          className="btn call"
          aria-label={tr("Call") + " +254 112 634 313"}
          href="tel:+254112634313"
        >
          <Phone size={17} />
          +254 112 634 313
        </a>
        <button
          className="menu"
          ref={trigger}
          aria-controls="main-menu"
          aria-label={tr("Menu")}
          aria-expanded={open}
          onClick={() => set(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {/^254[0-9]{9}$/.test(whatsapp) &&
        !["/admin", "/book", "/contact", "/account"].includes(url) && (
          <a className="whatsapp" href={"https://wa.me/" + whatsapp}>
            WhatsApp
          </a>
        )}
    </header>
  );
}
export function Hero() {
  const tr = useText();
  const [i, go] = useState(0),
    [playing, set] = useState(false);
  useEffect(() => {
    const id = setTimeout(
      () => set(!matchMedia("(prefers-reduced-motion: reduce)").matches),
      0,
    );
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (playing) {
      const id = setInterval(() => go((n) => (n + 1) % 4), 10000);
      return () => clearInterval(id);
    }
  }, [playing]);
  return (
    <section className="hero">
      <img
        key={i}
        fetchPriority="high"
        className="scene"
        onError={(e) => {
          e.currentTarget.hidden = true;
        }}
        src={"/" + ["hero", 1, 2, 3][i] + ".webp"}
        alt={tr(i ? pics[i] : "Elephant at sunset on the Mara plains")}
      />
      <div className="wrap inside">
        <div className="copy">
          <div className="kicker">Raffs Tours and Safaris</div>
          <h1>
            {tr("To Travel")}
            <br />
            <em>{tr("is to Live")}</em>
          </h1>
          <p>
            <T text="From a day in Nairobi National Park to a family safari in the Maasai Mara, find a trip that fits your plans." />
          </p>
          <div className="actions">
            <a className="btn" href="/book">
              <T text="Plan My Safari" /> <ArrowRight size={19} />
            </a>
            <a className="btn outline" href="/packages">
              <T text="Explore Packages" />
            </a>
            <a className="touch" href="/contact">
              <T text="Get in Touch" />
            </a>
          </div>
        </div>
        <div className="controls">
          <div className="steps">
            {[0, 1, 2, 3].map((n) => (
              <button
                key={n}
                aria-label={tr("Slide") + " " + (n + 1)}
                aria-pressed={i === n}
                onClick={() => go(n)}
              />
            ))}
            <button
              aria-label={tr(playing ? "Pause" : "Play")}
              onClick={() => set(!playing)}
            >
              {playing ? <Pause size={15} fill="white" /> : <Play size={15} />}
            </button>
          </div>
          <span>
            <MapPin size={17} />
            {tr(
              [
                "Maasai Mara",
                "Amboseli",
                "Diani Beach",
                "Nairobi National Park",
              ][i],
            )}
            , Kenya
          </span>
          <button aria-label={tr("Previous")} onClick={() => go((i + 3) % 4)}>
            <ArrowLeft />
          </button>
          <button aria-label={tr("Next")} onClick={() => go((i + 1) % 4)}>
            <ArrowRight />
          </button>
        </div>
      </div>
    </section>
  );
}
export function Finder({
  q = {},
  more = false,
  destinations = places,
  year,
}: {
  q?: Record<string, string>;
  more?: boolean;
  destinations?: string[];
  year?: number;
}) {
  const tr = useText();
  return (
    <form action="/packages" className={"finder wrap " + (more ? "more" : "")}>
      {[
        destinations,
        months,
        parties,
        ...(more ? [["1 day", "3 days", "4 days"]] : []),
      ].map((opts, i) => {
        const Icon = [MapPin, CalendarDays, Users, Clock3][i],
          k = ["destination", "month", "party", "duration"][i];
        return (
          <label key={k}>
            <Icon />
            <span>
              <T
                text={
                  ["Destination", "Travel month", "Travellers", "Duration"][i]
                }
              />
              <select name={k} defaultValue={q[k]}>
                <option value="">
                  <T
                    text={
                      [
                        "Help me choose",
                        "When are you going?",
                        "Who’s travelling?",
                        "Any length",
                      ][i]
                    }
                  />
                </option>
                {opts.map((o) => (
                  <option key={o} value={o}>
                    {tr(o)}
                  </option>
                ))}
              </select>
            </span>
            <ChevronDown size={17} />
          </label>
        );
      })}
      {year && (
        <label>
          <span>
            {tr("Travel year")}
            <select name="year">
              <option value="">{tr("Flexible")}</option>
              {Array.from({ length: 6 }, (_, i) => (
                <option key={i}>{year + i}</option>
              ))}
            </select>
          </span>
          <ChevronDown size={17} />
        </label>
      )}
      {more && (
        <label>
          {tr("Budget (KES)")}
          <input
            type="number"
            min="1"
            placeholder={tr("For quote")}
            name="budget"
            defaultValue={q.budget}
          />
        </label>
      )}
      <button className="btn">
        <Search size={20} />
        <T text="Find Trips" />
      </button>
    </form>
  );
}
export function Cards({
  items = trips.slice(0, 3),
  query = "",
}: {
  items?: typeof trips;
  query?: string;
}) {
  const tr = useText();
  return (
    <div className="grid3">
      {items.map((t) => (
        <a className="card" key={t.name} href={t.url + query}>
          {[0, 1, 2, 5].includes(trips.indexOf(t)) ? (
            <img
              loading="lazy"
              src={"/" + t.pic + ".webp"}
              alt={tr(pics[t.pic])}
            />
          ) : (
            <div className="region-tile">{tr(t.place)}</div>
          )}
          <small>
            {tr(t.place)} ·{" "}
            {tr(t.days.length + " day" + (t.days.length === 1 ? "" : "s"))}
          </small>
          <h3>
            {tr(t.name)} <ArrowRight />
          </h3>
          {tr("Request a quote")}
        </a>
      ))}
    </div>
  );
}
export function Library({ blog }: { blog: boolean }) {
  const tr = useText();
  const [filter, filterBy] = useState("");
  const [term, set] = useState(""),
    ref = useRef<HTMLDialogElement>(null),
    [index, choose] = useState(0);
  const list = (
    blog
      ? posts.map(([cat, title, , n]) => [cat, title, trips[n].pic] as const)
      : pics.map((p, i) => [places[[0, 1, 2, 5][i]], p, i] as const)
  )
    .filter((a) => !filter || a[0] === filter)
    .filter((a) =>
      [...a, ...a.map((v) => tr(String(v)))]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()),
    );
  return (
    <>
      <label className="library-filter">
        {tr(blog ? "Category" : "Destination")}
        <select value={filter} onChange={(e) => filterBy(e.target.value)}>
          <option value="">{tr("Any")}</option>
          {[
            ...new Set(
              blog
                ? posts.map((p) => p[0])
                : [0, 1, 2, 5].map((i) => places[i]),
            ),
          ].map((x) => (
            <option key={x} value={x}>
              {tr(x)}
            </option>
          ))}
        </select>
      </label>
      <input
        type="search"
        placeholder={tr("Search by topic or destination")}
        aria-label={tr("Search")}
        onChange={(e) => set(e.target.value)}
      />
      <div className="grid3">
        {list.map(([cat, title, n]) => (
          <article key={title}>
            <button
              className="photo"
              onClick={() => {
                choose(n);
                ref.current?.showModal();
              }}
            >
              <img src={"/" + n + ".webp"} alt={tr(pics[n])} />
            </button>
            {tr(cat)}
            <h3>
              {blog ? (
                <a href={"/blog/" + slug(title)}>{tr(title)}</a>
              ) : (
                tr(title)
              )}
            </h3>
            {!blog && (
              <a href={"/" + n + ".webp"}>{tr("Open image to share ↗")}</a>
            )}
          </article>
        ))}
      </div>
      {!list.length && tr("No matches. Try another search.")}
      <dialog ref={ref} aria-label={tr("Gallery")}>
        <button aria-label={tr("Close")} onClick={() => ref.current?.close()}>
          <X />
        </button>
        <img src={"/" + index + ".webp"} alt={tr(pics[index])} />
        {tr(pics[index])} · {tr("Illustrative preview")}
      </dialog>
    </>
  );
}
