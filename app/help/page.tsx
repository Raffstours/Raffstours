import { getText } from "../locale";
import { Published } from "../published";
export const metadata = {
  title: "Help centre",
  alternates: { canonical: "/help" },
};
export default async function Help() {
  const tr = await getText();
  return (
    <section className="wrap block text help">
      <div className="kicker">Raffs Tours and Safaris</div>
      <h2 role="heading" aria-level={1}>
        {tr("Planning questions")}
      </h2>
      {[
        [
          "How do I follow my enquiry?",
          "Sign in with the same email and link this reference to track replies.",
        ],
        [
          "Does a quote reserve my trip?",
          "No. A reservation requires availability checks and a separate confirmation.",
        ],
        [
          "Price and park fees",
          "Request an itemised total for your dates, group, residency and room choices. Check which park entries and transfers are included.",
        ],
        [
          "Accommodation and transport",
          "Ask for the room layout, meals, luggage allowance and vehicle details. Confirm whether drives are private or shared.",
        ],
        [
          "Entry requirements",
          "Check eligibility and exemptions with the immigration authority for each traveller.",
        ],
        [
          "Children, pregnancy and mobility",
          "Tell us about access and seating needs. Confirm age limits before booking and discuss individual medical questions with a qualified clinician.",
        ],
        [
          "Dietary requests",
          "Ask for written confirmation from the accommodation provider before committing.",
        ],
        [
          "Payments, changes and refunds",
          "Online payment is unavailable. Ask for the applicable written conditions before accepting. Include your reference when requesting changes.",
        ],
        [
          "Insurance and packing",
          "Check activity cover and exclusions with your insurer. Confirm baggage limits for every leg.",
        ],
        [
          "Safety and emergency assistance",
          "Use local emergency services for urgent help. The enquiry form is not monitored as an emergency service.",
        ],
        [
          "Complaints and feedback",
          "Use the contact form to request a private follow-up. Do not include payment details or identity documents.",
        ],
      ].map(([q, a], i) => (
        <details key={q}>
          <summary>{tr(q)}</summary>
          <p>{tr(a)}</p>
          {i === 4 && <a href="https://etakenya.go.ke/">Kenya eTA ↗</a>}
        </details>
      ))}
      <Published kind="faq" />
      <div className="links">
        <a href="/contact">{tr("Contact Us")} →</a>
        <a href="/cancellations">{tr("Cancellation terms")}</a>
        <a href="/accessibility">{tr("Accessibility")}</a>
      </div>
    </section>
  );
}
