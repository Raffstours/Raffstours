"use client";
import { useText } from "./language";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Human } from "./widgets";
import { subscribe } from "./subscribe";
export function Share({ path }: { path?: string } = {}) {
  const tr = useText();
  const [label, set] = useState("Share");
  return (
    <button
      className="save"
      onClick={async () => {
        try {
          const url = location.origin + (path || location.pathname);
          if (navigator.share) await navigator.share({ url });
          else {
            await navigator.clipboard.writeText(url);
            set("Link copied");
          }
        } catch {
          set("Use your browser to share");
        }
      }}
    >
      {tr(label)}
    </button>
  );
}
export function Testimonials({
  entries,
}: {
  entries: {
    title: string;
    body: string;
    profile?: import("./product").Profile;
  }[];
}) {
  const tr = useText();
  const [i, set] = useState(0);
  return (
    <section className="panel block">
      <h3>{tr("Traveller stories")}</h3>
      <blockquote aria-live="polite">
        {entries[i].body}
        <p>— {entries[i].title}</p>
        <a href={entries[i].profile?.source}>
          {entries[i].profile?.author} · {entries[i].profile?.checked}
        </a>
        <p>{entries[i].profile?.response}</p>
      </blockquote>
      <button
        className="save"
        onClick={() => set((i + entries.length - 1) % entries.length)}
      >
        {tr("Previous")}
      </button>
      <button className="save" onClick={() => set((i + 1) % entries.length)}>
        {tr("Next")}
      </button>
    </section>
  );
}
export function Estimator({ rate }: { rate: number }) {
  const tr = useText();
  const [count, set] = useState(2);
  return (
    <div>
      <label>
        {tr("Travellers")}
        <input
          type="number"
          min="1"
          max="500"
          value={count}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      {count > 0 && count <= 500 && Number.isInteger(count) && (
        <p>
          {tr("Indicative group total · KES")}{" "}
          {((rate * count) / 100).toLocaleString("en-KE")} {tr("before extras")}
        </p>
      )}
    </div>
  );
}
export function Newsletter({ site }: { site: string }) {
  const tr = useText();
  const path = usePathname(),
    [prompt, show] = useState(false);
  useEffect(() => {
    if (
      !["/", "/blog", "/gallery", "/destinations"].includes(path) ||
      Number(localStorage.raffsDismiss) > Date.now()
    )
      return;
    const t = setTimeout(() => show(true), 30000);
    return () => clearTimeout(t);
  }, [path]);
  return (
    <form className={prompt ? "prompt text" : "text"} action={subscribe}>
      {prompt && (
        <button
          type="button"
          onClick={() => {
            localStorage.raffsDismiss = Date.now() + 30 * 86400000;
            show(false);
          }}
        >
          {tr("Dismiss")}
        </button>
      )}
      <h3>{tr("Safari notes")}</h3>
      <label>
        {tr("Email address")}
        <input type="email" name="email" required />
      </label>
      <label>
        <input required type="checkbox" name="consent" />{" "}
        {tr("I agree to receive travel updates by email.")}
      </label>
      <Human site={site} />
      <button>{tr("Subscribe")}</button>
    </form>
  );
}
export function Consent({ id }: { id: string }) {
  const tr = useText();
  const [state, set] = useState("loading");
  useEffect(() => {
    const s = localStorage.raffsAnalytics || "";
    const timer = setTimeout(() => set(s), 0);
    if (
      !/^\/(account|admin|newsletter|referrals|files)(\/|$)/.test(
        location.pathname,
      ) &&
      s === "yes" &&
      /^G-[A-Z0-9]+$/.test(id)
    ) {
      const w = window as Window & { dataLayer?: unknown[] };
      w.dataLayer = w.dataLayer || [];
      const tag: (...args: unknown[]) => void = function () {
        // The Google tag expects an arguments object for each command.
        w.dataLayer!.push(arguments);
      };
      const script = document.createElement("script");
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
      document.head.appendChild(script);
      tag("js", new Date());
      tag("config", id, {
        page_location: location.origin + location.pathname,
        page_referrer: "",
      });
      if (["/packages", "/one-day-trips"].includes(location.pathname))
        tag("event", "view_item_list");
      if (location.pathname === "/book") tag("event", "begin_checkout");
      if (/^\/(packages|one-day-trips)\//.test(location.pathname))
        tag("event", "view_item");
      const done = () => tag("event", "generate_lead");
      window.addEventListener("raffs-request", done, { once: true });
      return () => {
        clearTimeout(timer);
        window.removeEventListener("raffs-request", done);
      };
    }
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <div>
      {!state ? (
        <>
          <p>{tr("Allow anonymous usage analytics?")}</p>
          {["yes", "no"].map((v) => (
            <button
              key={v}
              onClick={() => {
                localStorage.raffsAnalytics = v;
                location.reload();
              }}
            >
              {tr(v)}
            </button>
          ))}
        </>
      ) : (
        <button onClick={() => set("")}>{tr("Cookie preferences")}</button>
      )}
    </div>
  );
}
