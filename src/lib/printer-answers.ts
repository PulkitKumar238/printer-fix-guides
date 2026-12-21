/** Small, local answer set for common printer questions. It does not diagnose a device. */

const QUESTION_WORDS = new Set([
  "how",
  "why",
  "what",
  "where",
  "when",
  "can",
  "could",
  "help",
  "please",
  "do",
  "does",
  "issue",
  "problem",
  "fix",
  "unable",
  "failed",
  "failure",
  "trouble",
]);

function wordsIn(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function editDistance(left: string, right: string): number {
  let previousPrevious: number[] = [];
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      let distance = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1])
        distance = Math.min(distance, previousPrevious[j - 2]! + 1);
      current[j] = distance;
    }
    previousPrevious = previous;
    previous = current;
  }
  return previous[right.length]!;
}

function has(words: string[], ...terms: string[]): boolean {
  return words.some((word) =>
    terms.some((term) => {
      if (word === term) return true;
      if (
        term.length < 3 ||
        word.length < 3 ||
        word[0] !== term[0] ||
        Math.abs(word.length - term.length) > 1
      )
        return false;
      return editDistance(word, term) <= (term.length >= 5 ? 2 : 1);
    }),
  );
}

export const GENERIC_PRINTER_REPLY =
  "I can help with that. What is the printer doing, and do you see an error message? Your brand and model will help me suggest a useful next step.";

export function withQuickCallbackOffer(answer: string, hasName: boolean): string {
  const followUp = hasName
    ? "If you'd like a support agent to help quickly, what phone number can they call you on?"
    : "If you'd like a support agent to help quickly, may I have your name? I'll ask for your phone number next.";
  return `${answer}\n\n${followUp}`;
}

export function printerQuestionReply(message: string): string | null {
  const words = wordsIn(message);
  if (!words.length) return null;

  const driver = has(words, "driver", "drivers", "drive", "software");
  const offline = has(words, "offline");
  const wifi = has(words, "wifi", "wireless", "network", "router");
  const jam = has(words, "jam", "jammed") || (has(words, "paper") && has(words, "stuck"));
  const scan = has(words, "scan", "scanner", "scanning");
  const ink = has(words, "ink", "toner", "cartridge");
  const connection = has(words, "connect", "connecting", "connection", "usb");
  const printing = has(words, "print", "printing", "prints", "working");
  const setup = has(words, "setup", "install", "installation", "unbox");
  const error = has(words, "error", "code");
  const symptom =
    offline ||
    jam ||
    error ||
    (has(words, "not", "no", "cant", "cannot") && (printing || connection || scan));
  const question = message.includes("?") || words.some((word) => QUESTION_WORDS.has(word));
  if (
    !question &&
    !symptom &&
    !(words.length >= 4 && (driver || wifi || scan || ink || connection || setup))
  )
    return null;

  if (driver)
    return "I can help with driver installation. Download the driver for your exact printer model and operating system from the manufacturer's official support site. Run the installer, then reconnect the printer. If it fails, tell me the error message and whether you use Windows or Mac.";
  if (offline)
    return "I understand the printer shows as offline. Check that it is powered on and connected to the same Wi-Fi network as your device. Restart the printer, clear any paused print queue, and try again. Is it connected by Wi-Fi or USB?";
  if (jam)
    return "I can help with a paper jam. Turn the printer off, gently remove any visible paper in the direction it normally feeds, and check for small torn pieces. Do not force the rollers. Where is the paper stuck?";
  if (wifi)
    return "I can help with the Wi-Fi connection. Restart the printer and router, then reconnect the printer to the correct network. Keep it near the router during setup. Does the printer show a connection error?";
  if (scan)
    return "I can help with scanning. Check that the printer is connected, restart the printer and computer, then try the scan from your printer's software. If printing works but scanning does not, tell me your model and operating system.";
  if (ink)
    return "I can help with ink or toner. Check the cartridge is seated correctly and any protective tape has been removed. Look for a low-ink or cartridge warning on the printer. What message do you see?";
  if (error)
    return "I can help you understand the error. Please share the exact code or message shown on the printer or computer, along with the printer model. I do not want to guess what it means.";
  if (connection)
    return "I can help with the connection. Check the printer is on, then reconnect its Wi-Fi or USB cable and restart both devices. What happens when you try to add the printer?";
  if (setup)
    return "I can help with setup. Turn on the printer, connect it to Wi-Fi or USB, and install the software for your exact model from the manufacturer's official support site. Which step is giving you trouble?";
  if (printing)
    return "I understand it is not printing as expected. Check for paper or ink warnings, clear any stuck jobs from the print queue, and try a test page. Do you see an error, or does the job stay in the queue?";
  return GENERIC_PRINTER_REPLY;
}
