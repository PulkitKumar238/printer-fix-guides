export const TAWK_SCRIPT_URL = "https://embed.tawk.to/6a9c539cd01cf0344798af34/1k1pad7r2";

export function chatAllowed(pathname: string): boolean {
  return /^\/guide\/(model|steps)\/?$/.test(pathname);
}

type TawkAPI = {
  onBeforeLoad?: () => void;
  onLoad?: () => void;
  onChatMessageAgent?: (message: unknown) => void;
  maximize?: () => void;
  minimize?: () => void;
  isChatMaximized?: () => boolean;
  showWidget?: () => void;
  hideWidget?: () => void;
  setAttributes?: (attributes: Record<string, string>, callback?: (error?: unknown) => void) => void;
  addEvent?: (name: string, metadata?: Record<string, string>, callback?: (error?: unknown) => void) => void;
  addTags?: (tags: string[], callback?: (error?: unknown) => void) => void;
};

/** Printer details shared with the agent: label -> value. */
export type ChatDetails = Record<string, string>;

type ChatState = {
  ready: boolean;
  allowed: boolean;
  failed: boolean;
  /** True once this visit asked for chat (countdown ended or a click); agent greetings only pop the window open after that. */
  opened: boolean;
  pending: Set<(opened: boolean) => void>;
};

declare global {
  interface Window {
    Tawk_API?: TawkAPI;
    Tawk_LoadStart?: Date;
    nextGuideTawk?: ChatState;
  }
}

function maximize(state: ChatState) {
  const api = window.Tawk_API;
  // Read the live address too: agent callbacks must never use stale route state.
  if (!state.ready || !state.allowed || !chatAllowed(window.location.pathname) || !api?.maximize) return false;
  api.showWidget?.();
  if (!api.isChatMaximized?.()) api.maximize();
  return true;
}

function settle(state: ChatState, opened: boolean) {
  for (const resolve of state.pending) resolve(opened);
  state.pending.clear();
}

/** Called after hydration and immediately before client-side navigation. */
export function syncTawkRoute(pathname: string) {
  if (typeof window === "undefined") return;
  const allowed = chatAllowed(pathname);
  let state = window.nextGuideTawk;
  if (!state && !allowed) return; // No script or API on initial excluded pages.
  if (!state) {
    state = { ready: false, allowed, failed: false, opened: false, pending: new Set() };
    window.nextGuideTawk = state;
    const chat = state;
    const api = window.Tawk_API = window.Tawk_API || {};
    api.onBeforeLoad = () => { api.hideWidget?.(); };
    api.onLoad = () => {
      chat.ready = true;
      chat.failed = false;
      if (chat.allowed && chatAllowed(window.location.pathname)) {
        if (chat.pending.size) settle(chat, maximize(chat));
        else if (/^\/guide\/model\/?$/.test(window.location.pathname)) maximize(chat);
        else { api.showWidget?.(); api.minimize?.(); }
      } else {
        api.hideWidget?.();
        settle(chat, false);
      }
    };
    api.onChatMessageAgent = () => {
      // Automatic greetings must not open the window before the steps-page countdown ends.
      if (chat.opened || /^\/guide\/model\/?$/.test(window.location.pathname)) maximize(chat);
    };
    window.Tawk_LoadStart = new Date();
    if (!document.querySelector(`script[src="${TAWK_SCRIPT_URL}"]`)) {
      const script = document.createElement("script");
      script.async = true;
      script.src = TAWK_SCRIPT_URL;
      script.charset = "UTF-8";
      script.setAttribute("crossorigin", "*");
      script.onerror = () => { chat.failed = true; settle(chat, false); };
      document.head.appendChild(script);
    }
  }
  state.allowed = allowed;
  if (!allowed) {
    window.Tawk_API?.hideWidget?.();
    settle(state, false);
  } else if (state.ready) {
    if (/^\/guide\/model\/?$/.test(pathname)) maximize(state);
    else {
      window.Tawk_API?.showWidget?.();
      // Keep the window closed on the steps page until the countdown (or a click) opens it.
      if (!state.opened) window.Tawk_API?.minimize?.();
    }
  }
}

