export const accommodation = [
  "Flexible",
  "Camping",
  "Tented camp",
  "Lodge",
  "Hotel",
] as const;
export const currencies = ["KES", "USD", "EUR", "GBP"] as const;
export const bases = ["Whole group", "Per person"] as const;

export function cleanContact(raw: string) {
  const value = raw.trim();
  return value.includes("@")
    ? value.toLowerCase()
    : value.replace(/[ ().-]/g, "");
}
export function currentStatus(
  status: string,
  hold: string | null,
  expires: number | null,
  now: number,
) {
  const inventory = hold === "held" && (expires ?? 0) <= now ? "expired" : hold;
  return {
    status:
      (status === "held" || (status === "quoted" && !!hold)) &&
      inventory !== "held"
        ? inventory || "expired"
        : status,
    holdStatus: inventory,
    held: inventory === "held",
    expires: inventory === "held" ? expires : null,
  };
}
export const statusLabels: Record<string, string> = {
  new: "Request received",
  reviewing: "Under review",
  quoted: "Quote prepared",
  held: "Temporary hold",
  expired: "Hold expired",
  confirmed: "Reservation confirmed",
  cancelled: "Cancelled",
  completed: "Trip completed",
  resolved: "Enquiry resolved",
  released: "Hold released",
};
