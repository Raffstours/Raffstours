import Zoom from "../../album";
import { ProductPage, Byline, Facts, Connections } from "../../product-view";
import { lines, verifiedPrice } from "../../product";
import { today } from "../../store";
import { publicPath } from "../../catalog";
import { getText, localized } from "../../locale";
import { Clip } from "../../tools";
import { Guide } from "../../guide";
import { notFound } from "next/navigation";
import { store, money, DocumentData, options } from "../../store";
import { Photo, Published } from "../../published";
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
  if (
    !row ||
    (row.kind === "testimonial" && !JSON.parse(row.live).profile?.source) ||
    (row.kind === "hotel" && (await options()).hotel !== "on")
  )
    notFound();
  const original = JSON.parse(row.live) as DocumentData;
  return { id, kind: row.kind, original, p: (await localized())(original) };
}
export async function generateMetadata(props: P) {
  const { p, id, kind, original } = await load(props);
  return {
    title: p.title,
    description: (p.profile?.summary || p.body).slice(0, 150),
    alternates: {
      canonical: publicPath(kind, id.slice(kind.length + 1), original.body),
    },
    openGraph: { images: [p.media ? "/media/" + p.media : "/hero.webp"] },
  };
}
export default async function Story(props: P) {
  const tr = await getText();
  const { id, p, kind, original } = await load(props),
    settings = await options();
  const q = await props.searchParams;
  const a = p.profile || {},
    price = verifiedPrice(p, today());
  const canonical = publicPath(kind, id.slice(kind.length + 1), original.body);
  const url =
    "https://raffstours.com" +
    publicPath(kind, id.slice(kind.length + 1), original.body);
  return (
    <article className="wrap block editorial">
      {kind === "package" ? (
        <ProductPage p={p} name={original.title} url={canonical} q={q} />
      ) : (
        <div className="text">
          <div className="trail">
            <a href="/">{tr("Home")}</a> / {p.title}
          </div>{" "}
          <div className="kicker">{tr(p.place || kind)}</div>
          <h2 role="heading" aria-level={1}>
            {p.title}
          </h2>
          <Byline p={p} />
          {a.summary && <p className="lead-copy">{a.summary}</p>}
          {p.media && (
            <Zoom>
              <Photo id={p.media} />
            </Zoom>
          )}
          {p.album?.length ? (
            <div className="grid3">
              {p.album.map((id) => (
                <Zoom key={id}>
                  <Photo id={id} />
                </Zoom>
              ))}
            </div>
          ) : null}
          {a.credit && (
            <small>
              {tr("Media credit")} · {a.credit}
            </small>
          )}
          {kind === "post" && lines(p.body).length > 3 && (
            <ol>
              {lines(p.body).map((line, i) => (
                <li key={i}>
                  <a href={"#section-" + i}>
                    {i + 1} · {line.slice(0, 50)}…
                  </a>
                </li>
              ))}
            </ol>
          )}
          {lines(p.body).map((line, i) => (
            <p className="chapter" id={"section-" + i} key={i}>
              {line}
            </p>
          ))}
          <Facts p={p} overview />
          <Connections p={p} />
          <p className="whitespace-pre-line">{p.details}</p>
          {kind === "gallery" ? (
            a.transcript ? (
              <>
                <Clip video={p.extra} title={p.title} />
                <details>
                  <summary>{tr("Video transcript")}</summary>
                  {a.transcript}
                </details>
              </>
            ) : null
          ) : (
            <p>{p.extra}</p>
          )}
          <Guide place={p.place} />
          {price > 0 && (
            <>
              <strong>
                {money(p.price)} {tr("per person")}
              </strong>
              {settings.estimator === "on" && <Estimator rate={p.price} />}
            </>
          )}
          <div className="links">
            <a
              className="btn"
              href={"/book?plan=" + encodeURIComponent(p.title)}
            >
              {tr("Request a quote")}
            </a>
            <Share path={canonical} />
          </div>
          {kind === "page" && id === "page-about" && (
            <Published kind="testimonial" />
          )}
          {kind === "page" && id === "page-family-safaris" && (
            <Published kind="package" query={{ party: "Family" }} />
          )}
          {kind === "page" && id === "page-unique-packages" && (
            <Published kind="experience" />
          )}
          {p.place &&
            ["destination", "post", "experience", "hotel"].includes(kind) && (
              <Published kind="package" query={{ destination: p.place }} />
            )}
        </div>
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
