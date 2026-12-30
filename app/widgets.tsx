"use client";
import { useText } from "./language";

import Script from "next/script";
import { useEffect, useState, useRef } from "react";
import { personal } from "./work";
import { places } from "./data";
export function Human({ site }: { site: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || !site || !box.current) return;
    const api = (
      window as Window & {
        turnstile?: {
          render: (
            el: HTMLElement,
            options: { sitekey: string; size: string },
          ) => string;
          remove: (id: string) => void;
        };
      }
    ).turnstile;
    const id = api?.render(box.current, { sitekey: site, size: "flexible" });
    return () => {
      if (id) api?.remove(id);
    };
  }, [ready, site]);
  return site ? (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      <div ref={box} />
    </>
  ) : null;
}
export function Planner({ initial }: { initial: string[] }) {
  const tr = useText();
  const [days, set] = useState(initial),
    [choice, pick] = useState(places[0]),
    drag = useRef(0);
  function move(i: number, j: number) {
    const a = [...days];
    a.splice(j, 0, ...a.splice(i, 1));
    set(a);
  }
  return (
    <form className="panel" action={personal}>
      <h3>{tr("Itinerary builder")}</h3>
      <p>{tr("Drag a stop or use the arrows to change the order.")}</p>
      {days.map((day, i) => (
        <div
          key={i}
          draggable
          onDragStart={() => (drag.current = i)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => move(drag.current, i)}
          className="line"
        >
          <input type="hidden" name="day" value={day} />
          {tr("Day")} {i + 1} · {tr(day)}
          <button
            type="button"
            aria-label={tr("Move up")}
            disabled={!i}
            onClick={() => move(i, i - 1)}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={tr("Move down")}
            disabled={i === days.length - 1}
            onClick={() => move(i, i + 1)}
          >
            ↓
          </button>
          <button
            type="button"
            aria-label={tr("Remove stop")}
            onClick={() => set(days.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <select
        aria-label={tr("Destination")}
        onChange={(e) => pick(e.target.value)}
      >
        {places.map((p) => (
          <option key={p} value={p}>
            {tr(p)}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={days.length >= 30}
        onClick={() => set([...days, choice])}
      >
        {tr("+ Add day")}
      </button>
      <button className="btn" name="action" value="plan">
        {tr("Save itinerary")}
      </button>
      {days.length > 0 && (
        <a href={"/book?plan=" + encodeURIComponent(days.join(" → "))}>
          {tr("Request custom quote →")}
        </a>
      )}
    </form>
  );
}
export function Access() {
  const tr = useText();
  const [open, set] = useState(false);
  useEffect(() => {
    for (const k of ["contrast", "large"])
      document.documentElement.classList.toggle(
        k,
        localStorage.getItem(k) === "yes",
      );
  }, []);
  return (
    <div>
      <button onClick={() => set(!open)} aria-expanded={open}>
        {tr("Reading preferences")}
      </button>
      {open &&
        ["contrast", "large"].map((k) => (
          <button
            key={k}
            onClick={() =>
              localStorage.setItem(
                k,
                document.documentElement.classList.toggle(k) ? "yes" : "no",
              )
            }
          >
            {k === "large" ? tr("Larger text") : tr("High contrast")}
          </button>
        ))}
    </div>
  );
}
