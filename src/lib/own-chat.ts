import {
  isValidPhone,
  CALLBACK_RECIPIENT_EMAIL,
  brandName,
  issueLabel,
  type FunnelSession,
} from "./funnel";

export type ChatStep = "issue" | "help" | "details" | "phone" | "sent";

export const CHAT_LAUNCHER_MS = 5000;
export const CHAT_GREETING_MS = 15000;
export const CHAT_REMINDER_MS = 7000;
export const CHAT_REPLY_DELAY_MS = 1100;
export const CHAT_REQUEST_TIMEOUT_MS = 10000;

export function chatReminder(step: ChatStep): string | null {
  switch (step) {
    case "issue":
      return "Still there? Please choose a printer issue below to continue.";
    case "help":
      return "Still need help? You can ask another printer question here.";
    case "details":
    case "phone":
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
    "Customer name": name || "Not provided",
    "Phone number": phone,
    "Original issue": issueLabel(session.issue),
    "Printer brand": brandName(session.brand) || "Not selected",
    "Printer model": printerDetails || session.model || "Not provided",
    "Printer details from chat": printerDetails || "Not provided",
    "Device type": session.device || "Not provided",
    "Connection type": session.connection || "Not provided",
    "Session ID": session.sessionId,
    "Request source": "Website chat",
  };
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), CHAT_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://formsubmit.co/ajax/${encodeURIComponent(CALLBACK_RECIPIENT_EMAIL)}`,
      {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const data = await response.json().catch(() => null);
    if (import.meta.env.DEV && (!response.ok || String(data?.success) !== "true")) {
      const message = typeof data?.message === "string" ? data.message : "";
      const reason =
        response.status === 429
          ? "rate limited"
          : /activat|confirm your email/i.test(message)
            ? "activation required"
            : /captcha/i.test(message)
              ? "captcha required"
              : /referrer|referer|origin|localhost/i.test(message)
                ? "origin check failed"
                : data === null
                  ? "non-JSON response"
                  : "submission rejected";
      throw new Error("FormSubmit HTTP " + response.status + " (" + reason + ")");
    }
    if (!response.ok || (data?.success !== true && data?.success !== "true"))
      throw new Error("Chat contact request failed");
  } finally {
    window.clearTimeout(timeout);
  }
}

export function chatName(text: string, expectingName: boolean) {
  const intro = /^(?:my name is|my name['’]s|i am|i['’]m|this is)\s+/i;
  if (!expectingName && !intro.test(text)) return null;
  const candidate = text.replace(intro, "").replace(/[.!]$/, "").trim();
  if (
    candidate.length < 2 ||
    candidate.length > 80 ||
    !/^\p{L}[\p{L}\p{M}'’.-]*(?:\s+\p{L}[\p{L}\p{M}'’.-]*){0,3}$/u.test(candidate) ||
    /\b(?:no|nope|thanks|yes|ok|hello|hi|help|please|hp|canon|epson|brother|offline|error|code|paper|jam|wifi|printer|printing|print|driver|not|working|stuck|still|it|is|the|my|i|can't|don't|need|want|call|me|having|trying|unable|getting|windows|usb|setup|connect)\b/i.test(
      candidate,
    )
  )
    return null;
  return candidate.charAt(0).toUpperCase() + candidate.slice(1);
}

export function callbackDetails(text: string) {
  const match = text
    .trim()
    .match(
      /^(.+?)[,;:\s]+(?:and\s+)?(?:(?:my\s+)?(?:phone|number|phone number)(?:\s+is)?[:\s]+)?(\+?[\d(][\d(). -]*\d)$/i,
    );
  if (!match || !isValidPhone(match[2]!)) return null;
  const name = chatName(match[1]!, true);
  return name ? { name, phone: match[2]! } : null;
}

export function printerIdentity(value: string) {
  const parts = value.trim().split(/\s*(?:[,;]|\band my name is\b)\s*/i);
  const modelIndex = parts.findIndex(
    (part) =>
      /^(?:[\p{L}0-9][\p{L}0-9 .\/-]{0,78})$/u.test(part) &&
      (/^(?:hp|canon|epson|brother|samsung|lexmark|xerox|deskjet|officejet|laserjet|pixma|ecotank)\b/i.test(
        part,
      ) ||
        /\d/.test(part)),
  );
  const model = parts[modelIndex];
  if (!model || parts.length > 2) return null;
  const other = parts[1 - modelIndex];
  const name = other ? chatName(other, true) : null;
  if (other && !name) return null;
  return { model, name };
}
