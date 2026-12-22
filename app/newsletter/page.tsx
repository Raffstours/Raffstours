import { getText } from "../locale";
import { confirm } from "../subscribe";
export async function generateMetadata() {
  return {
    robots: { index: false },
    title: (await getText())("Email preferences"),
  };
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const tr = await getText();
  const { token, done, error, stop } = await searchParams;
  return (
    <section className="wrap block">
      <h2>{tr("Safari notes")}</h2>
      {token ? (
        <form action={confirm}>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="stop" value={stop || ""} />
          <button className="btn">
            {stop === "1" ? tr("Unsubscribe") : tr("Confirm subscription")}
          </button>
        </form>
      ) : error ? (
        tr("Unable to process your request. Try again later.")
      ) : done ? (
        tr("Email preferences updated.")
      ) : (
        tr("Check your email to confirm a new subscription.")
      )}
    </section>
  );
}
