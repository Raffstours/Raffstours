export const roles = ["agent", "editor", "support", "operations", "finance"];
export const checks = [
  "Check travel documents",
  "Review pickup arrangements",
  "Confirm luggage limits",
  "Discuss access or dietary needs",
  "Save briefing offline",
];
export const briefing = {
  pickup: "Pickup time and meeting point",
  driver: "Driver",
  guide: "Guide",
  languages: "Languages",
  vehicle: "Vehicle identifier",
  stay: "Lodging and room allocation",
  brief: "Traveller briefing",
};
export type Assignment = Record<keyof typeof briefing, string> & {
  seats: number;
  ref: string;
  updated: string;
};
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
  "X-Content-Type-Options": "nosniff",
};
export const csv = (rows: (string | number | null)[][]) =>
  rows
    .map((row) =>
      row
        .map((v) => {
          const s = String(v ?? "").replace(/[\r\n\t]/g, " ");
          return (
            '"' +
            (/^[\s\uFEFF]*[=+@-]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
export const costCategories = [
  "Supplier",
  "Transport",
  "Accommodation",
  "Park fees",
  "Other",
];
