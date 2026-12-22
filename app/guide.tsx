import { getText } from "./locale";
import { options, store, now } from "./store";
import { places } from "./data";
import { Converter } from "./tools";
export async function Guide({ place }: { place: string }) {
  const tr = await getText();
  const { conf } = await store(),
    config = await options();
  const i = places.indexOf(place);
  const weather =
    config.weather === "on" && i >= 0
      ? await conditions(conf("WEATHER_URL"), place)
      : null;
  const fx = config.currency === "on" ? await rate(conf("FX_URL")) : null;
  return (
    <>
      {weather && (
        <p>
          {tr(place)} · {weather.c} °C · {weather.summary} {tr("· Updated")}{" "}
          {weather.time}
        </p>
      )}
      {fx && <Converter usd={fx.usd} eur={fx.eur} time={fx.time} />}
    </>
  );
}
async function data(url: string) {
  if (!url.startsWith("https://")) return null;
  try {
    const r = await fetch(url, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return null;
    return (await r.json()) as Record<string, string | number>;
  } catch {
    return null;
  }
}
async function conditions(url: string, place: string) {
  const v = await data(url.replace("{place}", encodeURIComponent(place)));
  if (
    !v ||
    typeof v.c !== "number" ||
    typeof v.summary !== "string" ||
    typeof v.time !== "string" ||
    !(Math.abs(Date.parse(v.time) - now() * 1000) < 10800000)
  )
    return null;
  return { c: v.c, summary: v.summary, time: v.time };
}
async function rate(url: string) {
  const v = await data(url);
  if (
    !v ||
    typeof v.usd !== "number" ||
    v.usd <= 0 ||
    typeof v.eur !== "number" ||
    v.eur <= 0 ||
    typeof v.time !== "string" ||
    !(Math.abs(Date.parse(v.time) - now() * 1000) < 172800000)
  )
    return null;
  return { usd: v.usd, eur: v.eur, time: v.time };
}
