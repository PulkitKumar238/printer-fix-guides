import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_OPEN_EVENT,
  CHAT_ISSUES,
  CHAT_LAUNCHER_MS,
  CHAT_GREETING_MS,
  CHAT_REMINDER_MS,
  chatAllowed,
  chatReminder,
  openOwnChat,
  submitChatRequest,
} from "@/lib/own-chat";

beforeEach(() => window.history.replaceState({}, "", "/"));

describe("site-owned chat entry", () => {
  it("shows chat only on the model and steps pages", () => {
    expect(chatAllowed("/guide/model")).toBe(true);
    expect(chatAllowed("/guide/steps")).toBe(true);
    expect(chatAllowed("/guide/callback")).toBe(false);
    expect(chatAllowed("/guide/select/setup")).toBe(false);
    expect(chatAllowed("/")).toBe(false);
  });

  it("offers common printer issues before requesting contact details", () => {
    expect(CHAT_ISSUES.map((issue) => issue.value)).toEqual([
      "offline",
      "not-printing",
      "wifi",
      "not-connecting",
      "setup",
      "scanner",
      "driver",
      "other",
    ]);
  });

  it("shows the launcher, greeting, then one issue reminder", () => {
    expect(CHAT_LAUNCHER_MS).toBe(5000);
    expect(CHAT_GREETING_MS).toBe(15000);
    expect(CHAT_REMINDER_MS).toBe(10000);
    expect(chatReminder("issue")).toContain("choose a printer issue");
    expect(chatReminder("printer")).toBeNull();
    expect(chatReminder("name")).toBeNull();
    expect(chatReminder("phone")).toBeNull();
    expect(chatReminder("review")).toBeNull();
    expect(chatReminder("sent")).toBeNull();
  });

  it("opens only on eligible routes and passes the current session", () => {
    const handler = vi.fn();
    window.addEventListener(CHAT_OPEN_EVENT, handler);
    const session = { sessionId: "NG-TEST", issue: "setup", model: "DeskJet 2755e" };
    openOwnChat(session);
    expect(handler).not.toHaveBeenCalled();
    window.history.replaceState({}, "", "/guide/steps");
    openOwnChat(session);
    expect(handler).toHaveBeenCalledTimes(1);
    expect((handler.mock.calls[0]?.[0] as CustomEvent | undefined)?.detail).toEqual(session);
    window.removeEventListener(CHAT_OPEN_EVENT, handler);
  });

  it("sends a named contact request with the selected printer details", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ success: "true" }),
    } as Response);
    await submitChatRequest(
      { sessionId: "NG-TEST", issue: "setup", brand: "hp", model: "DeskJet 2755e" },
      "Test Visitor",
      "+64 210000000",
      "HP DeskJet",
    );
    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(url).toMatch(/^https:\/\/formsubmit\.co\/ajax\//);
    expect(options?.method).toBe("POST");
    expect(JSON.parse(String(options?.body))).toMatchObject({
      "Customer name": "Test Visitor",
      "Phone number": "+64 210000000",
      "Original issue": "New Printer Setup",
      "Printer brand": "HP",
      "Printer model": "DeskJet 2755e",
      "Printer details from chat": "HP DeskJet",
      "Session ID": "NG-TEST",
    });
    fetchMock.mockRestore();
  });
});
