// Run after `vite build`: fails if the development-only states page reached the production bundle.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const MARKERS = ["Every state (development only)", "dev/states"];

/** The built .js files under `dir/assets` that contain development-only code. */
export function filesWithDevCode(dir) {
  const assets = join(dir, "assets");
  return readdirSync(assets).filter((f) => f.endsWith(".js") && MARKERS.some((m) => readFileSync(join(assets, f), "utf8").includes(m)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bad = filesWithDevCode(process.argv[2] ?? "dist");
  if (bad.length > 0) {
    console.error(`The development-only states page is in the production build: ${bad.join(", ")}`);
    process.exit(1);
  }
  console.log("No development-only code in the production build.");
}
