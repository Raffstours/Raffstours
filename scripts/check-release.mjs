import { existsSync } from "node:fs";

// OpenNext compiles dotenv files into the Worker for multiple runtime modes.
const files = [
  ".env",
  ".env.local",
  ...["development", "production", "test"].flatMap((mode) => [
    ".env." + mode,
    ".env." + mode + ".local",
  ]),
];
if (files.some(existsSync)) {
  throw new Error(
    "Deploy from a clean checkout without dotenv files. Use Worker secrets for runtime credentials.",
  );
}
