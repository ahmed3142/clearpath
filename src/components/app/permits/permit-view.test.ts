import { describe, expect, test } from "vitest";
import fixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import { permitTone, sortedPermits } from "./permit-view";

const permits = toLiveBoe(fixture as BoeResponse).permits;
const byId = (id: string) => permits.find((p) => p.id === id)!;

describe("permitTone with the API's permits", () => {
  test("missing and required blocks; missing to check asks for confirmation", () => {
    expect(permitTone(byId("btrc-noc-radio"), undefined)).toBe("blocking");
    expect(permitTone(byId("btrc-noc-bluetooth"), undefined)).toBe("confirm");
    expect(permitTone(byId("ccie-irc"), undefined)).toBe("on-file");
  });

  test("a permit received in the demo reads as received, even once the API has it on file", () => {
    const received = { ...byId("btrc-noc-radio"), status: "on file" as const };

    expect(permitTone(received, "applied")).toBe("applied");
    expect(permitTone(byId("none-found"), "applied")).toBe("checked");
  });
});

describe("sortedPermits", () => {
  test("puts what blocks first and keeps a received permit where it was", () => {
    const before = sortedPermits(permits, {}).map((p) => p.id);
    const afterList = permits.map((p) => (p.id === "btrc-noc-radio" ? { ...p, status: "on file" as const } : p));

    const after = sortedPermits(afterList, { "btrc-noc-radio": "applied" }).map((p) => p.id);

    expect(before[0]).toBe("btrc-noc-radio");
    expect(after).toEqual(before);
  });
});
