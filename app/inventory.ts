"use server";
import { requireUser, store } from "./store";
import { redirect } from "next/navigation";
export async function changeDeparture(form: FormData) {
  const user = await requireUser(["admin", "editor"]);
  const { sql, env } = await store(),
    id = String(form.get("id")),
    capacity = Number(form.get("capacity")),
    price = Math.round(Number(form.get("price")) * 100),
    active = Number(form.has("active"));
  const url = "/admin?tab=dates&notice=";
  if (
    !Number.isSafeInteger(price) ||
    price < 1 ||
    price > 1e9 ||
    !Number.isSafeInteger(capacity) ||
    capacity < 1 ||
    capacity > 500
  )
    redirect(
      url + encodeURIComponent("Please check the details and try again."),
    );
  const [update] = await env.DB.batch([
    sql(
      "UPDATE departures SET capacity=?,price=?,active=? WHERE id=? AND ?>=coalesce((SELECT sum(seats) FROM holds WHERE departure=? AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0)",
      capacity,
      price,
      active,
      id,
      capacity,
      id,
    ),
    sql(
      "INSERT INTO audit(actor,action,target) SELECT ?,'Departure updated',? WHERE changes()=1",
      user.id,
      id,
    ),
  ]);
  redirect(
    url +
      encodeURIComponent(
        update.meta.changes
          ? "Departure updated"
          : "Cannot reduce capacity below reserved seats.",
      ),
  );
}
