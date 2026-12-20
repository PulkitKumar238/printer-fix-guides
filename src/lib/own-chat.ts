import { CALLBACK_RECIPIENT_EMAIL, brandName, issueLabel, type FunnelSession } from "./funnel";

export type ChatStep = "issue" | "printer" | "name" | "phone" | "review" | "sent";

export const CHAT_LAUNCHER_MS = 5000;
export const CHAT_GREETING_MS = 15000;
export const CHAT_REMINDER_MS = 10000;
export const CHAT_REPLY_DELAY_MS = 1100;

export function chatReminder(step: ChatStep): string | null {
  switch (step) {
    case "issue":
      return "Still there? Please choose a printer issue below to continue.";
    case "printer":
    case "name":
    case "phone":
    case "review":
    case "sent":
      return null;
  }
}

export const CHAT_ISSUES = [
  {
    value: "offline",
    label: "Printer is offline",
    acknowledgment: "Got it. Your printer is offline.",
  },
  {
    value: "not-printing",
    label: "Printer is not printing",
    acknowledgment: "Got it. Your printer isn't printing.",
  },
  {
    value: "wifi",
    label: "Wi-Fi keeps disconnecting",
    acknowledgment: "Got it. Your printer keeps losing its Wi-Fi connection.",
  },
  {
    value: "not-connecting",
    label: "Printer won't connect",
    acknowledgment: "Got it. Your printer isn't connecting.",
  },
  {
    value: "setup",
    label: "New printer setup",
    acknowledgment: "Got it. You need help setting up a new printer.",
  },
  {
    value: "scanner",
    label: "Scanner is not working",
    acknowledgment: "Got it. The scanner isn't working.",
  },
  {
    value: "driver",
    label: "Driver or software issue",
    acknowledgment: "Got it. You're having a printer driver or software issue.",
  },
  {
    value: "other",
    label: "Something else",
    acknowledgment: "Got it. You need help with another printer issue.",
  },
] as const;

export const CHAT_OPEN_EVENT = "nextguide:open-chat";

export function chatAllowed(pathname: string): boolean {
  return /^\/guide\/(model|steps)\/?$/.test(pathname);
}

export function openOwnChat(session?: FunnelSession) {
  if (typeof window === "undefined" || !chatAllowed(window.location.pathname)) return;
  window.dispatchEvent(
    new CustomEvent<FunnelSession | undefined>(CHAT_OPEN_EVENT, { detail: session }),
  );
}

export async function submitChatRequest(
  session: FunnelSession,
  name: string,
  phone: string,
  printerDetails = "",
) {
  if (!CALLBACK_RECIPIENT_EMAIL) throw new Error("Chat contact requests are not configured");
  const payload = {
    _subject:
      `New NextGuide Chat Contact Request - ${brandName(session.brand)} ${session.model ?? ""}`.trim(),
    _template: "table",
    "Customer name": name,
    "Phone number": phone,
    "Original issue": issueLabel(session.issue),
    "Printer brand": brandName(session.brand) || "Not selected",
    "Printer model": session.model || "Not provided",
    "Printer details from chat": printerDetails || "Not provided",
    "Device type": session.device || "Not provided",
    "Connection type": session.connection || "Not provided",
    "Session ID": session.sessionId,
    "Request source": "Automated chat",
  };
  const response = await fetch(
    `https://formsubmit.co/ajax/${encodeURIComponent(CALLBACK_RECIPIENT_EMAIL)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.success !== true && data.success !== "true"))
    throw new Error("Chat contact request failed");
}
