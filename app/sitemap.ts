import { nav, path } from "./data";
import { store } from "./store";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const rows = await (
    await store()
  ).all<{ id: string }>("SELECT id FROM content WHERE live IS NOT NULL");
  return [
    ...nav.map(path),
    ...rows.map((r) => "/stories/" + r.id),
    "/family-safaris",
    "/unique-packages",
    "/privacy",
    "/terms",
    "/cancellations",
  ].map((p) => ({ url: "https://raffstours.com" + p }));
}
