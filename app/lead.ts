// Only expose the same actions that the server can accept.
export function leadActions(status: string, general: boolean) {
  if (status === "cancelled" || status === "completed" || status === "resolved")
    return [];
  if (general)
    return status === "new" ? ["reviewing", "resolved"] : ["resolved"];
  switch (status) {
    case "new":
      return ["reviewing", "cancelled"];
    case "reviewing":
      return ["cancelled"];
    case "held":
    case "quoted":
      return ["confirmed", "cancelled"];
    case "confirmed":
      return ["completed", "cancelled"];
    default:
      return [];
  }
}
