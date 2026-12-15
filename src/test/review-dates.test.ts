import { describe, expect, it } from "vitest";
import { demoReviewDates, dubaiToday } from "@/lib/review-dates";

describe("demo review dates", () => {
  it("opens 5 days ago and is due 30 days from today", () => {
    expect(demoReviewDates("2026-12-11")).toEqual({ openedOn: "2026-12-06", dueOn: "2027-01-10" });
  });
  it("never shows a deadline before today", () => {
    expect(demoReviewDates("2026-12-11", -5, -40).dueOn).toBe("2026-12-11");
  });
  it("counts today in Dubai time", () => {
    expect(dubaiToday(new Date("2026-12-10T21:30:00Z"))).toBe("2026-12-11");
  });
});
