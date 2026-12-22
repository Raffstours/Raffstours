import { cache } from "react";
import { cookies } from "next/headers";
import { translate } from "./translate";
import { options } from "./store";
export const locale = cache(async () => {
  const code = (await cookies()).get("lang")?.value;
  return (code === "sw" || code === "fr") && (await options()).locale !== "off"
    ? code
    : "en";
});
export const getText = cache(async () => translate(await locale()));
import type { DocumentData } from "./store";
export async function localized() {
  const lang = await locale(),
    tr = await getText();
  return <T extends DocumentData>(p: T): T => {
    const text = lang === "en" ? undefined : p.translations?.[lang];
    return {
      ...p,
      title: text?.title || tr(p.title),
      body: text?.body || tr(p.body),
      details: text?.details || tr(p.details),
    };
  };
}
