import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// @ts-expect-error: a plain .mjs build script, without type declarations
import { filesWithDevCode, MARKERS } from "../scripts/checkNoDevCode.mjs";

const WEB = resolve(__dirname, "..");

describe("the development-only states page stays out of production", () => {
  it("is loaded only when import.meta.env.DEV is true, and its marker is the one the build check looks for", () => {
    expect(readFileSync(join(WEB, "src/app/App.tsx"), "utf8")).toMatch(/import\.meta\.env\.DEV \? lazy\(\(\) => import\("\.\.\/dev\/DevStates\.js"\)\) : null/);
    expect(readFileSync(join(WEB, "src/dev/DevStates.tsx"), "utf8")).toContain(MARKERS[0]);
    expect(JSON.parse(readFileSync(join(WEB, "package.json"), "utf8")).scripts.build).toContain("scripts/checkNoDevCode.mjs");
  });

  it("the build check finds the page's code in a bundle, and passes a clean one", () => {
    const dir = mkdtempSync(join(tmpdir(), "plimsoll-dist-"));
    try {
      mkdirSync(join(dir, "assets"));
      writeFileSync(join(dir, "assets", "index.js"), "console.log('app')");
      expect(filesWithDevCode(dir)).toEqual([]);
      writeFileSync(join(dir, "assets", "DevStates.js"), `h1("${MARKERS[0]}")`);
      expect(filesWithDevCode(dir)).toEqual(["DevStates.js"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
