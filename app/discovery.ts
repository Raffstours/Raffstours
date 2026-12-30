import { months } from "./data";
export const attributes = {
  style: ["Private", "Shared"],
  accommodation: ["Camping", "Tented camp", "Lodge", "Hotel"],
  activity: [
    "Wildlife",
    "Beach",
    "Hiking",
    "Culture",
    "Cycling",
    "Boat ride",
    "Photography",
    "Team building",
  ],
  access: ["Step-free access", "Wheelchair access", "Accessible bathroom"],
};
export type Traits = Partial<Record<keyof typeof attributes, string[]>>;
export const filterKeys = [
  "search",
  "departure",
  "destination",
  "region",
  "party",
  "month",
  "year",
  "date",
  "duration",
  "adults",
  "children",
  "style",
  "accommodation",
  "pickup",
  "access",
  "activity",
  "availability",
  "budget",
  "currency",
  "basis",
  "sort",
];
export function filters(input: Record<string, string>) {
  const params = new URLSearchParams();
  for (const k of filterKeys) {
    const v = input[k];
    if (typeof v === "string" && v.trim())
      params.set(k, v.trim().slice(0, 120));
  }
  return params;
}
export function bookingParams(input: Record<string, string>) {
  const params = filters(input);
  for (const k of ["search", "sort", "availability"]) params.delete(k);
  if (input.date) {
    params.set(
      "month",
      months[Number(input.date.slice(5, 7)) - 1] || "Flexible",
    );
    params.set("year", input.date.slice(0, 4));
  }
  return params;
}
const synonyms: Record<string, string> = {
  masai: "maasai",
  simba: "lion",
  tembo: "elephant",
  velo: "bicycle",
  baiskeli: "bicycle",
  enfants: "children",
  watoto: "children",
  coast: "beach",
  coastal: "beach",
  plage: "beach",
  pwani: "beach",
  cycling: "bicycle",
  bike: "bicycle",
  biking: "bicycle",
  kids: "children",
  family: "children",
  families: "children",
  elephants: "elephant",

  hike: "hiking",
  walk: "hiking",
  trek: "hiking",
  safaris: "safari",
  lions: "lion",
  photographs: "photography",
  cultural: "culture",
  faune: "wildlife",
  wanyama: "wildlife",
};
function tokens(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mark}|[’']/gu, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((t) => (Object.hasOwn(synonyms, t) ? synonyms[t] : t));
}
export function relevance(query: string, title: string, body: string) {
  const words = tokens(query),
    head = tokens(title),
    text = tokens(body);
  if (!words.length) return query ? 0 : 1;
  let score = 1;
  for (const word of words) {
    if (head.some((t) => t.startsWith(word))) score += 5;
    else if (text.some((t) => t.startsWith(word))) score++;
    else return 0;
  }
  return score;
}
export const comparisonPath = (paths: string[]) =>
  "/packages?" + new URLSearchParams({ compare: paths.join(",") });
