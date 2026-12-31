import { nav, path } from "./data";
import { store, options } from "./store";
import { publicPath } from "./catalog";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const hotel = (await options()).hotel === "on";
  const rows = await (
    await store()
  ).all<{ kind: string; slug: string; body: string }>(
    "SELECT kind,slug,json_extract(live,'$.body') body FROM content WHERE live IS NOT NULL",
  );
  const urls = new Set([
    ...nav.map(path),
    ...rows
      .filter((r) => hotel || r.kind !== "hotel")
      .map((r) => publicPath(r.kind, r.slug, r.body)),
    ...(hotel ? ["/hotels"] : []),
    "/family-safaris",
    "/unique-packages",
    "/privacy",
    "/terms",
    "/accessibility",
    "/help",
    "/cancellations",
  ]);
  return [...urls].map((p) => ({ url: "https://raffstours.com" + p }));
}
