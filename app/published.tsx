import { verifiedPrice } from "./product";
import { today } from "./store";
import { places, regions } from "./data";
import { publicPath, days } from "./catalog";
import { getText, localized, locale } from "./locale";
import { published, store } from "./store";
import { Testimonials } from "./extras";
export async function Published({
  kind,
  filter = "",
  query = {},
}: {
  kind: string;
  filter?: string;
  query?: Record<string, string>;
}) {
  const tr = await getText();
  const localize = await localized();
  const all = (await published(kind))
    .filter(
      (p) =>
        kind !== "testimonial" ||
        !!(p.profile?.source && p.profile.checked && p.profile.author),
    )
    .map((p) => ({ ...p, price: verifiedPrice(p, today()) }));
  const { preview } = await store();
  const entries = all.filter(
    (p) =>
      (kind !== "page" || p.slug === filter) &&
      (filter !== "one-day-trips" || days(p.body).length === 1) &&
      (!query.party || !p.parties?.length || p.parties.includes(query.party)) &&
      (!query.month || !p.months?.length || p.months.includes(query.month)) &&
      (!query.destination || p.place === query.destination) &&
      (!query.budget || !p.price || p.price <= Number(query.budget) * 100) &&
      (!query.duration || days(p.body).length === parseInt(query.duration)),
  );
  if (!entries.length)
    return !preview && kind === "package" && filter ? (
      <p>{tr("No trips match. Try another duration or destination.")}</p>
    ) : null;
  const translated = entries.map((p) => ({
    ...localize(p),
    href: publicPath(kind, p.slug, p.body),
  }));
  const suffix = new URLSearchParams();
  for (const k of ["party", "month", "budget"])
    if (query[k]) suffix.set(k, query[k]);
  const search = kind === "post" || kind === "gallery";
  const visible =
    search && query.search
      ? translated.filter((p) =>
          [
            p.title,
            p.body,
            p.place,
            p.extra,
            p.profile?.category,
            ...(p.traits?.activity || []),
          ]
            .join(" ")
            .toLowerCase()
            .includes(String(query.search).toLowerCase()),
        )
      : translated;
  const tags = [
    ...new Set(translated.map((p) => p.profile?.category).filter(Boolean)),
  ];
  const locations = [
    ...new Set(translated.map((p) => p.place).filter(Boolean)),
  ];
  const groups = new Map<string, typeof visible>();
  for (const item of visible) {
    if (
      search &&
      ((query.tag && query.tag !== item.profile?.category) ||
        (query.area && query.area !== item.place) ||
        (query.theme && !item.traits?.activity?.includes(query.theme)))
    )
      continue;
    const group =
      kind === "destination"
        ? regions[places.indexOf(item.place)] || item.extra || "Destinations"
        : "";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(item);
  }
  if (kind === "testimonial") return <Testimonials entries={translated} />;
  return (
    <section className="block">
      {search && (
        <form className="portal-search">
          <label>
            {tr("Search by topic or destination")}
            <input type="search" name="search" defaultValue={query.search} />
          </label>
          {[
            tags,
            locations,
            [...new Set(translated.flatMap((p) => p.traits?.activity || []))],
          ].map((values, i) =>
            values.length ? (
              <label key={i}>
                {tr(["Category", "Destination", "Activity"][i])}
                <select
                  name={["tag", "area", "theme"][i]}
                  defaultValue={query[["tag", "area", "theme"][i]]}
                >
                  <option value="">{tr("Any")}</option>
                  {values.map((v) => (
                    <option key={v} value={v}>
                      {tr(v!)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null,
          )}
          <button className="save">{tr("Search")}</button>
        </form>
      )}
      {groups.size === 0 && <p>{tr("No results")}</p>}
      {kind === "faq"
        ? translated.map((p) => (
            <details className="notice" key={p.id}>
              <summary>{p.title}</summary>
              <p>{p.body}</p>
            </details>
          ))
        : Array.from(groups, ([group, list]) => (
            <div key={group}>
              {group && <h3>{tr(group)}</h3>}
              <div className="grid3">
                {list.map((p) => (
                  <a
                    key={p.id}
                    className="card"
                    href={p.href + (suffix.size ? "?" + suffix : "")}
                  >
                    {p.media && <Photo id={p.media} />}
                    <small>
                      {[
                        tr(p.place),
                        p.profile?.category,
                        p.profile?.author,
                        p.profile?.checked,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    <h3>{p.title} →</h3>
                    {kind === "package"
                      ? tr("Request a quote")
                      : p.body.slice(0, 95)}
                  </a>
                ))}
              </div>
            </div>
          ))}
    </section>
  );
}
export async function Photo({ id }: { id: string }) {
  const m = await (
    await store()
  )
    .sql("SELECT * FROM media WHERE id=?", id)
    .first<{
      alt: string;
      caption: string;
      small: number;
      translations: string;
      width: number;
      height: number;
    }>();
  const text = m ? JSON.parse(m.translations)[await locale()] : null;
  return m ? (
    <figure>
      <img
        src={"/media/" + id}
        loading="lazy"
        alt={text?.alt || m.alt}
        srcSet={
          m.small
            ? "/media/" + id + "?w=640 640w, /media/" + id + " " + m.width + "w"
            : undefined
        }
        sizes="(max-width:760px) 90vw, 680px"
        width={m.width}
        height={m.height}
      />
      <figcaption>{text?.caption || m.caption}</figcaption>
    </figure>
  ) : null;
}
