"use client";
import { createContext, useContext, useSyncExternalStore } from "react";
import { translate } from "./translate";
export const useText = () => translate(useContext(Locale));
const Locale = createContext("en");
export function Languages({
  lang,
  children,
}: {
  lang: string;
  children: React.ReactNode;
}) {
  return <Locale.Provider value={lang}>{children}</Locale.Provider>;
}
export function T({ text }: { text: string }) {
  const lang = useContext(Locale);
  return translate(lang)(text);
}
export function Picker() {
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const lang = useContext(Locale);
  return (
    <select
      aria-label={translate(lang)("Language")}
      className="locale"
      disabled={!ready}
      defaultValue={lang}
      onChange={(e) => {
        document.cookie =
          "lang=" + e.target.value + "; Max-Age=31536000; Path=/; SameSite=Lax";
        location.reload();
      }}
    >
      <option value="en">English</option>
      <option value="sw">Kiswahili</option>
      <option value="fr">Français</option>
    </select>
  );
}
