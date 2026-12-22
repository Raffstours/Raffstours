import { store } from "./store";
export const dynamic = "force-dynamic";
export default async function robots() {
  const { preview } = await store();
  return {
    rules: {
      userAgent: "*",
      disallow: preview
        ? ["/"]
        : [
            "/api/",
            "/book",
            "/admin",
            "/account",
            "/files/",
            "/referrals",
            "/newsletter",
          ],
    },
    sitemap: "https://raffstours.com/sitemap.xml",
  };
}
