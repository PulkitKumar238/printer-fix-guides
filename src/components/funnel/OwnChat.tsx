import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import { MessageCircle, Send, X } from "lucide-react";
import { newIntake, intakeTurn, confirmation, welcome } from "@/lib/hazel-intake";
import { useFunnel } from "@/lib/funnel";

import {
  callbackFailureMessage,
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
  const [intake, setIntake] = useState(newIntake);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [retryContact, setRetryContact] = useState(false);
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

  const begin = () => {
    conversationVersion.current += 1;
    setRetryContact(false);
    startedRef.current = true;
    setIntake(newIntake());
    minimized.current = false;
    reopened.current = false;

    remindedFor.current = null;
    setStep(session?.callbackSent ? "sent" : "issue");
    const greeting = session?.callbackSent ? "Your callback request was sent." : welcome;
    setMessages([{ role: "assistant", text: greeting }]);
    setInput("");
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
      setRetryContact(false);
      setIntake(newIntake());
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
      setIntake(newIntake());
      setInput("");
      conversationVersion.current += 1;
      sendingRef.current = false;
      setSending(false);
      setRetryContact(false);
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
        (openedOnSteps.current ||
          intake.declined ||
          intake.paused ||
          step === "sent" ||
          session?.callbackSent)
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
  }, [session, started, step, intake]);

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
    if (
      !allowed ||
      !started ||
      step === "sent" ||
      typing ||
      sending ||
      error ||
      intake.declined ||
      intake.paused ||
      retryContact
    )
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
  }, [allowed, started, step, open, input, typing, sending, error, intake, retryContact]);

  if (!allowed || (!launcherVisible && !open)) return null;

  const value = input.trim();
  const turn = intakeTurn(intake, session?.callbackSent ? "sent" : step, value);
  const requestingCall = turn.send;
  const submitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (!value || typingRef.current || sendingRef.current || honeypot.current?.value) return;
    if (requestingCall && !session) {
      setError("Please reload the page to start a support request.");
      return;
    }
    remindedFor.current = null;
    setMessages((previous) => [...previous, { role: "visitor", text: value }]);
    setInput("");
    setError("");
    setRetryContact(false);
    setIntake(turn.state);
    if (requestingCall) return void sendRequest(turn.state, turn.text);
    if (turn.text) scheduleAssistant(turn.text, turn.next);
    else setStep(turn.next);
  };

  const sendRequest = async (details: typeof intake, answer = "") => {
    if (sendingRef.current || typingRef.current || !session || session.callbackSent) return;
    const version = conversationVersion.current;
    sendingRef.current = true;
    setSending(true);
    setRetryContact(false);
    setStep("phone");
    const respond = (message: string) => {
      const text = [answer, message].filter(Boolean).join("\n\n");
      setMessages((previous) => [...previous, { role: "assistant", text }]);
    };
    try {
      await submitChatRequest(session, details.name, details.phone, details.model, details);
      if (conversationVersion.current !== version) return;
      respond(confirmation(details));
      update({ callbackSent: true });
      setStep("sent");
      setIntake(newIntake());
    } catch (error) {
      if (conversationVersion.current !== version) return;
      setRetryContact(true);
      respond(callbackFailureMessage(error));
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
                {requestingCall && !sending && (
                  <p className="text-xs text-muted-foreground" id="callback-notice">
                    Request a call from PrinterFix. We’ll email your number and printer details to
                    our team through a third-party service.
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
                    aria-describedby={requestingCall ? "callback-notice" : undefined}
                    aria-label={requestingCall ? "Send callback request" : "Send answer"}
                    className="rounded-lg bg-primary px-3 text-primary-foreground"
                  >
                    {requestingCall ? "Request call" : <Send className="h-5 w-5" />}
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
                    onClick={() => void sendRequest(intake)}
                  >
                    Retry callback request
                  </button>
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
