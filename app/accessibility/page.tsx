import { getText } from "../locale";
export const metadata = {
  title: "Accessibility",
  alternates: { canonical: "/accessibility" },
};
export default async function Access() {
  const tr = await getText();
  return (
    <section className="wrap block text">
      <h2 role="heading" aria-level={1}>
        {tr("Accessibility")}
      </h2>
      <p>
        {tr(
          "Use Tab to reach the skip link. Escape closes the menu or image viewer. You can pause the slideshow and use browser zoom.",
        )}
      </p>
      <p>
        {tr(
          "Trip access varies by route, vehicle and room. Tell us your requirements so the team can check individual arrangements.",
        )}
      </p>
      <p>
        {tr(
          "If a page is difficult to use, send us the page address and your preferred way to receive help.",
        )}
      </p>
      <a className="btn" href="/contact">
        {tr("Send private feedback")}
      </a>
    </section>
  );
}
