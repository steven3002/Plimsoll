import { describe, expect, it } from "vitest";

import { PAGE_NOTICE_TEXT, pageNotice } from "../src/ui/pageNotice.js";

const ok = { online: true, connected: true, chainId: 9800, deployed: true };

describe("the page frame shows one notice at a time, most important first", () => {
  it("shows nothing when all is well, or when no wallet is connected", () => {
    expect(pageNotice(ok)).toBeNull();
    expect(pageNotice({ ...ok, connected: false, chainId: undefined })).toBeNull();
  });

  it("puts offline before the wrong network, and the wrong network before not deployed", () => {
    expect(pageNotice({ online: false, connected: true, chainId: 1, deployed: false })).toBe("offline");
    expect(pageNotice({ ...ok, chainId: 9801, deployed: false })).toBe("wrong-network");
    expect(pageNotice({ ...ok, deployed: false })).toBe("not-deployed");
  });

  it("keeps the existing wrong-network sentence", () => {
    expect(PAGE_NOTICE_TEXT["wrong-network"]).toBe("Switch your wallet to QoreChain testnet (chain 9800). Plimsoll runs on testnet only.");
  });
});
