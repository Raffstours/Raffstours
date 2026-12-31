import { runPublication } from "../scheduled";
import {
  Governance,
  Finance,
  Dispatch,
  Cases,
  Metrics,
  Insights,
} from "../operations";
import { publicPath } from "../catalog";
import { getText } from "../locale";
import {
  current,
  enabled,
  store,
  RecordRow,
  Content,
  DocumentData,
  options,
  published,
  money,
  today,
} from "../store";
import { Shell, Ticket } from "../portal";
import { Login } from "../login";
import { UploadPhoto } from "../image-upload";
import { changeDeparture } from "../inventory";
import { configure, deliver, edit, departure } from "../work";
import { Moderation } from "../reviews";
import { ProductFields } from "../product-fields";
import { attributes } from "../discovery";
import { trips, places, months, parties } from "../data";
export async function generateMetadata() {
  return {
    title: (await getText())("Staff dashboard"),
    robots: { index: false },
  };
}
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const tr = await getText();
  const u = await current(),
    p = await searchParams,
    {
      tab = u && ["finance", "operations", "support"].includes(u.role)
        ? u.role
        : "overview",
      notice,
      q = "",
      status = "",
    } = p;
  if (!u || u.role === "traveller") return <Login staff notice={notice} />;
  const { all, sql, dev } = await store(),
    admin = u.role === "admin",
    canBook = admin || u.role === "agent",
    canEdit = admin || u.role === "editor";
  const page = Math.max(1, Number(p.page) || 1),
    start = (page - 1) * 12;
  const rows =
    canBook && ["overview", "requests"].includes(tab)
      ? await all<RecordRow>(
          "SELECT enquiries.*, (SELECT email FROM users WHERE id=enquiries.consultant) AS consultant_email FROM enquiries WHERE (reference LIKE ? OR request LIKE ?) AND (?='' OR status=? OR (?='due' AND follow_up<=? AND status NOT IN ('cancelled','completed','resolved')) OR (?='waiting' AND status IN ('new','reviewing') AND EXISTS(SELECT 1 FROM waiting_list WHERE ref=enquiries.reference)) OR (?='accepted' AND reference IN (SELECT reference FROM pipeline WHERE status='quoted' AND approved IS NOT NULL)) OR (?='cases' AND EXISTS(SELECT 1 FROM service_cases WHERE ref=enquiries.reference AND closed IS NULL))) ORDER BY created DESC LIMIT 12 OFFSET ?",
          "%" + q + "%",
          "%" + q + "%",
          status,
          status,
          status,
          today(),
          status,
          status,
          status,
          start,
        )
      : [];
  const contents = canEdit
    ? await all<Content>(
        "SELECT * FROM content WHERE draft LIKE ? ORDER BY updated DESC LIMIT 12 OFFSET ?",
        "%" + q + "%",
        start,
      )
    : [];
  const media = canEdit
    ? await all<{ id: string; alt: string; width: number; height: number }>(
        "SELECT * FROM media ORDER BY created DESC",
      )
    : [];
  const item =
    p.edit && canEdit
      ? await sql("SELECT * FROM content WHERE id=?", p.edit).first<Content>()
      : null;
  const data: Partial<DocumentData> = JSON.parse(item?.draft || "{}");
  const config = await options();
  const stats = canBook
    ? await all<{ status: string; n: number }>(
        "SELECT status,count(*) n FROM enquiries GROUP BY status",
      )
    : [];
  const search = (
    <form className="line">
      <input name="tab" type="hidden" value={tab} />
      <input
        aria-label={tr("Search records")}
        type="search"
        placeholder={tr("Search records")}
        name="q"
        defaultValue={q}
      />
      {tab === "requests" && (
        <select
          name="status"
          aria-label={tr("Filter by status")}
          defaultValue={status}
        >
          <option value="">{tr("All statuses")}</option>
          <option value="waiting">{tr("waitlist")}</option>
          <option value="accepted">{tr("Approved proposals")}</option>
          <option value="cases">{tr("Open cases")}</option>
          <option value="due">{tr("Follow-ups due")}</option>
          {stats.map((s) => (
            <option key={s.status} value={s.status}>
              {tr(s.status)}
            </option>
          ))}
        </select>
      )}
      <button>{tr("Search")}</button>
    </form>
  );
  const pager = (
    <div className="links">
      {[page - 1, page + 1]
        .filter((n) => n > 0)
        .map((n) => (
          <a
            key={n}
            href={
              "/admin?" +
              new URLSearchParams({ tab, q, status, page: String(n) })
            }
          >
            {tr(n < page ? "← Previous" : "Next →")}
          </a>
        ))}
    </div>
  );
  return (
    <Shell user={u} admin tab={tab} notice={notice}>
      {admin && tab === "team" && <Governance />}
      {(admin || u.role === "operations") && tab === "operations" && (
        <Dispatch p={p} />
      )}
      {(admin || u.role === "finance") && tab === "finance" && (
        <Finance p={p} />
      )}
      {(admin || u.role === "support") && tab === "support" && <Cases />}
      {tab === "overview" && (
        <>
          {dev && <small>{tr("Local workspace · Test data only")}</small>}
          <div className="grid3">
            {canBook && (
              <>
                <a className="metric" href="/admin?tab=requests">
                  {tr("Total enquiries")}
                  <h2>{stats.reduce((a, r) => a + r.n, 0)}</h2>
                </a>
                <a className="metric" href="/admin?tab=requests&status=new">
                  {tr("Needs review")}
                  <h2>{stats.find((s) => s.status === "new")?.n || 0}</h2>
                </a>
              </>
            )}
            {canEdit && (
              <a className="metric" href="/admin?tab=content">
                {tr("Published entries")}
                <h2>
                  {await sql(
                    "SELECT count(*) n FROM content WHERE live IS NOT NULL",
                  ).first<number>("n")}
                </h2>
              </a>
            )}
          </div>
          {canBook && <Metrics />}
          {canBook && <h3>{tr("Recent requests")}</h3>}
          {canEdit && !canBook && (
            <a href="/admin?tab=content">{tr("Open the content editor →")}</a>
          )}
        </>
      )}
      {canBook && ["overview", "requests"].includes(tab) && (
        <>
          {tab === "requests" && (
            <>
              <a className="underline" href="/book?assisted=1">
                {tr("Assisted enquiry")}
              </a>
              {search}
            </>
          )}
          {rows.slice(0, tab === "overview" ? 5 : 12).map((row) => (
            <Ticket team row={row} key={row.reference} />
          ))}
          {!rows.length && <p>{tr("No requests found.")}</p>}
          {tab === "requests" && (
            <>
              {pager}
              <form action={deliver}>
                <button>{tr("Retry due notifications")}</button>
              </form>
            </>
          )}
        </>
      )}
      {canBook && (await enabled("reports")) && tab === "reports" && (
        <div className="panel">
          <Insights p={p} />
          <h3>{tr("Upcoming seat allocations")}</h3>
          {(
            await all<{
              day: string;
              trip: string;
              capacity: number;
              reserved: number;
              held: number;
            }>(
              "SELECT d.day,d.trip,d.capacity,coalesce(sum(CASE WHEN h.state='confirmed' THEN h.seats ELSE 0 END),0) reserved,coalesce(sum(CASE WHEN h.state='held' AND h.expires>unixepoch() THEN h.seats ELSE 0 END),0) held FROM departures d LEFT JOIN holds h ON d.id=h.departure WHERE d.day>=? GROUP BY d.id ORDER BY d.day LIMIT 12",
              today(),
            )
          ).map((r) => (
            <p key={r.trip + r.day}>
              {r.day} · {r.trip} · {r.reserved}/{r.capacity} {tr("confirmed")} ·{" "}
              {r.held} {tr("held")}
            </p>
          ))}
          <h3>{tr("Booking activity")}</h3>
          {stats.map((s) => (
            <p key={s.status}>
              {tr(s.status)} · {s.n}
            </p>
          ))}
          <h3>{tr("Quote history")}</h3>
          {(
            await all<{ ref: string; total: number; created: string }>(
              "SELECT * FROM quotes ORDER BY created DESC LIMIT 12 OFFSET ?",
              start,
            )
          ).map((r, i) => (
            <p key={i}>
              {r.created} UTC · {r.ref} · {money(r.total)}
            </p>
          ))}
          {pager}
        </div>
      )}
      {canEdit && tab === "media" && (
        <>
          <UploadPhoto />
          <div className="grid3">
            {media.map((m) => (
              <figure key={m.id}>
                <img src={"/media/" + m.id} alt={m.alt} />
                <figcaption>
                  {m.alt} · {m.width} × {m.height}
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      {canEdit && tab === "content" && (
        <div className="columns">
          <div>
            <a href="/admin?tab=content">{tr("+ New entry")}</a>
            <Moderation />
            <form action={runPublication}>
              <h4>{tr("Scheduled")}</h4>
              {(
                await all<{ id: string; due: number }>(
                  "SELECT id,due FROM publication_queue ORDER BY due",
                )
              ).map((q) => (
                <p key={q.id}>
                  <a
                    href={"/admin?tab=content&edit=" + encodeURIComponent(q.id)}
                  >
                    {q.id}
                  </a>{" "}
                  ·{" "}
                  {new Date(q.due * 1000).toLocaleString("sv-SE", {
                    timeZone: "Africa/Nairobi",
                  })}{" "}
                  EAT
                </p>
              ))}
              <button>{tr("Process due publications")}</button>
            </form>
            {search}
            {contents.map((r) => (
              <a
                className="panel"
                key={r.id}
                href={"/admin?tab=content&edit=" + r.id}
              >
                {JSON.parse(r.draft).title}
                <br />
                <small>
                  {tr(r.kind)} · {tr(r.state)}
                </small>
              </a>
            ))}
            {pager}
          </div>
          <div>
            <form className="panel" action={edit} key={item?.id || "new"}>
              <h3>{item ? tr("Edit entry") : tr("New entry")}</h3>
              <label>
                {tr("Type")}
                <select name="kind" defaultValue={item?.kind}>
                  {[
                    "package",
                    "destination",
                    "post",
                    "gallery",
                    "hotel",
                    "experience",
                    "testimonial",
                    "faq",
                    "page",
                  ].map((k) => (
                    <option key={k} value={k}>
                      {tr(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("URL slug")}
                <input
                  name="slug"
                  required
                  pattern="[a-z0-9\-]{2,80}"
                  defaultValue={item?.slug}
                />
              </label>
              <label>
                {tr("Title")}
                <input name="title" required defaultValue={data.title} />
              </label>
              <label>
                {tr("Destination")}
                <input list="areas" name="place" defaultValue={data.place} />
              </label>
              <datalist id="areas">
                {places.map((p) => (
                  <option key={p} value={p}>
                    {tr(p)}
                  </option>
                ))}
              </datalist>
              <label>
                {tr("Story or itinerary, one day per line")}
                <textarea
                  name="body"
                  rows={5}
                  defaultValue={data.body}
                  required
                />
              </label>
              <label>
                {tr("Pickup, stays, age limits, inclusions and exclusions")}
                <textarea name="details" defaultValue={data.details} />
              </label>
              <label>
                {tr("Category, hotel stars or other notes")}
                <input name="extra" defaultValue={data.extra} />
              </label>
              <label>
                {tr("Indicative KES per person")}
                <input
                  type="number"
                  name="price"
                  min="0"
                  step=".01"
                  defaultValue={data.price ? data.price / 100 : ""}
                />
              </label>
              <label>
                {tr("Photo")}
                <select name="media" defaultValue={data.media}>
                  <option value="">{tr("No photo")}</option>
                  {media.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.alt}
                    </option>
                  ))}
                </select>
              </label>
              <details className="translations">
                <summary>{tr("Gallery")}</summary>
                <p>{tr("Select up to 12 additional photos")}</p>
                <div className="choices">
                  {media.map((m) => (
                    <label key={m.id}>
                      <input
                        type="checkbox"
                        name="album"
                        value={m.id}
                        defaultChecked={data.album?.includes(m.id)}
                      />
                      {m.alt}
                    </label>
                  ))}
                </div>
              </details>
              <details className="translations">
                <summary>{tr("Trip information")}</summary>
                <p>
                  {tr(
                    "Only select verified trip features. Leave unknown details blank.",
                  )}
                </p>
                {(Object.keys(attributes) as (keyof typeof attributes)[]).map(
                  (k) => (
                    <fieldset key={k}>
                      <legend>{tr(k)}</legend>
                      <div className="choices">
                        {attributes[k].map((v) => (
                          <label key={v}>
                            <input
                              type="checkbox"
                              name={k}
                              value={v}
                              defaultChecked={data.traits?.[k]?.includes(v)}
                            />
                            {tr(v)}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ),
                )}
                {(
                  [
                    "country",
                    "pickup",
                    "transport",
                    "groupSize",
                    "included",
                    "excluded",
                  ] as const
                ).map((k) => (
                  <label key={k}>
                    {tr(k === "groupSize" ? "Group size" : k)}
                    <input name={k} maxLength={300} defaultValue={data[k]} />
                  </label>
                ))}
                {[parties, months].map((values, i) => (
                  <fieldset key={i}>
                    <legend>{tr(i ? "Travel month" : "Travellers")}</legend>
                    <div className="choices">
                      {values.map((v) => (
                        <label key={v}>
                          <input
                            type="checkbox"
                            name={i ? "months" : "parties"}
                            value={v}
                            defaultChecked={data[
                              i ? "months" : "parties"
                            ]?.includes(v)}
                          />{" "}
                          {tr(v)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </details>
              <details className="translations">
                <summary>{tr("Translations")}</summary>
                {(["sw", "fr"] as const).map((lang) => (
                  <fieldset key={lang}>
                    <legend>{lang === "sw" ? "Kiswahili" : "Français"}</legend>
                    <label>
                      {tr("Title")}
                      <input
                        name={lang + "_title"}
                        maxLength={140}
                        defaultValue={data.translations?.[lang]?.title}
                      />
                    </label>
                    <label>
                      {tr("Story or itinerary, one day per line")}
                      <textarea
                        name={lang + "_body"}
                        rows={5}
                        maxLength={20000}
                        defaultValue={data.translations?.[lang]?.body}
                      />
                    </label>
                    <label>
                      {tr("Additional details")}
                      <textarea
                        name={lang + "_details"}
                        defaultValue={data.translations?.[lang]?.details}
                      />
                    </label>
                  </fieldset>
                ))}
              </details>
              <ProductFields data={data} id={item?.id} />
              <button name="action" value="draft">
                {tr("Save draft")}
              </button>
              <label>
                {tr("Publication time")} · EAT
                <input type="datetime-local" name="publishAt" />
              </label>
              <small>
                {tr(
                  "Saving a draft cancels its schedule. Publication requires a due job or manual processing.",
                )}
              </small>
              <button name="action" value="schedule">
                {tr("Schedule publication")}
              </button>
              <button className="btn" name="action" value="publish">
                {tr("Publish")}
              </button>
              {item && (
                <button name="action" value="archive">
                  {tr("Archive")}
                </button>
              )}
            </form>
            {item && (
              <article className="panel">
                <small>{tr("Private draft preview")}</small>
                <h3>{data.title}</h3>
                {data.media && (
                  <img src={"/media/" + data.media} alt={tr("Preview")} />
                )}
                {data.album?.map((id) => (
                  <img key={id} src={"/media/" + id} alt={tr("Preview")} />
                ))}
                <p className="whitespace-pre-line">{data.body}</p>
                <p>{data.details}</p>
                <p>{data.profile?.summary}</p>
                {data.profile?.daily && (
                  <p className="whitespace-pre-line">{data.profile.daily}</p>
                )}
                {item.live && (
                  <a
                    href={publicPath(
                      item.kind,
                      item.slug,
                      (JSON.parse(item.live) as DocumentData).body,
                    )}
                  >
                    {tr("View published entry ↗")}
                  </a>
                )}
              </article>
            )}
          </div>
        </div>
      )}
      {canEdit && tab === "dates" && (
        <>
          <form className="panel" action={departure}>
            <h3>{tr("Add a confirmed departure")}</h3>
            <label>
              {tr("Trip")}
              <select name="trip">
                {[
                  ...new Set([
                    ...(dev ? trips.map((t) => t.name) : []),
                    ...(await published("package")).map((p) => p.title),
                  ]),
                ].map((t) => (
                  <option key={t} value={t}>
                    {tr(t)}
                  </option>
                ))}
              </select>
            </label>
            <div className="columns">
              <label>
                {tr("Departure date")}
                <input type="date" min={today()} name="day" required />
              </label>
              <label>
                {tr("Departure time")} · EAT
                <input type="time" name="start_time" required />
              </label>
              {["Vehicle seats", "Guide allocation", "Lodging capacity"].map(
                (v, i) => (
                  <label key={v}>
                    {tr(v)}
                    <input
                      type="number"
                      min="1"
                      max="500"
                      name={"resource" + i}
                      required
                    />
                  </label>
                ),
              )}
              <label>
                {tr("Seats")}
                <input
                  type="number"
                  name="capacity"
                  min="1"
                  max="500"
                  required
                />
              </label>
              <label>
                {tr("Flat KES per traveller")}
                <input type="number" name="price" min="1" required />
              </label>
            </div>
            <button className="btn">{tr("Add departure")}</button>
          </form>
          {(
            await all<{
              trip: string;
              day: string;
              capacity: number;
              price: number;
              id: string;
              active: number;
              used: number;
              resources: string | null;
              start_time: string | null;
            }>(
              "SELECT *,coalesce((SELECT sum(seats) FROM holds WHERE departure=departures.id AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0) used FROM departures ORDER BY day",
            )
          ).map((d) => (
            <details className="panel" key={d.id}>
              <summary>
                {tr(d.trip)} · {d.day} {d.start_time && d.start_time + " EAT"} ·{" "}
                {d.capacity - d.used} {tr("seats available ·")} {money(d.price)}
              </summary>
              <form action={changeDeparture}>
                <input type="hidden" name="id" value={d.id} />
                <label>
                  {tr("Capacity")}
                  <input
                    required
                    type="number"
                    name="capacity"
                    min={Math.max(1, d.used)}
                    max={
                      d.resources ? Math.min(...JSON.parse(d.resources)) : 500
                    }
                    defaultValue={d.capacity}
                  />
                </label>
                <label>
                  {tr("Price per traveller")} (KES)
                  <input
                    name="price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    defaultValue={d.price / 100}
                    required
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    defaultChecked={!!d.active}
                    name="active"
                  />{" "}
                  {tr("Open for bookings")}
                </label>
                <button>{tr("Save changes")}</button>
              </form>
            </details>
          ))}
        </>
      )}
      {tab === "settings" && admin && (
        <form action={configure} className="panel">
          <h3>{tr("Optional services")}</h3>
          <p>
            {tr(
              "Publishing requires approval. External services also need matching provider settings.",
            )}
          </p>
          {[
            "hotel",
            "email",
            "newsletter",
            "weather",
            "currency",
            "analytics",
            "social",
            "chat",
            "locale",
            "estimator",
            "planner",
            "accessibility",
            "inbox",
            "reports",
            "rewards",
            "sms",
            "deposits",
          ].map((n) => (
            <label className="line capitalize" key={n}>
              <input
                type="checkbox"
                name={n}
                disabled={["deposits", "rewards"].includes(n)}
                defaultChecked={
                  config[n] === "on" ||
                  (n === "locale" && config[n] !== "off") ||
                  (dev &&
                    !config[n] &&
                    ["planner", "inbox", "accessibility", "reports"].includes(
                      n,
                    ))
                }
              />
              {tr(n)}
              {["deposits", "rewards"].includes(n)
                ? tr(" · Awaiting approval")
                : ""}
            </label>
          ))}
          <button className="btn">{tr("Save preferences")}</button>
        </form>
      )}
      {tab === "audit" && admin && (
        <div className="panel">
          <h3>{tr("Change history")}</h3>
          {(
            await all<{
              email: string;
              action: string;
              target: string;
              created: string;
            }>(
              "SELECT email,action,target,audit.created FROM audit JOIN users ON actor=users.id ORDER BY audit.id DESC LIMIT 12 OFFSET ?",
              start,
            )
          ).map((a, i) => (
            <p key={i}>
              {a.created} UTC · {a.email} · {tr(a.action)} · {a.target}
            </p>
          ))}
          {pager}
        </div>
      )}
    </Shell>
  );
}
