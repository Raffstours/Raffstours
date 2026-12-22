"use client";
import { useText } from "./language";

import { useState } from "react";
export function Converter({
  usd,
  eur,
  time,
}: {
  usd: number;
  eur: number;
  time: string;
}) {
  const tr = useText();
  const [n, set] = useState(0);
  return (
    <details className="panel">
      <summary>{tr("Currency guide")}</summary>
      <label>
        {tr("Amount in KES")}
        <input type="number" min="0" onChange={(e) => set(+e.target.value)} />
      </label>
      <p>
        USD {(n * usd).toFixed(2)} · EUR {(n * eur).toFixed(2)}{" "}
        {tr("· Indicative rates at")} {time}
        {tr(". Quotes remain in KES.")}
      </p>
    </details>
  );
}
export function Clip({ video, title }: { video: string; title: string }) {
  const tr = useText();
  const [play, set] = useState(false);
  if (!/^[a-zA-Z0-9_-]{11}$/.test(video)) return null;
  return play ? (
    <iframe
      title={title}
      allowFullScreen
      style={{ width: "100%", aspectRatio: "16/9" }}
      src={
        "https://www.youtube-nocookie.com/embed/" + video + "?cc_load_policy=1"
      }
    />
  ) : (
    <button className="save" onClick={() => set(true)}>
      {tr("Allow YouTube to load this video")}
    </button>
  );
}
