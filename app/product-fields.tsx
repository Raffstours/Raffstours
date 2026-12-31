import { daily, sections, tariff } from "./product";
import { getText } from "./locale";
import { store, type DocumentData } from "./store";
export async function ProductFields({
  data,
  id,
}: {
  data: Partial<DocumentData>;
  id?: string;
}) {
  const tr = await getText(),
    a = data.profile || {},
    { all } = await store();
  const links = await all<{ id: string; title: string }>(
    "SELECT id,json_extract(live,'$.title') title FROM content WHERE live IS NOT NULL AND id<>? AND kind IN ('package','destination','experience','hotel','post','faq','page') ORDER BY kind,title",
    id || "",
  );
  return (
    <>
      <p>
        {tr(
          "Save a draft before publishing. Only link public places on maps. Never share wildlife coordinates.",
        )}
      </p>
      {a.conceptDays && (
        <p>
          {tr("Planned days")} · {a.conceptDays}
          <input
            type="hidden"
            name="profile_conceptDays"
            value={a.conceptDays}
          />
        </p>
      )}
      {Object.entries(sections).map(([group, fields]) => (
        <details key={group} className="translations">
          <summary>{tr(group)}</summary>
          {Object.entries(fields).map(([key, label]) => (
            <label key={key}>
              {tr(label)}
              {["checked", "validUntil", "source", "nights"].includes(key) ? (
                <input
                  type={
                    key === "source"
                      ? "url"
                      : key === "nights"
                        ? "number"
                        : "date"
                  }
                  name={"profile_" + key}
                  defaultValue={a[key]}
                />
              ) : (
                <textarea
                  name={"profile_" + key}
                  maxLength={2000}
                  rows={2}
                  defaultValue={a[key]}
                />
              )}
            </label>
          ))}
        </details>
      ))}
      <details className="translations">
        <summary>{tr("Day details, seasonal rates and FAQ")}</summary>
        <p>
          {tr(
            "Use one line per record. Separate fields with | and leave unknowns blank.",
          )}
        </p>
        {(
          [
            ["daily", daily],
            ["rates", tariff],
            ["faq", ["Question", "Answer"]],
          ] as const
        ).map(([key, labels]) => (
          <label key={key}>
            {labels.map(tr).join(" | ")}
            {key === "rates" && (
              <small>
                {" "}
                · YYYY-MM-DD · KES / USD / EUR / GBP · person / room / group /
                vehicle
              </small>
            )}
            <textarea
              name={"profile_" + key}
              rows={4}
              maxLength={16000}
              defaultValue={a[key]}
            />
          </label>
        ))}
        <label>
          {tr("Related entries")}
          <select
            name="related"
            multiple
            size={5}
            defaultValue={data.related || []}
          >
            {links.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title} · {x.id}
              </option>
            ))}
          </select>
        </label>
      </details>
      <label>
        {tr("Private evidence or permission reference")}
        <input maxLength={250} name="evidence" defaultValue={data.evidence} />
      </label>
      <label>
        <input type="checkbox" name="attest" value="yes" />{" "}
        {tr(
          "For publication I verified the facts, supplier terms and permissions.",
        )}
      </label>
    </>
  );
}
