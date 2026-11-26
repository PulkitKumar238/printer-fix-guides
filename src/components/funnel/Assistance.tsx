import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Phone, CheckCircle2, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BigButton } from "./Shell";
import { openTawkChat } from "@/lib/tawk-chat";
import {
  CALLBACK_RECIPIENT_EMAIL, brandName, issueLabel,
  isValidPhone, sessionSummary, type FunnelSession,
} from "@/lib/funnel";

const PHONE_COUNTRIES = [
  { value: "nz", name: "New Zealand", code: "+64" },
  { value: "us", name: "United States", code: "+1" },
  { value: "uk", name: "United Kingdom", code: "+44" },
  { value: "ca", name: "Canada", code: "+1" },
  { value: "au", name: "Australia", code: "+61" },
] as const;

export const AUTO_CHAT_SECONDS = 5;

export function Assistance({ prominent = true, session, autoChat = false }: {
  prominent?: boolean;
  /** Selected printer details, shared with the agent when chat opens. */
  session?: FunnelSession;
  /** Count down and open live chat automatically. */
  autoChat?: boolean;
}) {
  const navigate = useNavigate();
  const [chatStatus, setChatStatus] = useState<"idle" | "loading" | "error">("idle");
  const [countdown, setCountdown] = useState<number | null>(autoChat ? AUTO_CHAT_SECONDS : null);
  const [timerFinished, setTimerFinished] = useState(false);
  const [barFull, setBarFull] = useState(false);
  const loading = useRef(false);

  // Start the progress bar on the next frame so its width animates over the full countdown.
  useEffect(() => {
    if (!autoChat) return;
    const frame = window.requestAnimationFrame(() => setBarFull(true));
    return () => window.cancelAnimationFrame(frame);
  }, [autoChat]);

  const startChat = async () => {
    setCountdown(null);
    if (loading.current) return;
    loading.current = true;
    setChatStatus("loading");
    const opened = await openTawkChat(session ? Object.fromEntries(sessionSummary(session)) : undefined);
    loading.current = false;
    setChatStatus(opened ? "idle" : "error");
  };

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { setTimerFinished(true); void startChat(); return; }
    const timer = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  return (
    <section className={`mt-8 ${prominent ? "" : "border-t border-border pt-6"}`}>
      {(countdown !== null || timerFinished) && (
        <div className="mb-10 rounded-xl bg-accent p-6 sm:p-8" role="status" aria-live="polite">
          <p className="flex items-center gap-3 text-xl font-bold text-foreground sm:text-2xl">
            <Headphones className="h-7 w-7 text-primary" aria-hidden />
            Connecting you to a live support agent...
          </p>
          <p className="mt-4 text-center text-6xl font-bold tabular-nums text-primary sm:text-7xl">
            00:{String(countdown ?? 0).padStart(2, "0")}
          </p>
          <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-primary/20">
            <div
              className="h-full rounded-full bg-primary ease-linear"
              style={{ width: barFull ? "100%" : "0%", transition: `width ${AUTO_CHAT_SECONDS}s linear` }}
            />
          </div>
          <p className="mt-4 text-center text-lg text-foreground">
            {countdown
              ? `Your live support session will begin automatically in ${countdown} second${countdown === 1 ? "" : "s"}.`
              : "Your live support session is starting…"}
          </p>
        </div>
      )}
      <h2 className="text-3xl font-bold text-foreground">Need a Hand?</h2>
      <p className="mt-2 text-xl text-muted-foreground">Prefer a phone call? We'll call you with your printer details ready.</p>
      <div className="mt-6">
        <OptionCard Icon={Phone} title="Request Call Back" desc="We'll call you with your details ready." onClick={() => navigate({ to: "/guide/callback" })} />
      </div>
      {chatStatus === "loading" && !timerFinished && <p className="mt-4 text-lg text-muted-foreground" role="status">Connecting to live chat…</p>}
      {chatStatus === "error" && <p className="mt-4 text-lg text-destructive" role="alert">Live chat couldn’t load. Please try again or check your connection.</p>}
    </section>
  );
}