/** Tawk keys allow only letters, digits and dashes; values are capped at 255 chars. */
function tawkKey(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "detail";
}

let sharedDetailsKey = "";

/** Attaches the selected printer details to the visitor so the agent sees them in the chat. */
function shareDetails(details: ChatDetails) {
  const api = window.Tawk_API;
  const payload: Record<string, string> = {};
  for (const [label, value] of Object.entries(details)) payload[tawkKey(label)] = (value || "-").slice(0, 255);
  const key = JSON.stringify(payload);
  if (key === sharedDetailsKey) return; // Avoid duplicate events on repeated opens.
  sharedDetailsKey = key;
  try {
    api?.setAttributes?.(payload, () => {});
    api?.addEvent?.("printer-details", payload, () => {});
  } catch {
    sharedDetailsKey = "";
  }
  sendDetailsMessage(details);
}

const SENT_KEY = "nextguide-chat-details-sent";

/** The chat text the visitor sends automatically, e.g. "Printer model: DeskJet 2755e". */
export function detailsMessage(details: ChatDetails) {
  const lines = Object.entries(details).map(([label, value]) => `${label}: ${value || "-"}`);
  return ["Hi, I need help with my printer. My details:", ...lines].join("\n");
}

/** Finds the message box inside Tawk's same-origin widget iframes. */
function findTawkComposer(): { input: HTMLTextAreaElement; doc: Document } | null {
  for (const frame of Array.from(document.querySelectorAll("iframe"))) {
    let doc: Document | null = null;
    try { doc = frame.contentDocument; } catch { continue; }
    if (!doc) continue;
    // Tawk keeps hidden copies of its editor; pick the one that is actually laid out.
    const inputs = doc.querySelectorAll<HTMLTextAreaElement>("textarea.tawk-chatinput-editor, textarea[placeholder*='message' i]");
    const input = Array.from(inputs).find((el) => el.getClientRects().length > 0);
    if (input) return { input, doc };
  }
  return null;
}

/**
 * Tawk has no API for visitor messages, so type the details into the widget's
 * own message box and send them once per funnel session.
 */
function sendDetailsMessage(details: ChatDetails) {
  const text = detailsMessage(details);
  try { if (sessionStorage.getItem(SENT_KEY) === text) return; } catch {}
  const started = Date.now();
  const attempt = () => {
    const composer = findTawkComposer();
    if (!composer) {
      if (Date.now() - started < 15000) window.setTimeout(attempt, 500);
      return;
    }
    const { input, doc } = composer;
    const view = doc.defaultView ?? window;
    const setValue = Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype, "value")?.set;
    input.focus();
    if (setValue) setValue.call(input, text); else input.value = text;
    input.dispatchEvent(new view.Event("input", { bubbles: true }));
    const sendButton = doc.querySelector<HTMLElement>(".tawk-chatinput-send, button[aria-label*='send' i]");
    if (sendButton) sendButton.click();
    else {
      const enter = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
      input.dispatchEvent(new view.KeyboardEvent("keydown", enter));
      input.dispatchEvent(new view.KeyboardEvent("keypress", enter));
      input.dispatchEvent(new view.KeyboardEvent("keyup", enter));
    }
    try { sessionStorage.setItem(SENT_KEY, text); } catch {}
  };
  attempt();
}

/** Opens the real conversation, queuing the request while the widget loads. */
export async function openTawkChat(details?: ChatDetails): Promise<boolean> {
  if (typeof window === "undefined" || !chatAllowed(window.location.pathname)) return false;
  syncTawkRoute(window.location.pathname);
  const state = window.nextGuideTawk;
  if (!state || state.failed) return false;
  state.opened = true;
  const opened = await waitAndMaximize(state);
  if (opened && details) shareDetails(details);
  return opened;
}

function waitAndMaximize(state: ChatState): Promise<boolean> {
  if (state.ready) return Promise.resolve(maximize(state));
  return new Promise((resolve) => {
    const finish = (opened: boolean) => {
      window.clearTimeout(timeout);
      state.pending.delete(finish);
      resolve(opened);
    };
    const timeout = window.setTimeout(() => finish(false), 20000);
    state.pending.add(finish);
  });
}
