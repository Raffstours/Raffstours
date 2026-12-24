import { cache } from "react";
import { store, DocumentData } from "./store";
const paths: Record<string, string> = {
  destination: "destinations",
  post: "blog",
  gallery: "gallery",
  experience: "unique-packages",
  hotel: "hotels",
};
export function publicPath(kind: string, slug: string, body: string) {
  if (kind === "package")
    return (
      "/" +
      (days(body).length === 1 ? "one-day-trips" : "packages") +
      "/" +
      slug
    );
  if (
    kind === "page" &&
    [
      "about",
      "terms",
      "privacy",
      "cancellations",
      "family-safaris",
      "unique-packages",
    ].includes(slug)
  )
    return "/" + slug;
  return Object.hasOwn(paths, kind)
    ? "/" + paths[kind] + "/" + slug
    : "/stories/" + kind + "-" + slug;
}
export const days = (body: string) =>
  body
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
export const findLive = cache(async (path: string) => {
  const components = path.split("/");
  const slug = components.at(-1);
  if (!slug || components.length > 3) return null;
  const { all } = await store();
  const rows = await all<{ id: string; kind: string; live: string }>(
    "SELECT id,kind,live FROM content WHERE slug=? AND live IS NOT NULL",
    slug,
  );
  return (
    rows.find(
      (r) =>
        publicPath(r.kind, slug, (JSON.parse(r.live) as DocumentData).body) ===
        path,
    )?.id || null
  );
});