function OptionCard({ Icon, title, desc, onClick }: { Icon: typeof Phone; title: string; desc: string; onClick: () => void }) {
  return (
    <Button variant="outline" type="button" onClick={onClick} className="flex h-full min-h-56 w-full flex-col items-center justify-center whitespace-normal rounded-xl border-2 border-border bg-card p-8 text-center transition-colors hover:border-primary [&_svg]:size-9">
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary text-primary-foreground"><Icon className="h-9 w-9" aria-hidden /></span>
      <span className="mt-4 text-2xl font-bold text-foreground sm:text-3xl">{title}</span>
      <span className="mt-2 text-lg text-muted-foreground sm:text-xl">{desc}</span>
    </Button>
  );
}

export function CallbackForm({ session, update }: { session: FunnelSession; update: (p: Partial<FunnelSession>) => void }) {
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState<(typeof PHONE_COUNTRIES)[number]["value"]>("nz");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">(session.callbackSent ? "done" : "idle");
  const [err, setErr] = useState("");
  const honey = useRef<HTMLInputElement>(null);
  const started = useRef(Date.now());

  if (status === "done")
    return (
      <div className="mt-6 flex items-start gap-3 rounded-2xl bg-background p-5">
        <CheckCircle2 className="mt-1 h-7 w-7 shrink-0 text-success" />
        <div>
          <p className="text-xl font-bold text-foreground">Callback requested</p>
          <p className="text-lg text-muted-foreground">Thank you. A specialist will call you. Your reference: <strong>{session.sessionId}</strong></p>
        </div>
      </div>
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (status === "sending") return;
    if (honey.current?.value || Date.now() - started.current < 2000) return; // basic spam guard
    if (!isValidPhone(phone)) return setErr("Please enter a valid phone number.");
    if (!CALLBACK_RECIPIENT_EMAIL) return setErr("Callback requests are not set up yet. Please use live chat or try again later.");

    setStatus("sending");
    const selectedCountry = PHONE_COUNTRIES.find((option) => option.value === country) ?? PHONE_COUNTRIES[0];
    const payload: Record<string, string> = {
      _subject: `New NextGuide Callback Request — ${brandName(session.brand)} ${session.model ?? ""}`.trim(),
      _template: "table",
      "Phone number": `${selectedCountry.code} ${phone.trim()}`,
      "Selected country": selectedCountry.name,
      "Original issue": issueLabel(session.issue),
      "Printer brand": brandName(session.brand),
      "Printer model": session.model ?? "-",
      "Device type": session.device ?? "-",
      "Connection type": session.connection ?? "-",
      Result: session.result ?? "Not answered",
      "Date and time": new Date().toLocaleString(),
      "Session ID": session.sessionId,
    };
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(CALLBACK_RECIPIENT_EMAIL)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || (data.success !== true && data.success !== "true")) throw new Error();
      update({ callbackSent: true });
      setStatus("done");
    } catch {
      setStatus("error");
      setErr("We couldn't send your request. Please try again.");
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl bg-background p-5" noValidate>
      <input ref={honey} name="_honey" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="block">
        <span className="text-lg font-semibold text-foreground">Choose Country</span>
        <select value={country} onChange={(event) => setCountry(event.target.value as (typeof PHONE_COUNTRIES)[number]["value"])} className="mt-2 h-16 w-full rounded-xl border-2 border-input bg-background px-4 text-xl text-foreground focus:border-primary focus:outline-none">
          {PHONE_COUNTRIES.map((option) => <option key={option.value} value={option.value}>{option.name} {option.code}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="text-lg font-semibold text-foreground">Phone Number <span className="text-destructive">*</span></span>
        <input type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-2 h-16 w-full rounded-xl border-2 border-input bg-background px-4 text-xl focus:border-primary focus:outline-none" />
      </label>
      {err && <p className="text-lg text-destructive" role="alert">{err}</p>}
      <BigButton type="submit" disabled={status === "sending"}>{status === "sending" ? "Sending…" : status === "error" ? "Try Again" : "Request My Callback"}</BigButton>
    </form>
  );
}
