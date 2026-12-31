import { z } from "zod";
export const sections = {
  "Editorial review": {
    summary: "Short description",
    category: "Category",
    author: "Public author or review source",
    checked: "Last checked",
    source: "Public source URL",
    credit: "Media credit",
    transcript: "Video transcript",
    response: "Staff response",
  },
  "Trip at a glance": {
    highlights: "Highlights",
    nights: "Nights",
    route: "Route",
    map: "Approved public map URL",
    drop: "Drop-off",
    level: "Physical level",
    ages: "Age policy",
    group: "Group limits",
    start: "Start city",
    end: "End city",
  },
  "Accommodation and transport": {
    rooms: "Accommodation and room types",
    meals: "Meals",
    vehicle: "Vehicle and seat capacity",
    guide: "Guide and languages",
    bags: "Luggage limits",
    transfers: "Airport transfers",
  },
  "Travel preparation": {
    mobility: "Mobility and access",
    diet: "Dietary requests",
    safety: "Safety and suitability",
    insurance: "Insurance and arrival",
    conditions: "Travel constraints",
  },
  "Price conditions": {
    occupancy: "Occupancy and eligibility",
    fees: "Taxes, park fees and mandatory extras",
    supplements: "Single and child supplements",
    optional: "Optional activities and costs",
    policy: "Payment and cancellation terms version",
    changes: "Changes and refunds",
    validUntil: "Price valid until",
  },
  "Destination guide": {
    region: "Region",
    why: "Why visit",
    attractions: "Attractions and wildlife",
    season: "Season and weather",
    length: "Suggested length",
    arrival: "Getting there",
    drives: "Approximate travel times",
    family: "Family considerations",
    entry: "Entry fees and currency",
    tips: "Guest tips",
    combos: "Combine with",
  },
  "About Raffs": {
    history: "Our story",
    mission: "Our mission",
    team: "Team and qualifications",
    fleet: "Fleet and local partners",
    licence: "Registration and licences",
    practice: "Responsible travel practices",
  },
};
export const daily = [
  "Route",
  "Approximate travel times",
  "Activities",
  "Meals",
  "Accommodation",
  "Physical level",
  "Optional activities",
  "Free time",
  "Alternative plan",
];
export const tariff = [
  "Season",
  "Start",
  "End",
  "Currency",
  "Amount",
  "Basis",
  "Traveller eligibility",
];
export type Profile = Record<string, string>;
export const columns = (line: string) => line.split("|").map((s) => s.trim());
export function readProfile(f: FormData) {
  const keys = [
    ...Object.values(sections).flatMap((section) => Object.keys(section)),
    "daily",
    "rates",
    "faq",
    "conceptDays",
  ];
  return Object.fromEntries(
    keys
      .map((k) => [k, String(f.get("profile_" + k) || "").trim()] as const)
      .filter(([, v]) => v),
  );
}
export const lines = (s?: string) =>
  (s || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
export function verifiedPrice(
  p: { price: number; profile?: Profile },
  today: string,
) {
  const a = p.profile;
  return a?.checked &&
    a.checked <= today &&
    a.validUntil >= today &&
    a.fees &&
    a.occupancy &&
    a.policy
    ? p.price
    : 0;
}
export function rateValid(r: string) {
  const cells = columns(r),
    [season, start, end, currency, amount, basis, eligibility] = cells;
  return (
    cells.length === 7 &&
    !!season &&
    !!eligibility &&
    z.iso.date().safeParse(start).success &&
    z.iso.date().safeParse(end).success &&
    end >= start &&
    ["KES", "USD", "GBP", "EUR"].includes(currency) &&
    /^\d{1,8}(\.\d{1,2})?$/.test(amount) &&
    Number(amount) > 0 &&
    ["person", "room", "group", "vehicle"].includes(basis)
  );
}
export function issue(
  kind: string,
  p: {
    title: string;
    body: string;
    media: string;
    album: string[];
    profile: Profile;
    price: number;
    extra: string;
    translations: Record<string, Record<string, string>>;
  },
  today: string,
) {
  const a = p.profile;
  if (!z.iso.date().safeParse(a.checked).success || a.checked > today)
    return "Enter the actual review date";
  if (a.map && !z.url({ protocol: /^https$/ }).safeParse(a.map).success)
    return "Use an HTTPS map link";
  if (a.source && !z.url({ protocol: /^https$/ }).safeParse(a.source).success)
    return "Use an HTTPS source";
  if ((p.media || p.album.length) && !a.credit)
    return "Add media credits and confirm permission";
  if (
    kind === "gallery" &&
    p.extra &&
    (!a.transcript || !/^[-_a-zA-Z0-9]{11}$/.test(p.extra))
  )
    return "Add the video ID and approved transcript";
  if (["post", "testimonial"].includes(kind) && !a.author)
    return "Enter the public author or source";
  if (kind === "testimonial" && !a.source)
    return "Provide the authorized review source";
  if (p.body.includes("Planning concept only."))
    return "Replace the planning brief with the approved itinerary";
  if (kind === "package") {
    const n = lines(p.body).length;
    if (a.conceptDays && Number(a.conceptDays) !== n)
      return "Check the planned number of days";
    if (a.nights && !/^\d{1,3}$/.test(a.nights)) return "Check nights";
    if (
      a.daily &&
      (lines(a.daily).length !== n ||
        lines(a.daily).some((r) => columns(r).length > daily.length))
    )
      return "Use one detail row per itinerary day";
    if (
      Object.values(p.translations).some(
        (v) => v.body && lines(v.body).length !== n,
      )
    )
      return "Translated itineraries must have the same day count";
  }
  if (
    lines(a.faq).some(
      (r) => columns(r).length !== 2 || columns(r).some((c) => !c),
    )
  )
    return "Check each question and answer";
  if (
    (a.rates || p.price) &&
    (!a.occupancy ||
      !a.fees ||
      !a.policy ||
      !z.iso.date().safeParse(a.validUntil).success ||
      a.validUntil < today ||
      lines(a.rates).some((r) => !rateValid(r)))
  )
    return "Check rates, validity, eligibility, mandatory fees and terms";
}
