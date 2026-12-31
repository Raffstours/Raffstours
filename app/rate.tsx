"use client";
import { useState } from "react";
import { useText } from "./language";
export function Rate({
  currency,
  amount,
  basis,
}: {
  currency: string;
  amount: number;
  basis: string;
}) {
  const tr = useText(),
    [units, set] = useState("1"),
    n = Number(units);
  const format = (x: number) =>
    new Intl.NumberFormat("en-KE", { style: "currency", currency }).format(
      x / 100,
    );
  return (
    <div className="subtotal">
      <strong>
        {format(amount)} / {tr(basis)}
      </strong>
      <label>
        {tr("Number of units")}
        <input
          type="number"
          min={1}
          max={500}
          value={units}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <output>
        {Number.isInteger(n) && n >= 1 && n <= 500
          ? tr("Base subtotal") + " · " + format(n * amount)
          : tr("Check quantity")}
      </output>
    </div>
  );
}
