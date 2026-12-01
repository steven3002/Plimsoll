import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const WEB = resolve(__dirname, "..");
const MARKER = "Every state (development only)";

describe("the development-only states page", () => {
  it("exists in the source", () => {
    expect(readFileSync(join(WEB, "src/dev/DevStates.tsx"), "utf8")).toContain(MARKER);
  });

  // Built as `pnpm build` builds it: vitest sets NODE_ENV=test, which would make Vite keep development code.
  // (With NODE_ENV=test the page does end up in the bundle, so this test does catch a leak.)
  const build = { ...process.env, NODE_ENV: "production" };

  it("is left out of a production build", () => {
    const out = mkdtempSync(join(tmpdir(), "plimsoll-build-"));
    try {
      execFileSync(process.execPath, [join(WEB, "node_modules/vite/bin/vite.js"), "build", "--outDir", out, "--emptyOutDir", "--logLevel", "error"], { cwd: WEB, stdio: "pipe", env: build });
      const files = readdirSync(join(out, "assets")).filter((f) => f.endsWith(".js"));
      expect(files.length).toBeGreaterThan(0);
      for (const f of files) {
        const js = readFileSync(join(out, "assets", f), "utf8");
        expect(js).not.toContain(MARKER);
        expect(js).not.toContain("dev/states");
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 240_000);
});
