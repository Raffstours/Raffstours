import { getText, localized } from "../../locale";
import { Clip } from "../../tools";
import { Guide } from "../../guide";
import { notFound } from "next/navigation";
import { store, money, DocumentData, options } from "../../store";
import { Photo, Published } from "../../published";
import { personal } from "../../work";
import { Estimator, Share } from "../../extras";
type P = {
  searchParams: Promise<Record<string, string>>;
  params: Promise<{ id: string }>;
};
async function load({ params }: P) {
  const { id } = await params;
  const row = await (
    await store()
  )
    .sql("SELECT kind,live FROM content WHERE id=? AND live IS NOT NULL", id)
    .first<{ kind: string; live: string }>();
  if (!row) notFound();
  const original = JSON.parse(row.live) as DocumentData;
  return { id, kind: row.kind, original, p: (await localized())(original) };
}
export async function generateMetadata(props: P) {
  const { p, id } = await load(props);
  return {
    title: p.title,
    description: p.body.slice(0, 150),
    alternates: { canonical: "/stories/" + id },
    openGraph: { images: [p.media ? "/media/" + p.media : "/hero.webp"] },
  };
}
export default async function Story(props: P) {
  const tr = await getText();
  const { id, p, kind, original } = await load(props),
    settings = await options();
  const q = await props.searchParams,
    params = new URLSearchParams();
  for (const k of ["month", "party", "budget"]) if (q[k]) params.set(k, q[k]);
  const url = "https://raffstours.com/stories/" + id;
  return (
    <article className="wrap block text">
      <div className="kicker">{tr(p.place || kind)}</div>
      <h2>{p.title}</h2>
      {p.media && <Photo id={p.media} />}
      <p className="whitespace-pre-line">{p.body}</p>
      <p className="whitespace-pre-line">{p.details}</p>
      {kind === "gallery" ? (
        <Clip video={p.extra} title={p.title} />
      ) : (
        <p>{p.extra}</p>
      )}
      <Guide place={p.place} />
      {p.price > 0 && (
        <>
          <strong>
            {money(p.price)} {tr("per person")}
          </strong>
          {settings.estimator === "on" && <Estimator rate={p.price} />}
        </>
      )}
      {kind === "package" && (
        <form action={personal}>
          <input name="value" type="hidden" value={original.title} />
          <button name="action" value="save" className="save">
            {tr("♡ Save trip")}
          </button>
        </form>
      )}
      <div className="links">
        <a
          className="btn"
          href={
            kind === "package"
              ? "/book?trip=" +
                encodeURIComponent(original.title) +
                "&" +
                params
              : "/book?plan=" + encodeURIComponent(p.title)
          }
        >
          {tr("Request a quote")}
        </a>
        <Share />
      </div>
      {p.place &&
        ["destination", "post", "experience", "hotel"].includes(kind) && (
          <Published kind="package" query={{ destination: p.place }} />
        )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": kind === "post" ? "BlogPosting" : "WebPage",
            headline: p.title,
            url,
          }).replaceAll("<", "\\u003c"),
        }}
      />
    </article>
  );
}
