import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  callbackDetails,
  chatName,
  CHAT_OPEN_EVENT,
  CHAT_LAUNCHER_MS,
  CHAT_GREETING_MS,
  CHAT_REMINDER_MS,
  chatAllowed,
  chatReminder,
  openOwnChat,
  sendCallbackRequest,
  submitChatRequest,
} from "@/lib/own-chat";

beforeEach(() => window.history.replaceState({}, "", "/"));

it("accepts a slow callback response without sending a duplicate", async () => {
  vi.useFakeTimers();
  const request = vi.spyOn(globalThis, "fetch").mockImplementation(
    (_url, options) =>
      new Promise<Response>((resolve, reject) => {
        options?.signal?.addEventListener("abort", () => reject(options.signal?.reason));
        setTimeout(() => resolve(new Response(JSON.stringify({ success: true }))), 12000);
      }),
  );
  try {
    const delivery = expect(sendCallbackRequest({ "Session ID": "TEST" })).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(12000);
    await delivery;
    expect(request).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    request.mockRestore();
    vi.useRealTimers();
  }
});

describe("site-owned chat entry", () => {
  it("shows chat only on the model and steps pages", () => {
    expect(chatAllowed("/guide/model")).toBe(true);
    expect(chatAllowed("/guide/steps")).toBe(true);
    expect(chatAllowed("/guide/callback")).toBe(false);
    expect(chatAllowed("/guide/select/setup")).toBe(false);
    expect(chatAllowed("/")).toBe(false);
  });

  it("shows the launcher, greeting, then one issue reminder", () => {
    expect(CHAT_LAUNCHER_MS).toBe(5000);
    expect(CHAT_GREETING_MS).toBe(15000);
    expect(CHAT_REMINDER_MS).toBe(7000);
    expect(chatReminder("issue")).toContain("type a few words");
    expect(chatReminder("help")).toContain("printer question");
    expect(chatReminder("details")).toBeNull();

    expect(chatReminder("phone")).toBeNull();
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
      "Printer model": "HP DeskJet",
      "Printer details from chat": "HP DeskJet",
      "Session ID": "NG-TEST",
    });
    fetchMock.mockRestore();
  });
});

it("recognizes introductions without treating printer symptoms as names", () => {
  expect(chatName("my name is pulkit", false)).toBe("Pulkit");
  expect(chatName("Alex Smith", true)).toBe("Alex Smith");
  for (const text of [
    "error 123",
    "paper stuck",
    "HP DeskJet",
    "still not working",
    "no thanks",
    "I'm having trouble",
  ])
    expect(chatName(text, true)).toBeNull();
});

it("separates callback details from printer errors", () => {
  expect(callbackDetails("Pulkit, +64 21 000 0000")).toEqual({
    name: "Pulkit",
    phone: "+64 21 000 0000",
  });
  expect(callbackDetails("my name is Pulkit and my number is 1234567890")?.name).toBe("Pulkit");
  expect(callbackDetails("printer error 1234567890")).toBeNull();
});
