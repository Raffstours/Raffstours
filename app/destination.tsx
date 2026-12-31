import { places, regions, trips, pics } from "./data";
import { getText } from "./locale";
export async function DestinationIntro({
  place,
  matches,
}: {
  place: string;
  matches: typeof trips;
}) {
  const tr = await getText(),
    i = places.indexOf(place);
  const focus = [
    "Allow time to watch the plains between game drives. Ask how the route changes if the herds move.",
    "Choose between a slower morning by the marshes and a longer drive across the plains.",
    "Balance beach time with a guided walk or dhow outing. Check tide and weather alternatives.",
    "Compare time at the waterholes with a route that also visits Mzima Springs.",
    "Choose a forest walk, a farm stop or a scenic drive. Confirm trail conditions before setting out.",
    "Ask about a morning wildlife drive or a guided school visit that fits the class timetable.",
    "Compare a guided boat ride with a lakeside group day. Ask about weather alternatives.",
    "Ask whether cycling or a vehicle suits your group and confirm equipment sizes in advance.",
  ][i];
  return (
    <div className="destination-intro">
      <div>
        <div className="kicker">{tr(regions[i])}</div>
        <p className="lead-copy">{tr(focus)}</p>
        <div className="chips">
          {matches.map((t) => (
            <a key={t.url} href={t.url}>
              {tr(t.name)} ·{" "}
              {tr(t.days.length + " " + (t.days.length === 1 ? "day" : "days"))}
            </a>
          ))}
        </div>
        <p>
          {tr(
            "Ask about drive lengths and age restrictions when travelling with children.",
          )}
        </p>
        <a href="/help">{tr("Planning questions")} →</a>
      </div>
      {[0, 1, 2, 5].includes(i) ? (
        <figure>
          <img
            className="feature-image"
            src={"/" + trips[i].pic + ".webp"}
            alt={tr(pics[trips[i].pic])}
          />
          <figcaption>{tr("Illustrative preview")}</figcaption>
        </figure>
      ) : null}
    </div>
  );
}
