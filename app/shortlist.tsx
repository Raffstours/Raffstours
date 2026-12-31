"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Heart, Columns2, Printer } from "lucide-react";
import { useText } from "./language";
import { comparisonPath } from "./discovery";
import { saveChoices } from "./work";

const picks = "raffsCompare",
  saved = "raffsGuestTrips";
const changed = "raffs-shortlist";
function read(key: string) {
  try {
    return localStorage.getItem(key) || "[]";
  } catch {
    return "[]";
  }
}
function list(value: string): string[] {
  try {
    const a = JSON.parse(value);
    if (Array.isArray(a))
      return [...new Set<string>(a.filter((x) => typeof x === "string"))];
  } catch {}
  return [];
}
function write(key: string, values: string[]) {
  localStorage.setItem(key, JSON.stringify(values));
  window.dispatchEvent(new Event(changed));
}
function subscribe(fn: () => void) {
  window.addEventListener(changed, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(changed, fn);
    window.removeEventListener("storage", fn);
  };
}
function useList(key: string) {
  return list(
    useSyncExternalStore(
      subscribe,
      () => read(key),
      () => "[]",
    ),
  );
}
function toggle(a: string[], v: string) {
  return a.includes(v) ? a.filter((i) => i !== v) : [...a, v];
}

export function TripTools({
  name,
  url,
  account,
}: {
  name: string;
  url: string;
  account: boolean | null;
}) {
  const tr = useText(),
    router = useRouter(),
    compare = useList(picks),
    guest = useList(saved);
  const [error, report] = useState(""),
    [busy, wait] = useState(false);
  const kept = account ?? guest.includes(name),
    selected = compare.includes(url);
  async function save() {
    report("");
    wait(true);
    try {
      if (account === null) write(saved, toggle(list(read(saved)), name));
      else {
        const result = await saveChoices([name], kept);
        if (!result.length) throw Error();
        router.refresh();
      }
    } catch {
      report("Could not save changes. Please try again.");
    } finally {
      wait(false);
    }
  }
  function choose() {
    report("");
    const next = toggle(list(read(picks)), url);
    if (next.length > 3)
      return report("Compare up to three trips. Remove one first.");
    try {
      write(picks, next);
    } catch {
      report("Allow browser storage to compare trips.");
    }
  }
  return (
    <div className="trip-tools">
      <button type="button" disabled={busy} onClick={save} aria-pressed={kept}>
        <Heart size={17} fill={kept ? "currentColor" : "none"} />
        {tr(kept ? "Saved" : "Save trip")}
      </button>
      <button type="button" aria-pressed={selected} onClick={choose}>
        <Columns2 size={17} />
        {tr(selected ? "Remove from comparison" : "Compare")}
      </button>
      {kept && account === null && (
        <a href="/account?tab=saved">
          {tr("Saved on this device · Sign in to sync")}
        </a>
      )}
      {error && <span role="alert">{tr(error)}</span>}
    </div>
  );
}
export function CompareBar() {
  const tr = useText(),
    compare = useList(picks);
  return compare.length ? (
    <div className="compare-bar">
      <a href={comparisonPath(compare)}>
        {tr("Compare trips")} ({compare.length}/3) →
      </a>
      <button onClick={() => write(picks, [])}>{tr("Clear")}</button>
    </div>
  ) : null;
}
export function SyncSaved() {
  const tr = useText(),
    router = useRouter(),
    [failure, fail] = useState(false);
  useEffect(() => {
    async function sync() {
      const names = list(read(saved));
      if (!names.length) return;
      try {
        const added = await saveChoices(names, false);
        write(
          saved,
          list(read(saved)).filter((n) => !added.includes(n)),
        );
        if (added.length) router.refresh();
        fail(added.length !== names.length);
      } catch {
        fail(true);
      }
    }
    void sync();
  }, [router]);
  return failure ? (
    <p role="alert">
      {tr("Some trips remain on this device. Reload to retry.")}
    </p>
  ) : null;
}
export function PrintTrip({ quote = false }: { quote?: boolean } = {}) {
  const tr = useText();
  return (
    <button className="save" onClick={() => window.print()}>
      <Printer size={17} />
      {tr(quote ? "Print or save as PDF" : "Print itinerary")}
    </button>
  );
}
