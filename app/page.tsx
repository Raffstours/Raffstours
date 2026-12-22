import { getText } from "./locale";
import { Hero, Finder, Cards } from "./ui";
import { T } from "./language";
import { store } from "./store";
import { Published } from "./published";
export default async function Home() {
  const tr = await getText();
  const { preview } = await store();
  return (
    <>
      <Hero />
      <Finder />
      <section className="wrap block">
        <div className="kicker">
          <T text="Explore Kenya" />
        </div>
        <div className="split">
          <h2>
            <T text="Featured safaris" />
          </h2>
          <a href="/packages">
            <T text="View all packages →" />
          </a>
        </div>
        {preview && <Cards />}
        <Published kind="package" />
        <Published kind="testimonial" />
        <div className="grid2">
          {[
            ["Family safaris", "Shorter drives and time to explore together."],
            [
              "Unique packages",
              "Plan a birthday, honeymoon or surprise escape.",
            ],
          ].map(([title, line], i) => (
            <a key={title} href={i ? "/unique-packages" : "/family-safaris"}>
              <h3>{tr(title)} →</h3>
              {tr(line)}
            </a>
          ))}
        </div>
        <a className="btn" href="/book">
          {tr("Request a custom quote")}
        </a>
      </section>
    </>
  );
}
