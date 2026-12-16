import { describe, expect, it } from "vitest";
import { getReply } from "@/lib/chat";

describe("Nabat before the profile is complete", () => {
  const ctx = { lang: "en" as const, toSend: 3, sent: 1, held: 2, profileLocked: true };
  it("gives only the profile prompt, no counts", () => {
    for (const intent of ["what_to_send", "status", "free_text"] as const) {
      expect(getReply(intent, "hello", ctx)).toBe("Please finish your profile first so I can tell you which documents to send.");
    }
  });
  it("still hands over to a person", () => {
    expect(getReply("person", "Talk to a person", ctx)).toBe("A person will review it.");
  });
});
