"use client";
import { useText } from "./language";

import { useState, useSyncExternalStore } from "react";
import { Human } from "./widgets";
import { trips, months, parties } from "./data";
export default function Request({
  q,
  dates,
  email,
  extra,
  site,
  preview,
}: {
  preview: boolean;
  q: Record<string, string>;
  dates: {
    trip: string;
    day: string;
    id: string;
    price: number;
    available: number;
  }[];
  email: string;
  extra: { name: string; label: string }[];
  site: string;
}) {
  const tr = useText();
  const [trip, choose] = useState(q.trip || "Custom trip or enquiry"),
    [held, hold] = useState(false);

  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [data, set] = useState<Record<string, string>>(),
    [error, fail] = useState(""),
    [ref, done] = useState(""),
    [busy, wait] = useState(false),
    [children, count] = useState(0);
  const [submission, identify] = useState("");
  const selected = dates.find((d) => d.id === data?.departure);
  if (ref)
    return (
      <div role="status">
        <h3>{tr("Request received")}</h3>
        {tr("Keep your reference")} <b>{ref}</b>
        {tr(". We’ll confirm details before payment.")}{" "}
        {held
          ? tr(
              "Your seats are held for 15 minutes. Please call with your reference before expiry.",
            )
          : tr("No seats have been reserved.")}{" "}
        <a className="underline" href="/account">
          {tr("My account")}
        </a>
      </div>
    );
  return (
    <form
      method="post"
      className="request"
      onSubmit={async (e) => {
        e.preventDefault();
        fail("");
        if (!data) {
          const form = new FormData(e.currentTarget);
          const values = Object.fromEntries(form) as Record<string, string>;
          if (children > 0) {
            const bands = form.getAll("ages").map(Number);
            if (bands.reduce((a, b) => a + b, 0) !== children) {
              fail("Check child counts");
              return;
            }
            values.ages = bands.join(",");
          }
          if (
            (values.preference === "Phone" && values.contact.includes("@")) ||
            (values.preference === "Email" && !values.contact.includes("@"))
          ) {
            fail("Check contact method");
            return;
          }
          const dep = dates.find((d) => d.id === values.departure);
          if (dep) {
            if (
              dep.available <
              Number(values.adults) + Number(values.children)
            ) {
              fail("Not enough seats");
              return;
            }
            values.date = dep.day;
          }
          if (values.date)
            values.month = months[Number(values.date.slice(5, 7)) - 1];
          identify(crypto.randomUUID());
          set(values);
          return;
        }
        wait(true);
        try {
          const r = await fetch("/api/request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...data,
              submission,
              reviewedPrice: selected?.price,
              consent: true,
              token:
                new FormData(e.currentTarget).get("cf-turnstile-response") ||
                "",
            }),
          });
          if (r.status === 412) {
            fail("Trip price changed. Please reload and review the new quote.");
            return;
          }
          if (r.status === 409) {
            fail(
              "That departure is no longer available. Edit your trip and select another date.",
            );
            return;
          }
          if (!r.ok) throw Error();
          hold(!!selected);
          window.dispatchEvent(new Event("raffs-request"));
          done(((await r.json()) as { reference: string }).reference);
        } catch {
          fail(
            "Could not save your request. Check the details and try again or call us.",
          );
        } finally {
          wait(false);
        }
      }}
    >
      <div hidden={!!data}>
        <label>
          {tr("Trip")}
          <select
            name="trip"
            defaultValue={q.trip}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="Custom trip or enquiry">
              {tr("Custom trip or enquiry")}
            </option>
            {[...(preview ? trips : []), ...extra].map((t) => (
              <option key={t.name} value={t.name}>
                {"label" in t ? t.label : tr(t.name)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid2">
          <label>
            {tr("Preferred date")}
            <input
              type="date"
              name="date"
              min={new Intl.DateTimeFormat("sv-SE", {
                timeZone: "Africa/Nairobi",
              }).format(new Date())}
            />
          </label>
          <label>
            {tr("Contact preference")}
            <select name="preference">
              <option value="Either">{tr("Either")}</option>
              <option value="Email">{tr("Email")}</option>
              <option value="Phone">{tr("Phone")}</option>
            </select>
          </label>
          {dates.some((d) => d.trip === trip) && (
            <label>
              {tr("Scheduled departure")}
              <select
                name="departure"
                key={trip}
                defaultValue={
                  dates.find(
                    (d) =>
                      d.trip === trip &&
                      d.id === q.departure &&
                      d.available > 0,
                  )?.id || ""
                }
              >
                <option value="">{tr("Request custom dates")}</option>
                {dates
                  .filter((d) => d.trip === trip)
                  .map((d) => (
                    <option key={d.id} value={d.id} disabled={d.available < 1}>
                      {d.day} · KES {d.price / 100} {tr("each ·")} {d.available}{" "}
                      {tr("seats")}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {[months, parties].map((options, i) => (
            <label key={i}>
              {tr(i ? "Travellers" : "Travel month")}
              <select
                name={i ? "party" : "month"}
                defaultValue={i ? q.party : q.month}
              >
                <option value="Flexible">{tr("Flexible")}</option>
                {options.map((a) => (
                  <option key={a} value={a}>
                    {tr(a)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            {tr("Adults")}
            <input
              type="number"
              min="1"
              max="500"
              required
              defaultValue="2"
              name="adults"
            />
          </label>
          <label>
            {tr("Children")}
            <input
              type="number"
              min="0"
              max="500"
              required
              defaultValue="0"
              name="children"
              onChange={(e) => count(+e.target.value)}
            />
          </label>
          {children > 0 && (
            <fieldset>
              <legend>{tr("Age bands (under 3, 3–11, 12–17)")}</legend>
              {["0–2", "3–11", "12–17"].map((range) => (
                <label key={range}>
                  {range}
                  <input
                    type="number"
                    min="0"
                    max={children}
                    defaultValue="0"
                    name="ages"
                    required
                  />
                </label>
              ))}
            </fieldset>
          )}
          <label>
            {tr("Your name")}
            <input name="name" required minLength={2} maxLength={100} />
          </label>
          <label>
            {tr("Phone or email")}
            <input
              name="contact"
              defaultValue={email}
              required
              pattern="([+0-9 ]{9,20}|[^ @]+@[^ @]+[.][^ @]+)"
              maxLength={150}
            />
          </label>
        </div>
        <label>
          {tr("Add-ons to request")}
          <input name="addons" maxLength={300} />
        </label>
        <label>
          {tr("Preferred dates, budget and special requests")}
          <textarea
            name="notes"
            maxLength={1000}
            defaultValue={[
              q.plan,
              q.budget ? tr("Budget (KES)") + " " + q.budget : "",
            ]
              .filter(Boolean)
              .join(" • ")}
          />
        </label>
      </div>
      {data && (
        <>
          <h3>{tr("Review your request")}</h3>
          {Object.entries(data).map(
            ([k, v]) =>
              v &&
              k !== "departure" && (
                <p key={k}>
                  <b className="capitalize">
                    {tr(k === "ages" ? "Age bands (under 3, 3–11, 12–17)" : k)}
                  </b>{" "}
                  —{" "}
                  {["trip", "month", "party", "preference", "consent"].includes(
                    k,
                  )
                    ? (k === "trip"
                        ? extra.find((e) => e.name === v)?.label
                        : undefined) || tr(v)
                    : v}
                </p>
              ),
          )}
          {selected && data ? (
            <p>
              {selected.day} · {Number(data.adults) + Number(data.children)}{" "}
              {tr("travellers × KES")} {selected.price / 100} = KES{" "}
              {((Number(data.adults) + Number(data.children)) *
                selected.price) /
                100}
              {tr(
                ". Extras require a separate quote. Seats held for 15 minutes upon submission.",
              )}
            </p>
          ) : (
            <p>{tr("Group total in KES pending quote. Nothing due today.")}</p>
          )}
          <Human site={site} />
          <label>
            <input type="checkbox" required />{" "}
            {tr("I agree to be contacted and accept the")}{" "}
            <a className="underline" href="/privacy" target="_blank">
              {tr("privacy")}
            </a>{" "}
            {tr("and")}{" "}
            <a className="underline" href="/cancellations" target="_blank">
              {tr("cancellation terms")}
            </a>
            .
          </label>
          <br />
          <button type="button" disabled={busy} onClick={() => set(undefined)}>
            {tr("Edit details")}
          </button>
        </>
      )}
      <button className="btn" disabled={busy || !ready}>
        {data ? tr("Send request") : tr("Review request")}
      </button>
      <p role="alert">{tr(error)}</p>
    </form>
  );
}
