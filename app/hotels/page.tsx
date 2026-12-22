import { getText, localized } from "../locale";
import { options, published } from "../store";
import { Photo } from "../published";
import { notFound } from "next/navigation";
export async function generateMetadata() {
  return {
    title: (await getText())("Hotel booking"),
    alternates: { canonical: "/hotels" },
  };
}
export default async function Hotels({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const tr = await getText(),
    localize = await localized();
  if ((await options()).hotel !== "on") notFound();
  const q = await searchParams;
  const hotels = (await published("hotel")).filter(
    (h) =>
      h.place.toLowerCase().includes((q.place || "").toLowerCase()) &&
      (!q.stars || Number(h.extra) >= Number(q.stars)),
  );
  return (
    <section className="wrap block portal">
      <h2>{tr("Find a stay")}</h2>
      <form className="columns panel">
        <label>
          {tr("Location")}
          <input name="place" defaultValue={q.place} />
        </label>
        <label>
          {tr("Minimum stars")}
          <input
            type="number"
            min="1"
            max="5"
            name="stars"
            defaultValue={q.stars}
          />
        </label>
        <label>
          {tr("Check in")}
          <input name="start" type="date" defaultValue={q.start} required />
        </label>
        <label>
          {tr("Check out")}
          <input name="end" type="date" defaultValue={q.end} required />
        </label>
        <button className="btn">{tr("Search hotels")}</button>
      </form>
      {q.start && q.end <= q.start
        ? tr("Choose a later checkout date.")
        : hotels.length
          ? hotels.map(localize).map((h) => (
              <article className="panel" key={h.id}>
                {h.media && <Photo id={h.media} />}
                <h3>{h.title}</h3>
                <p>{h.body}</p>
                <a
                  href={
                    "/book?plan=" +
                    encodeURIComponent([h.title, q.start, q.end].join(" "))
                  }
                >
                  {tr("Request availability →")}
                </a>
              </article>
            ))
          : tr("No matching stays published. Contact us for a custom request.")}
    </section>
  );
}
