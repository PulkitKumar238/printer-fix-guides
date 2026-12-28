import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import { MessageCircle, Send, X } from "lucide-react";
import { isValidPhone, useFunnel } from "@/lib/funnel";

import {
  callbackDetails,
  printerIdentity,
  chatName,
  CHAT_AUTO_OPEN_EVENT,
  CHAT_OPEN_EVENT,
  CHAT_LAUNCHER_MS,
  CHAT_GREETING_MS,
  CHAT_REMINDER_MS,
  CHAT_REPLY_DELAY_MS,
  chatAllowed,
  chatReminder,
  submitChatRequest,
  type ChatStep,
} from "@/lib/own-chat";

type Message = { role: "assistant" | "visitor"; text: string };

function question(step: "issue" | "sent") {
  switch (step) {
    case "issue":
      return "What’s happening with your printer?";
    case "sent":
      return "Your request was sent. Our team can contact you about your printer issue.";
  }
}

export function OwnChat() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { session, update } = useFunnel();

  const [open, setOpen] = useState(false);
  const [launcherVisible, setLauncherVisible] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [started, setStarted] = useState(false);
  const [typing, setTyping] = useState(false);
  const [step, setStep] = useState<ChatStep>("issue");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [printerModel, setPrinterModel] = useState("");
  const [name, setName] = useState("");

  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [retryContact, setRetryContact] = useState<{ name: string; phone: string } | null>(null);
  const sendingRef = useRef(false);
  const conversationVersion = useRef(0);
  const [stickerDismissed, setStickerDismissed] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  const startedRef = useRef(false);
  const typingRef = useRef(false);
  const replyTimer = useRef<number | null>(null);
  const openedOnSteps = useRef(false);
  const honeypot = useRef<HTMLInputElement>(null);
  const declined = useRef(false);
  const minimized = useRef(false);
  const reopened = useRef(false);
  const remindedFor = useRef<ChatStep | null>(null);
  const allowed = chatAllowed(pathname);

  const scheduleAssistant = useCallback((text: string, nextStep?: ChatStep) => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    typingRef.current = true;
    setTyping(true);
    replyTimer.current = window.setTimeout(() => {
      setMessages((previous) => [...previous, { role: "assistant", text }]);
      if (nextStep) setStep(nextStep);
      typingRef.current = false;
      setTyping(false);
      replyTimer.current = null;
    }, CHAT_REPLY_DELAY_MS);
  }, []);

  const greeting = "👋 Hi, I’m Hazel. I can help you request a call from a PrinterFix technician.";
  const begin = () => {
    conversationVersion.current += 1;
    setRetryContact(null);
    startedRef.current = true;
    declined.current = false;
    minimized.current = false;
    reopened.current = false;

    remindedFor.current = null;
    setStep(session?.callbackSent ? "sent" : "issue");
    setMessages([
      {
        role: "assistant",
        text: greeting,
      },
    ]);
    scheduleAssistant(question(session?.callbackSent ? "sent" : "issue"));
    setInput("");
    setName("");
    setPrinterModel("");
    setError("");
    if (!openRef.current) setPreviewText(greeting);
    setStarted(true);
  };

  const start = () => {
    if (!startedRef.current) begin();
  };

  useEffect(() => {
    if (!allowed) {
      setOpen(false);
      setLauncherVisible(false);
      setInput("");
      setRetryContact(null);
      setName("");
      setMessages([]);
      startedRef.current = false;
      setStarted(false);
      conversationVersion.current += 1;
      sendingRef.current = false;
      setSending(false);
      if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
      setTyping(false);
      typingRef.current = false;
      return undefined;
    }
    if (/^\/guide\/model\/?$/.test(pathname) && session) {
      setOpen(false);
      setLauncherVisible(false);
      setPreviewText("");
      conversationVersion.current += 1;
      sendingRef.current = false;
      setSending(false);
      setRetryContact(null);
      startedRef.current = false;
      typingRef.current = false;
      if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
      replyTimer.current = null;
      setTyping(false);
      setStarted(false);
      setMessages([]);
      const launcherTimer = window.setTimeout(() => setLauncherVisible(true), CHAT_LAUNCHER_MS);
      const greetingTimer = window.setTimeout(() => {
        if (!startedRef.current) begin();
      }, CHAT_GREETING_MS);
      return () => {
        window.clearTimeout(launcherTimer);
        window.clearTimeout(greetingTimer);
      };
    } else if (/^\/guide\/steps\/?$/.test(pathname)) {
      openedOnSteps.current = false;
      minimized.current = false;
      reopened.current = false;
      setPreviewText("");
      setOpen(false);
      setLauncherVisible(true);
    }
    return undefined;
    // Only route entry changes the conversation timing, not visitor input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, !!session]);

  useEffect(
    () => () => {
      if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    },
    [],
  );

  useEffect(() => {
    const onOpen = (event: Event) => {
      if (
        event.type === CHAT_AUTO_OPEN_EVENT &&
        (openedOnSteps.current || step === "sent" || session?.callbackSent)
      )
        return;
      setLauncherVisible(true);
      start();
      setPreviewText("");
      setOpen(true);
    };
    window.addEventListener(CHAT_OPEN_EVENT, onOpen);
    window.addEventListener(CHAT_AUTO_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(CHAT_OPEN_EVENT, onOpen);
      window.removeEventListener(CHAT_AUTO_OPEN_EVENT, onOpen);
    };
    // The listener needs the latest conversation state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, started, step]);

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages, open, step]);

  useEffect(() => {
    openRef.current = open;
    if (open) {
      if (/^\/guide\/steps\/?$/.test(pathname)) openedOnSteps.current = true;
      setPreviewText("");
    }
  }, [open, pathname]);

  useEffect(() => {
    const reminder = chatReminder(step);
    if (!allowed || !started || step === "sent" || typing || sending || error || declined.current)
      return;
    const shouldReopen = !open && minimized.current && !reopened.current;
    if (!open && !shouldReopen) return;
    if (!shouldReopen && (!reminder || input.trim() || remindedFor.current === step)) return;
    const timer = window.setTimeout(() => {
      if (shouldReopen) {
        reopened.current = true;
        setOpen(true);
        return;
      }
      if (!reminder || typingRef.current || remindedFor.current === step || input.trim()) return;
      remindedFor.current = step;
      setMessages((previous) => [...previous, { role: "assistant", text: reminder }]);
    }, CHAT_REMINDER_MS);
    return () => window.clearTimeout(timer);
  }, [allowed, started, step, open, input, typing, sending, error]);

  if (!allowed || (!launcherVisible && !open)) return null;

  const reply = (visitorText: string, next: ChatStep, assistantText: string) => {
    if (typingRef.current) return;
    remindedFor.current = null;
    setMessages((previous) => [...previous, { role: "visitor", text: visitorText }]);
    scheduleAssistant(assistantText, next);
    setInput("");
    setError("");
  };

  const askModel = "What’s your printer model? You can include your first name if you’d like.";
  const askPhone =
    "If you’d like a PrinterFix technician to walk you through it by phone, what’s the best number to call?";
  const contact = step === "phone" ? callbackDetails(input) : null;
  const requestingCall = step === "phone" && (isValidPhone(input) || !!contact);
  const submitAnswer = (event: FormEvent) => {
    event.preventDefault();
    const value = input.trim();
    if (!value || typingRef.current || sending) return;
    if (
      /^(?:hi+|hey+|hello+|hiya|good (?:morning|afternoon|evening))(?:\s+(?:there|hazel))?[!.,?\s👋]*$/iu.test(
        value,
      )
    )
      return reply(value, step, "Hi! 👋 What can I help you with today?");
    if (step === "sent" || session?.callbackSent)
      return reply(value, "sent", "Your callback request is already with the team.");
    if (
      /^(no thanks|no|skip|cancel|stop|no call|no callback|no thank you|i don['’]?t want a call)[.!]?$/i.test(
        value,
      )
    ) {
      declined.current = true;
      setRetryContact(null);
      setName("");
      setPrinterModel("");
      return reply(
        value,
        "help",
        "That’s fine. You can describe your printer issue here without sharing contact details.",
      );
    }
    if (/\b(?:charges?|costs?|price|pricing|fees?|free|paid|pay|how much)\b/i.test(value)) {
      return reply(
        value,
        step,
        "I don’t have confirmed pricing. Please check any charges with the support team before agreeing to service.",
      );
    }
    if (/^(?:please )?(?:call me|request a callback|callback)$/i.test(value)) {
      declined.current = false;
      return reply(value, "phone", askPhone);
    }
    if (contact) return void sendRequest(contact.phone, contact.name);
    if (step === "phone" && isValidPhone(value)) return void sendRequest(value);
    if (step === "phone" && /^[+\d(). -]+$/.test(value))
      return setError("Check the number and include your area code.");
    if (declined.current)
      return reply(
        value,
        "help",
        "Thanks for explaining. You can find model-specific help on your printer manufacturer’s support site.",
      );
    if (/^(?:i )?(?:don['’]?t know|not sure|no idea)[.!]?$/i.test(value))
      return reply(
        value,
        "help",
        "That’s okay. The model is usually on the front of the printer. You can also request a callback without it.",
      );
    if (/^0x[0-9a-f]+$/i.test(value) || /\b(?:error|code)\b/i.test(value))
      return reply(
        value,
        step,
        "Thanks for sharing that error. Check your model’s support guide for the meaning of the code.",
      );
    const isBrandOnly = (text: string) =>
      /^(?:hp|canon|epson|brother|samsung|lexmark|xerox|ricoh|kyocera|pantum|other)$/i.test(
        text.trim(),
      );
    if (isBrandOnly(value) && step === "phone")
      return reply(
        value,
        "phone",
        "Thanks for the brand. You can include the model number too, if you know it.",
      );
    if (isBrandOnly(value))
      return reply(value, "details", "Thanks! What model number is on the printer label?");
    const identity = printerIdentity(value);
    if (
      identity &&
      !/\b(?:error|code|offline|jam|cannot|help|issue|failed|not|won't)\b/i.test(value) &&
      !isValidPhone(value)
    ) {
      setPrinterModel(identity.model);
      if (identity.name) setName(identity.name);
      return reply(
        value,
        "phone",
        `Thanks${identity.name ? ", " + identity.name : ""}! I’ve got the model, ${identity.model}. ${askPhone}`,
      );
    }
    const visitor =
      chatName(value, false) ??
      (step === "details" && /^[A-Z]\p{L}+(?: [A-Z]\p{L}+)?$/u.test(value)
        ? chatName(value, true)
        : null);
    if (visitor) {
      setName(visitor);
      return reply(value, "phone", `Thanks, ${visitor}! ${askPhone}`);
    }
    if (step === "phone")
      return reply(
        value,
        "phone",
        "I can help arrange a callback here. For detailed troubleshooting, check the manufacturer’s support guide for your model.",
      );
    if (step === "details" && /^(?:what|how|why|where|can|does|will)\b|[?]$/i.test(value))
      return reply(
        value,
        "details",
        "I can help with callback requests. For model-specific answers, the manufacturer’s support guide is the best place to check.",
      );
    if (step === "details")
      return reply(
        value,
        "details",
        "Thanks for explaining. A brand or model from the printer label is enough. You can also choose a callback.",
      );
    if (/^(?:ok(?:ay)?|yes|thanks?|thank you|please help|help|can you help me)[.!?]?$/i.test(value))
      return reply(value, "issue", "Of course. What’s happening when you try to use your printer?");
    if (session?.model && !isBrandOnly(session.model)) {
      setPrinterModel(session.model);
      return reply(
        value,
        "phone",
        "Thanks for explaining. I have the model you entered, " + session.model + ". " + askPhone,
      );
    }
    reply(value, "details", "Yes, I can help you with that. " + askModel);
  };

  const sendRequest = async (phone: string, visitorName = name, retry = false) => {
    if (sendingRef.current || typingRef.current || !session || session.callbackSent) return;
    if (honeypot.current?.value) return;

    const version = conversationVersion.current;
    sendingRef.current = true;
    setSending(true);
    setError("");
    setRetryContact(null);
    setInput("");
    setName(visitorName);
    setStep("phone");
    if (!retry) {
      setMessages((previous) => [...previous, { role: "visitor", text: phone }]);
    }
    try {
      await submitChatRequest(session, visitorName, phone, printerModel);
      if (conversationVersion.current !== version) return;
      setMessages((previous) => [...previous, { role: "assistant", text: question("sent") }]);
      update({ callbackSent: true });
      setStep("sent");
    } catch (error) {
      if (conversationVersion.current !== version) return;
      setRetryContact({ name: visitorName, phone });
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: "I received your number here, but the callback request could not be confirmed. You can retry or keep asking printer questions.",
        },
      ]);
      const detail =
        error instanceof Error && error.message.startsWith("FormSubmit HTTP ")
          ? error.message
          : error instanceof Error && error.name === "AbortError"
            ? "FormSubmit request timed out."
            : "Network or submission error.";
      if (import.meta.env.DEV) setError(detail);
    } finally {
      if (conversationVersion.current === version) {
        sendingRef.current = false;
        setSending(false);
      }
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(390px,calc(100vw-2rem))] font-sans sm:bottom-6 sm:right-6">
      {open ? (
        <section
          className="flex h-[min(600px,calc(100dvh-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
          aria-label="Printer help chat"
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-3">
              <MessageCircle className="h-6 w-6" aria-hidden />
              <div>
                <p className="font-bold">Printer Help Chat</p>
                <p className="text-xs opacity-90">Hazel · chatbot</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                minimized.current = true;
                setOpen(false);
              }}
              className="rounded p-1 hover:bg-white/15"
              aria-label="Minimize chat"
            >
              <X className="h-5 w-5" />
            </button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4" aria-live="polite">
            {messages.map((message, index) => (
              <p
                key={index}
                className={`max-w-[90%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${message.role === "visitor" ? "ml-auto bg-primary text-primary-foreground" : "mr-auto border border-border bg-background text-foreground"}`}
              >
                {message.text}
              </p>
            ))}
            {typing && (
              <div
                role="status"
                aria-label="Hazel is typing"
                className="mr-auto flex w-fit items-center gap-1 rounded-2xl border border-border bg-background px-4 py-3"
              >
                <span className="sr-only">Hazel is typing</span>
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
                    style={{ animationDelay: `${index * 150}ms` }}
                    aria-hidden="true"
                  />
                ))}
              </div>
            )}
            <div ref={bottom} />
          </div>
          <div className="max-h-[65%] overflow-y-auto space-y-3 border-t border-border bg-background p-4">
            {!typing && (
              <>
                {requestingCall && (
                  <p className="text-xs text-muted-foreground" id="request-purpose">
                    Send your contact and printer details to PrinterFix via FormSubmit to request a
                    call.
                  </p>
                )}
                <form onSubmit={submitAnswer} className="flex gap-2">
                  <input
                    aria-label={
                      step === "details"
                        ? "Printer model (name optional)"
                        : step === "phone"
                          ? "Phone number or question"
                          : "Ask a printer question"
                    }
                    disabled={sending}
                    placeholder={
                      step === "phone"
                        ? "Phone number or question"
                        : step === "details"
                          ? "Printer model (name optional)"
                          : "Describe the issue or error"
                    }
                    autoComplete="off"
                    maxLength={280}
                    value={input}
                    onChange={(e) => {
                      setError("");
                      setInput(e.target.value);
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-input px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    aria-describedby={requestingCall ? "request-purpose" : undefined}
                    aria-label={requestingCall ? "Send callback request" : "Send answer"}
                    className="rounded-lg bg-primary px-3 text-primary-foreground"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                </form>
                {sending && (
                  <p role="status" className="text-xs text-muted-foreground">
                    Requesting callback…
                  </p>
                )}
                {retryContact && !sending && (
                  <button
                    type="button"
                    className="text-sm font-semibold text-primary underline"
                    onClick={() => void sendRequest(retryContact.phone, retryContact.name, true)}
                  >
                    Retry callback request
                  </button>
                )}
                {(step === "help" || step === "details") && (
                  <div className="flex justify-between text-sm text-primary">
                    <button
                      className="font-semibold"
                      onClick={() => {
                        declined.current = false;
                        reply("Request a callback", "phone", askPhone);
                      }}
                    >
                      Request a callback
                    </button>
                  </div>
                )}
              </>
            )}
            {step === "sent" && (
              <p className="text-sm text-muted-foreground">
                You can minimize this chat while you wait.
              </p>
            )}
            <input
              ref={honeypot}
              name="_honey"
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        </section>
      ) : (
        <div className="space-y-2">
          {!previewText && !stickerDismissed && (
            <div className="relative ml-auto w-60 pr-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  start();
                  setOpen(true);
                }}
                className="relative z-10 w-full rounded-xl bg-orange-500 px-5 py-5 text-center text-lg font-semibold italic leading-snug text-white shadow-lg hover:bg-orange-600"
              >
                Ask Hazel about your printer!
              </button>
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-1/2 h-5 w-5 rotate-45 bg-orange-500"
              />
              <button
                type="button"
                onClick={() => setStickerDismissed(true)}
                className="absolute right-0 top-0 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-orange-600 text-white shadow"
                aria-label="Dismiss chat prompt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {previewText && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-left text-sm text-foreground shadow-lg"
            >
              {previewText}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              start();
              setPreviewText("");
              setOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-4 font-semibold text-primary-foreground shadow-xl"
            aria-label="Open printer help chat"
          >
            <MessageCircle className="h-5 w-5" /> Chat with Hazel
          </button>
        </div>
      )}
    </div>
  );
}
