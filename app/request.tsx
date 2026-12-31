"use client";
import { useText } from "./language";

import {
  accommodation,
  bases,
  currencies,
  statusLabels,
  cleanContact,
} from "./enquiry";
import { useRef, useEffect, useState, useSyncExternalStore } from "react";
import { Human } from "./widgets";
import { trips, months, parties } from "./data";
export default function Request({
  q,
  assisted,
  general,
  canSignIn,
  dates,
  email,
  extra,
  site,
  preview,
}: {
  preview: boolean;
  assisted: boolean;
  general: boolean;
  canSignIn: boolean;
  q: Record<string, string>;
  dates: {
    trip: string;
    day: string;
    start_time: string | null;
    id: string;
    price: number;
    available: number;
  }[];
  email: string;
  extra: { name: string; label: string }[];
  site: string;
}) {
  const tr = useText();
  const choices = [...(preview ? trips : []), ...extra];
  const initial =
    choices.find((t) => t.name === q.trip)?.name || "Custom trip or enquiry";
  const [trip, choose] = useState(initial);
  const [expiry, hold] = useState<number | null>(null);
  const [created, stamp] = useState("");

  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [data, set] = useState<Record<string, string>>(),
    [error, fail] = useState(""),
    [ref, done] = useState(""),
    [busy, wait] = useState(false),
    [children, count] = useState(
      !general && /^\d{1,3}$/.test(q.children) ? Number(q.children) : 0,
    );
  const retry = useRef({ payload: "", id: "" });
  const [attempt, reset] = useState(0);
  const [status, change] = useState("");
  const anchor = useRef<HTMLDivElement>(null),
    alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) alert.current?.focus();
    else if (data || ref) anchor.current?.focus();
  }, [error, data, ref]);
  useEffect(() => {
    if (!expiry) return;
    const timer = setTimeout(
      () => {
        hold(null);
        change((s) => (s === "held" ? "expired" : s));
      },
      Math.max(0, expiry * 1000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiry]);
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Nairobi",
  }).format(new Date());
  const selected = dates.find((d) => d.id === data?.departure);
  if (ref)
    return (
      <div className="receipt" ref={anchor} tabIndex={-1} role="status">
        <h3>{tr(statusLabels[status])}</h3>
        {tr("Keep your reference")} <b>{ref}</b>
        <p>
          {tr(general ? "General enquiry" : data?.trip || "")} · {created} UTC
        </p>
        {["new", "reviewing", "held", "quoted"].includes(status) && (
          <p>
            {tr(
              general
                ? "Our team will review your message and respond using your contact details."
                : status === "quoted"
                  ? "Review your quote in your account before it expires."
                  : "Our team will review your request. This is not a confirmed booking.",
            )}
          </p>
        )}
        {expiry ? (
          <p>
            {tr("Seat hold expires")}{" "}
            {new Date(expiry * 1000).toLocaleString(undefined, {
              timeZone: "Africa/Nairobi",
            })}{" "}
            EAT
          </p>
        ) : (
          !general &&
          [
            "new",
            "expired",
            "released",
            "cancelled",
            "quoted",
            "reviewing",
          ].includes(status) && <p>{tr("No seats have been reserved.")}</p>
        )}
        <p>
          {tr(
            "Use this reference when contacting us. Only share it with your consultant.",
          )}
        </p>
        {assisted ? (
          <a
            className="underline"
            href={"/admin?tab=requests&q=" + encodeURIComponent(ref)}
          >
            {tr("Open enquiry")}
          </a>
        ) : canSignIn && (email || data?.contact.includes("@")) ? (
          <p>
            {!email &&
              tr(
                "Sign in with the same email and link this reference to track replies.",
              )}{" "}
            <a className="underline" href="/account">
              {tr("My account")}
            </a>
          </p>
        ) : (
          <p>
            {tr(
              "Call with your reference for updates. We will verify your identity.",
            )}
          </p>
        )}
        <a className="underline" href="tel:+254112634313">
          {tr("Call")} +254 112 634 313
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
          values.contact = cleanContact(values.contact);
          if (
            !/^(?:\+?\d{9,15}|[^\s@]+@[^\s@]+\.[^\s@]+)$/.test(values.contact)
          ) {
            fail("Enter an email or phone number with country code.");
            return;
          }
          if (
            values.name.trim().length < 2 ||
            (general && values.notes.trim().length < 3)
          ) {
            fail("Check your name and message");
            return;
          }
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
          if (values.waitlist) {
            if (values.departure) {
              fail("Choose either a departure or a waitlist.");
              return;
            }
            values.date = values.waitlist;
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
          if (values.date) values.year = values.date.slice(0, 4);
          if (values.endDate && values.endDate < (values.date || day)) {
            fail("Check your travel dates");
            return;
          }
          if (
            values.year &&
            !values.date &&
            values.month !== "Flexible" &&
            values.year +
              "-" +
              String(months.indexOf(values.month) + 1).padStart(2, "0") <
              day.slice(0, 7)
          ) {
            fail("Check your travel dates");
            return;
          }
          const payload = JSON.stringify(values);
          if (retry.current.payload !== payload)
            retry.current = { payload, id: crypto.randomUUID() };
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
              attribution: Object.fromEntries(
                ["utm_source", "utm_campaign", "region"].map((k) => [
                  k,
                  (q[k] || "").slice(0, 60),
                ]),
              ),
              source: general ? "General enquiry" : "Safari enquiry",
              submission: retry.current.id,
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
          if (r.status === 403) {
            fail("Verification failed. Please verify again.");
            return;
          }
          if (r.status === 429) {
            fail("Too many requests. Please wait ten minutes.");
            return;
          }
          if (!r.ok) throw Error();
          const result = await r.json();
          if (
            !result ||
            typeof result !== "object" ||
            !("status" in result) ||
            !("repeated" in result) ||
            typeof result.repeated !== "boolean" ||
            !("reference" in result) ||
            typeof result.reference !== "string" ||
            !result.reference.startsWith("RF-") ||
            !("created" in result) ||
            typeof result.created !== "string" ||
            !("expires" in result) ||
            !(result.expires === null || typeof result.expires === "number")
          )
            throw Error();
          if (
            typeof result.status !== "string" ||
            !Object.hasOwn(statusLabels, result.status)
          )
            throw Error();
          change(result.status);
          hold(result.expires);
          stamp(result.created);
          if (!result.repeated)
            window.dispatchEvent(new Event("raffs-request"));
          done(result.reference);
        } catch {
          fail(
            "Could not save your request. Check the details and try again or call us.",
          );
        } finally {
          reset((n) => n + 1);
          wait(false);
        }
      }}
    >
      <fieldset
        hidden={!!data}
        disabled={!ready}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <h3>{tr(general ? "General enquiry" : "Trip details")}</h3>
        {!general && (
          <>
            <label>
              {tr("Trip")}
              <select
                name="trip"
                defaultValue={initial}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="Custom trip or enquiry">
                  {tr("Custom trip or enquiry")}
                </option>
                {choices.map((t) => (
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
                  min={day}
                  defaultValue={q.date}
                />
              </label>
              <label>
                {tr("Trip end date")}
                <input
                  type="date"
                  name="endDate"
                  min={day}
                  defaultValue={q.endDate}
                />
              </label>
              <label>
                {tr("Travel year")}
                <input
                  type="number"
                  name="year"
                  min={day.slice(0, 4)}
                  max={2099}
                  defaultValue={q.year}
                />
              </label>
              <label>
                {tr("Pickup city or location")}
                <input name="pickup" defaultValue={q.pickup} maxLength={120} />
              </label>
              <label>
                {tr("Drop-off city or location")}
                <input
                  name="dropoff"
                  defaultValue={q.dropoff}
                  maxLength={120}
                />
              </label>
              <label>
                {tr("Preferred duration in days")}
                <input
                  name="duration"
                  type="number"
                  min={1}
                  max={999}
                  defaultValue={/^\d{1,3}$/.test(q.duration) ? q.duration : ""}
                />
              </label>
              <label>
                {tr("Interests and special occasions")}
                <input name="interests" maxLength={300} />
              </label>
              {assisted && (
                <label>
                  {tr("Assisted enquiry")}
                  <select name="assisted" required>
                    {["Phone", "WhatsApp", "Office"].map((v) => (
                      <option key={v} value={v}>
                        {tr(v)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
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
                        <option
                          key={d.id}
                          value={d.id}
                          disabled={d.available < 1}
                        >
                          {d.day} {d.start_time && d.start_time + " EAT"} · KES{" "}
                          {d.price / 100} {tr("each ·")} {d.available}{" "}
                          {tr("seats")}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {dates.some((d) => d.trip === trip && d.available === 0) && (
                <label>
                  {tr(
                    "Join a waitlist and allow contact if a seat opens. No seat is held.",
                  )}
                  <select name="waitlist" key={"wait" + trip}>
                    <option value="">{tr("No waitlist")}</option>
                    {dates
                      .filter((d) => d.trip === trip && d.available === 0)
                      .map((d) => (
                        <option key={d.id} value={d.day}>
                          {d.day}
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
                  defaultValue={q.adults || "2"}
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
                  defaultValue={q.children || "0"}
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
                {tr("Travel style")}
                <select name="style" defaultValue={q.style}>
                  {["Flexible", "Private", "Shared"].map((v) => (
                    <option key={v} value={v}>
                      {tr(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Accommodation preference")}
                <select name="accommodation" defaultValue={q.accommodation}>
                  {accommodation.map((v) => (
                    <option value={v} key={v}>
                      {tr(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Estimated budget")}
                <input
                  type="number"
                  name="budget"
                  inputMode="decimal"
                  min="1"
                  step="0.01"
                  max="999999999"
                  defaultValue={q.budget}
                />
              </label>
              <label>
                {tr("Currency")}
                <select name="currency" defaultValue={q.currency}>
                  {currencies.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Budget basis")}
                <select name="basis" defaultValue={q.basis}>
                  {bases.map((v) => (
                    <option key={v} value={v}>
                      {tr(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Add-ons to request")}
                <input name="addons" maxLength={300} />
              </label>
            </div>
          </>
        )}
        {!general && <h3>{tr("Contact details")}</h3>}
        {!email && canSignIn && (
          <p>{tr("Use an email address for secure online tracking.")}</p>
        )}
        <div className="grid2">
          <label>
            {tr("Your name")}
            <input
              name="name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
          <label>
            {tr("Phone or email")}
            <input
              name="contact"
              defaultValue={assisted ? "" : email}
              required
              placeholder="+254 … / name@example.com"
              autoCapitalize="none"
              maxLength={150}
            />
          </label>
          <label>
            {tr("Contact preference")}
            <select name="preference">
              {["Either", "Email", "Phone"].map((v) => (
                <option key={v} value={v}>
                  {tr(v)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr("Preferred contact time and time zone")}
            <input name="callback" maxLength={100} />
          </label>
        </div>
        <label>
          {tr(general ? "Your message" : "Special requests")}
          <textarea
            name="notes"
            maxLength={1000}
            required={general}
            minLength={general ? 3 : undefined}
            defaultValue={
              general
                ? ""
                : [
                    q.plan,
                    ...[
                      "destination",
                      "region",
                      "duration",
                      "activity",
                      "access",
                    ]
                      .filter((k) => q[k])
                      .map((k) => tr(k) + " · " + tr(q[k])),
                  ]
                    .filter(Boolean)
                    .join(" • ")
            }
          />
        </label>
      </fieldset>
      {data && (
        <>
          <div tabIndex={-1} ref={anchor}>
            <h3>{tr("Review your request")}</h3>
          </div>
          {Object.entries(data).map(
            ([k, v]) =>
              v &&
              k !== "departure" && (
                <p key={k}>
                  <b className="capitalize">
                    {tr(
                      k === "endDate"
                        ? "Trip end date"
                        : k === "ages"
                          ? "Age bands (under 3, 3–11, 12–17)"
                          : k,
                    )}
                  </b>{" "}
                  —{" "}
                  {[
                    "trip",
                    "month",
                    "party",
                    "style",
                    "basis",
                    "accommodation",
                    "preference",
                    "consent",
                  ].includes(k)
                    ? (k === "trip"
                        ? extra.find((e) => e.name === v)?.label
                        : undefined) || tr(v)
                    : v}
                </p>
              ),
          )}
          {general ? null : selected && data ? (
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
          <p>
            {tr(
              "We use these details to respond to your enquiry. No payment is due.",
            )}
          </p>
          <Human key={attempt} site={site} />
          <label>
            <input type="checkbox" required />{" "}
            {tr(
              assisted
                ? "I recorded the traveller’s consent to contact and acceptance of the"
                : "I agree to be contacted and accept the",
            )}{" "}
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
      <p ref={alert} tabIndex={-1} role="alert">
        {tr(error)}
      </p>
    </form>
  );
}
