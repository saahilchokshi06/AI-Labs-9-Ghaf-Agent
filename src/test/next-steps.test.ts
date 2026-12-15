import { describe, expect, it } from "vitest";
import { activeNextStep } from "@/lib/next-steps";

describe("Next steps highlight", () => {
  it("highlights row 1 while documents remain to send", () => {
    expect(activeNextStep(3, 2)).toBe(1);
  });
  it("highlights row 2 when all requested documents are sent", () => {
    expect(activeNextStep(3, 3)).toBe(2);
  });
  it("highlights row 2 when nothing was asked", () => {
    expect(activeNextStep(0, 0)).toBe(2);
  });
});
