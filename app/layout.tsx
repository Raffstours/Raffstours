import { getText } from "./locale";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./style.css";
import "./portal.css";
import "./discovery.css";
import "./catalogue.css";
import { Access } from "./widgets";
import { Header, Phones } from "./ui";
import { cookies } from "next/headers";
import { Languages } from "./language";
import { options, store } from "./store";
import { Newsletter, Consent } from "./extras";
import { nav, path } from "./data";
export async function generateMetadata() {
  const tr = await getText();
  return {
    metadataBase: new URL("https://raffstours.com"),
    title: {
      default: "Raffs Tours and Safaris | Kenya",
      template: "%s | Raffs Tours and Safaris",
    },
    description: tr(
      "Plan a Kenyan safari, a family beach escape or a day trip with Raffs Tours and Safaris.",
    ),
    alternates: { canonical: "/" },
    openGraph: { images: ["/hero.webp"] },
    icons: { icon: "/logo.png" },
  };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tr = await getText();
  const config = await options(),
    { conf, preview } = await store();
  const lang =
    config.locale !== "off" ? (await cookies()).get("lang")?.value : "en";
  const language = lang === "fr" || lang === "sw" ? lang : "en";
  const social = ["Facebook", "Instagram", "TikTok", "X"]
    .map((n) => ({ name: n, url: conf(n.toUpperCase() + "_URL") }))
    .filter((o) => o.url.startsWith("https://"));
  return (
    <html lang={language}>
      <body>
        {preview && <meta name="robots" content="noindex,nofollow" />}
        <Languages lang={language}>
          <a className="skip" href="#main">
            {tr("Skip to content")}
          </a>
          <Header
            languages={config.locale !== "off"}
            hotels={config.hotel === "on"}
            whatsapp={conf("WHATSAPP")}
          />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <footer>
            <div className="wrap">
              <img
                width="110"
                height="100"
                src="/logo.png"
                alt="Raffs Tours and Safaris"
              />
              <p>{tr("To Travel is to Live")}</p>
              <Phones />
              <div className="links">
                <a href="/account">{tr("My account")}</a>
                <a href="/accessibility">{tr("Accessibility")}</a>
                <a href="/help">{tr("Planning questions")}</a>
                <a href="/sitemap.xml">{tr("Site map")}</a>
                <a href="/admin">{tr("Staff sign in")}</a>
                {(config.accessibility === "on" ||
                  (!config.accessibility && preview)) && <Access />}
              </div>
              <div className="links">
                {[
                  ...nav,
                  "Family Safaris",
                  "Unique Packages",
                  "Privacy",
                  "Terms",
                  "Cancellations",
                ].map((n) => (
                  <a key={n} href={path(n)}>
                    {tr(n)}
                  </a>
                ))}
              </div>
              {config.newsletter === "on" && (
                <Newsletter site={conf("TURNSTILE_SITE")} />
              )}
              {config.social === "on" && (
                <div className="links">
                  {social.map((s) => (
                    <a key={s.name} href={s.url}>
                      {s.name}
                    </a>
                  ))}
                </div>
              )}
              {config.analytics === "on" && conf("GA_ID") && (
                <Consent id={conf("GA_ID")} />
              )}
              {config.chat === "on" &&
                conf("CHAT_URL").startsWith("https://") && (
                  <a className="save" href={conf("CHAT_URL")}>
                    {tr("Live chat")}
                  </a>
                )}
              <small>
                {tr(
                  "© Raffs Tours and Safaris · Preview imagery generated with AI",
                )}
              </small>
            </div>
          </footer>
        </Languages>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "TravelAgency",
              name: "Raffs Tours and Safaris",
              url: "https://raffstours.com",
              telephone: ["+254112634313", "+254790277008"],
            }),
          }}
        />
      </body>
    </html>
  );
}
