"use client";
import { useText } from "./language";
export function Download({ text }: { text: string }) {
  const tr = useText();
  return (
    <button
      className="save"
      type="button"
      onClick={() => {
        const url = URL.createObjectURL(
          new Blob([text], { type: "text/plain;charset=utf-8" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "Raffs-itinerary.txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      {tr("Download itinerary")} ↓
    </button>
  );
}
