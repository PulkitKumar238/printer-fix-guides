import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import { MessageCircle, Send, X } from "lucide-react";
import { isValidPhone, readFunnelSession, useFunnel, type FunnelSession } from "@/lib/funnel";
import {
  GENERIC_PRINTER_REPLY,
  printerQuestionReply,
  withQuickCallbackOffer,
} from "@/lib/printer-answers";
import {
  CHAT_OPEN_EVENT,
  CHAT_ISSUES,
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

function question(step: ChatStep) {
  switch (step) {
    case "issue":
      return "Our support team is here to help. Please choose the printer issue you're experiencing below.";
    case "printer":
      return "Which printer brand or model are you using? A brand name is fine if you don't know the model.";
    case "name":
      return "Thanks! May I have your name, please?";
    case "phone":
      return "What phone number can a support agent call to help you quickly?";
    case "review":
      return "Please check your details, then send your contact request.";
    case "sent":
      return "Your request was sent. Our team can contact you about your printer issue.";
  }
}

export function OwnChat() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { session, update } = useFunnel();
  const [chatSession, setChatSession] = useState<FunnelSession | null>(null);
  const [open, setOpen] = useState(false);
  const [launcherVisible, setLauncherVisible] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [started, setStarted] = useState(false);
  const [typing, setTyping] = useState(false);
  const [step, setStep] = useState<ChatStep>("issue");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [printerDetails, setPrinterDetails] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [unreadReminder, setUnreadReminder] = useState(false);
  const [stickerDismissed, setStickerDismissed] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  const startedRef = useRef(false);
  const typingRef = useRef(false);
  const replyTimer = useRef<number | null>(null);
  const startedAt = useRef(Date.now());
  const honeypot = useRef<HTMLInputElement>(null);
  const remindedFor = useRef<ChatStep | null>(null);
  const contactOfferShown = useRef(false);
  const latestSession = chatSession ?? session;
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

  const begin = () => {
    startedRef.current = true;
    startedAt.current = Date.now();
    remindedFor.current = null;
    contactOfferShown.current = false;
    setStep("issue");
    setMessages([
      { role: "assistant", text: "👋 Hi! I’m Hazel, your automated printer help assistant." },
    ]);
    scheduleAssistant(question("issue"));
    setInput("");
    setName("");
    setPhone("");
    setPrinterDetails("");
    setError("");
    setUnreadReminder(false);
    if (!openRef.current)
      setPreviewText("👋 Hi! I’m Hazel, your automated printer help assistant.");
    setStarted(true);
  };

  const start = () => {
    if (!startedRef.current) begin();
  };

  useEffect(() => {
    if (!allowed) {
      setOpen(false);
      setLauncherVisible(false);
      return undefined;
    }
    if (/^\/guide\/model\/?$/.test(pathname) && session) {
      const current = readFunnelSession();
      setChatSession(current);
      setOpen(false);
      setLauncherVisible(false);
      setPreviewText("");
      startedRef.current = false;
      contactOfferShown.current = false;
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
      const details = (event as CustomEvent<FunnelSession | undefined>).detail;
      if (details) setChatSession(details);
      setLauncherVisible(true);
      start();
      setPreviewText("");
      setOpen(true);
    };
    window.addEventListener(CHAT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CHAT_OPEN_EVENT, onOpen);
    // The listener needs the latest conversation state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, started, step]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [messages, open, step]);

  useEffect(() => {
    openRef.current = open;
    if (open) {
      setUnreadReminder(false);
      setPreviewText("");
    }
  }, [open]);

  useEffect(() => {
    const reminder = chatReminder(step);
    if (!allowed || !started || !reminder || remindedFor.current === step) return;
    const timer = window.setTimeout(() => {
      if (remindedFor.current === step) return;
      remindedFor.current = step;
      scheduleAssistant(reminder);
      if (!openRef.current) {
        setUnreadReminder(true);
        setPreviewText(reminder);
      }
    }, CHAT_REMINDER_MS);
    return () => window.clearTimeout(timer);
  }, [allowed, started, step, scheduleAssistant]);

  if (!allowed || (!launcherVisible && !open)) return null;

  const reply = (visitorText: string, next: ChatStep, assistantText: string) => {
    if (typingRef.current) return;
    remindedFor.current = step === "issue" && next === "issue" ? "issue" : null;
    setMessages((previous) => [...previous, { role: "visitor", text: visitorText }]);
    scheduleAssistant(assistantText, next);
    setInput("");
    setError("");
  };

  const chooseIssue = (choice: (typeof CHAT_ISSUES)[number]) => {
    if (typingRef.current) return;
    update({ issue: choice.value });
    const nextSession = { ...latestSession, issue: choice.value } as FunnelSession;
    setChatSession(nextSession);
    reply(choice.label, "printer", `${choice.acknowledgment} ${question("printer")}`);
  };

  const answerQuestion = (visitorText: string, answer: string) => {
    if (!phone && !contactOfferShown.current) {
      contactOfferShown.current = true;
      reply(visitorText, name ? "phone" : "name", withQuickCallbackOffer(answer, Boolean(name)));
      return;
    }
    reply(visitorText, step, answer);
  };

  const submitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (typingRef.current) return;
    const value = input.trim();
    if (!value) return setError("Please type a message.");
    const answer = printerQuestionReply(value);
    if (step === "issue" || step === "review" || step === "sent") {
      answerQuestion(value, answer ?? GENERIC_PRINTER_REPLY);
      return;
    }
    if (answer) {
      answerQuestion(value, answer);
      return;
    }
    if (step === "printer") {
      setPrinterDetails(value);
      reply(value, "name", question("name"));
    } else if (step === "name") {
      if (value.length < 2 || value.length > 80) return setError("Please enter your name.");
      setName(value);
      reply(value, "phone", question("phone"));
    } else if (step === "phone") {
      if (!isValidPhone(value)) {
        if (/[a-z]/i.test(value)) {
          answerQuestion(value, GENERIC_PRINTER_REPLY);
          return;
        }
        return setError(
          "Please enter a valid phone number, including your country code if needed.",
        );
      }
      setPhone(value);
      reply(value, "review", question("review"));
    }
  };

  const sendRequest = async () => {
    if (sending || typingRef.current || !latestSession) return;
    if (honeypot.current?.value) return;
    if (Date.now() - startedAt.current < 2000) {
      setError("Please wait a moment and try again.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await submitChatRequest(latestSession, name, phone, printerDetails);
      scheduleAssistant(question("sent"), "sent");
    } catch {
      setError("We couldn’t send your request. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(390px,calc(100vw-2rem))] font-sans sm:bottom-6 sm:right-6">
      {open ? (
        <section
          className="flex h-[min(600px,calc(100dvh-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
          aria-label="Automated printer help chat"
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-3">
              <MessageCircle className="h-6 w-6" aria-hidden />
              <div>
                <p className="font-bold">Printer Help Chat</p>
                <p className="text-xs opacity-90">Hazel · automated assistant</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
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
          <div className="space-y-3 border-t border-border bg-background p-4">
            {step === "issue" && !typing && (
              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1">
                {CHAT_ISSUES.map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() => chooseIssue(choice)}
                    className="rounded-lg border border-primary px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            )}
            {!typing && (
              <form onSubmit={submitAnswer} className="flex gap-2">
                <label className="sr-only" htmlFor="own-chat-answer">
                  {step === "printer"
                    ? "Printer brand, model, or question"
                    : step === "name"
                      ? "Your name or question"
                      : step === "phone"
                        ? "Phone number or question"
                        : "Ask a printer question"}
                </label>
                <input
                  id="own-chat-answer"
                  value={input}
                  onChange={(event) => {
                    setInput(event.target.value);
                    setError("");
                  }}
                  type="text"
                  inputMode="text"
                  autoComplete={step === "name" ? "name" : step === "phone" ? "tel" : "off"}
                  maxLength={280}
                  placeholder={
                    step === "printer"
                      ? "Brand, model, or question"
                      : step === "name"
                        ? "Your name or question"
                        : step === "phone"
                          ? "Phone number or question"
                          : "Ask a printer question"
                  }
                  className="min-w-0 flex-1 rounded-lg border border-input px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-3 text-primary-foreground"
                  aria-label="Send answer"
                >
                  <Send className="h-5 w-5" />
                </button>
              </form>
            )}
            {!typing && (
              <p className="text-xs text-muted-foreground">
                You can ask a printer question anytime.
              </p>
            )}
            {step === "review" && !typing && (
              <div className="space-y-2 text-sm">
                <p className="text-muted-foreground">
                  Name: <strong className="text-foreground">{name}</strong>
                  <br />
                  Printer: <strong className="text-foreground">{printerDetails}</strong>
                  <br />
                  Phone: <strong className="text-foreground">{phone}</strong>
                </p>
                <p className="text-xs text-muted-foreground">
                  By sending, you ask our printer support team to contact you about this request.
                </p>
                <button
                  type="button"
                  disabled={sending}
                  onClick={sendRequest}
                  className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {sending ? "Sending…" : "Send my details"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    remindedFor.current = null;
                    setStep("name");
                    setInput(name);
                    setError("");
                  }}
                  className="text-primary underline"
                >
                  Edit details
                </button>
              </div>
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
            aria-label={
              unreadReminder ? "Open printer help chat, new message" : "Open printer help chat"
            }
          >
            <MessageCircle className="h-5 w-5" /> Chat with Hazel
            {unreadReminder && (
              <span className="rounded-full bg-background px-2 py-1 text-xs font-bold text-primary">
                New message
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
