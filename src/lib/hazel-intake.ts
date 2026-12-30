import { isValidPhone } from "./funnel";
import { callbackDetails, chatName, printerIdentity, type ChatStep } from "./own-chat";

export function newIntake() {
  return {
    name: "",
    model: "",
    problem: "",
    additional: "",
    brand: "",
    phone: "",
    detailsAsked: false,
    declined: false,
    invited: false,
    awaitingConsent: false,
    followUp: false,
    paused: false,
  };
}

export type Intake = ReturnType<typeof newIntake>;
export const welcome = "👋 Hi! I'm Hazel. How can I help you today?";
const closed = "That's absolutely fine! 😊 We're here whenever you need assistance.";
const pricing =
  "The technician callback and step-by-step guidance are free. Any paid service requires your agreement first.";
const identity =
  "I'm Hazel, PrinterFix’s scripted printer support assistant. PrinterFix is independent of printer manufacturers.";
const callbackWindow = "2 to 5 minutes";
const time = "The estimated callback time is " + callbackWindow + ".";
const unsure = /^(?:i )?(?:don['’]?t know|not sure|no idea|skip|unknown|no model|neither)[!.]?$/i;
const brandPattern = /\b(HP|Canon|Epson|Brother|Samsung|Lexmark|Xerox|Ricoh|Kyocera|Pantum)\b/i;
const topics: [RegExp, string][] = [
  [/offl[iy]?ne/i, "getting your printer back online"],
  [/paper jam|paper stuck|jammed/i, "the paper jam"],
  [/wi[- ]?fi|wpa|wep|wps|wireless|router|network/i, "your printer’s Wi-Fi connection"],
  [/driver|software|drivr|drvier|drver/i, "your printer software"],
  [/scan/i, "the scanning issue"],
  [/ink|cartridge|toner/i, "your ink or toner issue"],
  [/connect|usb|cable/i, "connecting your printer"],
  [/setup|install|set up|airprint|compatible|macbook|mac os/i, "setting up your printer"],
  [/error|code|0x[0-9a-f]+/i, "the printer error"],
  [/print|working|stopped/i, "your printing issue"],
];

function answerConcern(value: string, sent: boolean) {
  if (
    /\b(?:are you (?:a )?(?:bot|human|real person|robot|ai|chatbot|person)|who are you|your company|official|affiliated|authorized|are you (?:from )?(?:hp|epson|canon|brother))\b/i.test(
      value,
    )
  )
    return identity;
  if (/credit card|payment details/i.test(value))
    return "You don’t need payment details to request a free callback.";
  if (
    /\b(?:charges?|costs?|price|pricing|fees?|free|paid|pay|how much|catch|scam|purchase|paying|afford|sell me|credit card)\b/i.test(
      value,
    )
  )
    return pricing;
  if (/access (?:my|the) computer|remote access/i.test(value))
    return "A callback gives no permission to access your computer. Any access requires separate agreement.";
  if (/why.*(?:phone|number)|marketing|privacy|share my number online|why.*call/i.test(value))
    return "The number is for a call about your printer. Sharing it is optional.";
  if (/urgent|asap|right away/i.test(value)) return "I understand the urgency. " + time;
  if (
    /hav(en’t|en't|e not) received|no one called|still waiting|missed (?:my |the )?call/i.test(
      value,
    )
  )
    return "I’m sorry you’ve been waiting. I can’t check the call queue here.";
  if (/when.*call|how long|can['’]?t wait/i.test(value)) return time;
  if (/call you|your (?:phone )?number/i.test(value))
    return "PrinterFix handles support by callback. I don’t have an inbound number to share.";
  if (/real person|human|real agent/i.test(value)) return "A technician can help you by phone.";
  if (/guarantee|definitely fix/i.test(value))
    return "A technician can guide you through the issue, but a repair isn’t guaranteed.";
  if (/hard of hearing|deaf|hearing (?:loss|problem)/i.test(value))
    return "Thanks for letting me know. A call is optional. You can ask the technician to speak slowly if that helps.";
  if (/too old|tech.savvy|first language|usually handles|usually takes care/i.test(value))
    return "You can ask the technician to explain each step at your pace.";
  if (
    /already (?:tried|contacted)|tried everything|wasted.*time|already.*couldn.t fix/i.test(value)
  )
    return "I’m sorry it’s still unresolved. A technician can review what you’ve already tried.";
  if (/busy|can.t talk (?:now|right now)|have to go|call (?:me )?(?:tomorrow|later)/i.test(value))
    return "Of course. You can come back whenever you’re ready. This chat can’t schedule a specific time.";
  if (
    /prefer chat|prefer live chat|live chat|just (?:tell|answer)|email me|send me|simple question|why can.t you/i.test(
      value,
    )
  )
    return "I understand. This chat takes support requests. A technician can stay on the phone with you throughout the process.";
  if (/fix it myself|ask my family|buy a new|try tomorrow/i.test(value))
    return "That’s fine. A technician can also help you review your options.";
  if (/already (?:gave|provided|sent|shared)/i.test(value))
    return sent ? "The team has your callback request." : "I don’t see a confirmed request here.";
  return "";
}

const refused =
  /\b(?:no (?:more )?(?:calls?|callback|thanks|thank you)|stop calling|leave me alone|(?:text|chat|email) only|(?:do not|don['’]?t|never|cannot|can['’]?t|won['’]?t|rather not|not going to)\s+(?:want (?:a |to )?|please )?(?:calls?|callback|phone|share|provide|give|receive|talk|be called|speak))\b/i;
const conditional =
  /\b(?:unless|later|tomorrow|busy|hesitant|maybe|instead|not now|not comfortable|evening|cannot talk|can['’]?t talk|hard of hearing|deaf|no marketing|not ready|think about|have to go|not sure|hold on|wait until|not yet|don['’]?t want marketing|do not want marketing)\b/i;
const acceptance =
  /^(?:yes(?: please)?|sure|ok(?:ay)?|go ahead|please do|i agree|you can call me|👍)$/i;
const brandQuestion =
  /^(?:are you|is this|can you (?:help|support)|do you (?:help with|support)|do you work with)\b/i;
const greeting =
  /^(?:hi+|hey+|hello+|hiya|good (?:morning|afternoon|evening))(?:\s+(?:there|hazel))?[!.,?\s👋]*$/iu;
const decline =
  /^(?:no|nope|cancel|stop|pass|no thank(?:s| you)|no callback|no call|not interested|skip)$/i;
const consent =
  "May our team call the number you shared about your printer? Please reply yes or no.";
const completeNumber =
  "Could you please confirm your complete phone number so our technician can reach you?";
const brandAnswer = (brand: string) => "We provide support for " + brand + " printers. 😊";

function readPhone(value: string) {
  // Ignore printer identifiers and use the original formatting supplied by the visitor.
  const matches = value.matchAll(/(?:^|[\s,:;])(\+?[\d(][\d(). -]*\d)(?=$|[\s,;?!.])/gu);
  for (const match of matches) {
    const number = match[1]!.trim();
    const before = value.slice(0, match.index).trim();
    if (
      /\b(?:code|serial|error|model|order|ticket|pin|id|hp|canon|epson|brother)(?: number)?(?: is)?\s*[:#]?\s*$/i.test(
        before,
      )
    )
      continue;
    if (isValidPhone(number)) return number;
  }
  return "";
}

function captureDetails(state: Intake, step: ChatStep, value: string, problem: boolean) {
  const brand = value.match(brandPattern)?.[1];
  if (brand)
    state.brand =
      brand.toUpperCase() === "HP"
        ? "HP"
        : brand.charAt(0).toUpperCase() + brand.slice(1).toLowerCase();
  const model = value.match(
    /\b(?:(?:hp|canon|epson|brother|samsung|lexmark|xerox|ricoh|pantum|kyocera)\s+)?(?:(?:deskjet|officejet|laserjet|pixma|ecotank|envy|workforce|smart tank)\s*)?(?:[a-z]{1,4}[- ]?)?\d{2,6}[a-z\d-]*\b/i,
  )?.[0];
  const explicit = value.match(
    /\b(?:my name is|i am|i['’]m|this is)\s+[\p{L}’'.-]+(?: [\p{L}’'.-]+){0,2}(?=[,;.!?]| and |$)/iu,
  )?.[0];
  const isDeviceDetail =
    /\b(?:windows|mac os|macos|android|linux|macbook|ethernet|airprint|bluetooth|usb|laptop|computer|ipad|iphone)\b/i.test(
      value,
    );
  const details =
    !problem &&
    !isDeviceDetail &&
    !value.includes("?") &&
    !/^(?:my (?:phone|number)|call me|phone|number|reach me|i have no|i use|i.m using|i.m on|i have a )/i.test(
      value,
    )
      ? printerIdentity(value)
      : null;
  const name =
    details?.name ??
    chatName(explicit ?? value, false) ??
    (step === "details" &&
    !problem &&
    !details &&
    !value.includes("?") &&
    !state.name &&
    !isDeviceDetail &&
    !brand &&
    !/\b(?:have|clue|idea|think|know|remember|find|there|that|again|same|someone|none|else|rather|refuse|just|more|unknown|prefer|forgot|neither|decline|sure)\b/i.test(
      value,
    )
      ? chatName(value, true)
      : null);
  if (
    name &&
    !/^(?:skip|nothing|maybe|idk|no idea|unsure|none|unknown|sorry|busy|lost|confused|frustrated|upset|calling|looking|struggling|trouble|interested|available|how|what|why|who|where|can|could|do|would|will|number|phone|model|broken|problem|failed|unable|using|wireless|scanner|setup|from|fine)\b/i.test(
      name,
    )
  )
    state.name = name;
  if (
    details &&
    details.model.toLowerCase() !== brand?.toLowerCase() &&
    !/^(?:model|error|code|serial|order|ticket)\b/i.test(details.model)
  )
    state.model = details.model;
  else if (
    model &&
    !/\b(?:error|code|serial|order|ticket|0x)\b/i.test(value) &&
    /[a-z]/i.test(model) &&
    !/^(?:win|mac|usb|os|on|is|at|for|in|my)\s*\d/i.test(model)
  )
    state.model = model;
  if (
    problem ||
    (!state.additional &&
      /(?:windows|macos|macbook|usb|wi-fi|wifi|wireless|airprint|ethernet)/i.test(value) &&
      state.problem)
  ) {
    if (!state.problem) state.problem = value;
    else if (!state.additional && value !== state.problem) state.additional = value;
  }
  return !!(name || details || model);
}

export function intakeTurn(previous: Intake, step: ChatStep, value: string) {
  const state = { ...previous };
  const result = (next: ChatStep, text: string, send = false) => ({ state, next, text, send });
  const lines = (...items: string[]) => items.filter(Boolean).join("\n\n");
  const normalized = value.replace(/[.!?]+$/, "").trim();
  const yes = acceptance.test(normalized);
  const topic = topics.find(([pattern]) => pattern.test(value))?.[1];
  const concern = answerConcern(value, step === "sent");
  const brand = value.match(brandPattern)?.[1];
  const askingBrand =
    !!brand &&
    brandQuestion.test(value) &&
    !/offline|jam|not printing|connect|setup|install/i.test(value);
  const technical =
    topic || value.includes("?") ? "A technician can help with that during the call. 😊" : "";

  if (step === "sent") {
    if (/^(?:thanks|thank you|thx)(?: very much| so much| hazel)?$/i.test(normalized))
      return result("sent", "You're welcome! 😊");
    if (/cancel|change (?:my|the) number|don['’]?t call|do not call/i.test(value))
      return result(
        "sent",
        "I can’t change a submitted request here. Please use the site’s contact option to reach the support team.",
      );
    if (
      yes ||
      decline.test(normalized) ||
      /^(?:k|alright|sounds good|got it|great|cool|fine|perfect|ok thanks|thanks again)$/i.test(
        normalized,
      )
    )
      return result("sent", "");
    if (/^(?:hello|hi|hey|thank you again|great thanks|okay thanks|👍🏻|😊)$/iu.test(normalized))
      return result("sent", "");
    if (
      /\b(?:need help|new issue|not working|can.t|another problem|call again|change (?:my|the) request)\b/i.test(
        value,
      )
    )
      return result(
        "sent",
        concern || "Please let the technician know about that during your call.",
      );
    return result("sent", concern || (askingBrand ? brandAnswer(brand!) : technical));
  }

  const unknown =
    unsure.test(value) ||
    (step === "details" &&
      /^(?:no|pass|i have no idea|no clue|i forgot|no name|no model number|i can.t find it|no idea sorry)$/i.test(
        normalized,
      )) ||
    /(?:no idea|don['’]?t know|not sure|can.t find|cannot find|forgot|don.t have).*(?:printer )?model/i.test(
      value,
    );
  const direct =
    /^(?:please )?(?:call me|request a callback|callback|can you call me|i want a callback|i changed my mind[,]? call me)$/i.test(
      normalized,
    );
  if (
    refused.test(value) ||
    (step === "phone" &&
      /^(?:no|never|dont|stop|decline|please do not|do not)\b/i.test(normalized) &&
      !/no (?:idea|model|problem|marketing)/i.test(value)) ||
    /\b(?:don['’]?t|do not|won['’]?t|never|no)\b.*\b(?:marketing|promotional|sales|spam)\b/i.test(
      value,
    ) ||
    (decline.test(normalized) && !(step === "details" && /^(?:skip|no|pass)$/i.test(normalized))) ||
    /(?:decline|refuse|no[,]? please|don.t wish|not interested in|would rather not|stop asking|not sharing|don.t want (?:any |a )?(?:phone|to be|someone|you to|anyone|to get)|don.t feel comfortable|don.t need (?:a )?call)/i.test(
      value,
    )
  ) {
    return { ...result("help", concern || closed), state: { ...newIntake(), declined: true } };
  }
  if (state.declined && !direct)
    return result(
      "help",
      concern ||
        (askingBrand
          ? brandAnswer(brand!)
          : "I’m here if you need help with a printer support request."),
    );
  if (
    /\b(?:password is|my password|my pin|otp|verification code|cvv|card number)\b/i.test(value) ||
    /(?:\d[ -]?){16,}/.test(value)
  )
    return result(step, "Please keep passwords, verification codes and payment details private.");
  if (
    /^(?:i (?:already )?(?:gave|shared|provided|sent|entered) (?:it|my (?:number|phone|phone number)))\b/i.test(
      value,
    ) &&
    state.phone
  )
    return result(step, "Thank you! I have the number you shared. 😊");

  if (greeting.test(value)) {
    if (step === "issue" && !state.problem)
      return result(
        step,
        "What’s going wrong with your printer? If you see an error message, you can type it here.",
      );
    return result(step, "Hi! 👋 I’m here.");
  }

  const invite = (prefix = "") => {
    state.invited = true;
    state.paused = false;
    state.awaitingConsent = !!state.phone;
    const prompt =
      "Thanks" +
      (state.name ? ", " + state.name : "") +
      "! 😊 Our technicians offer free step-by-step guidance to help resolve your printer issue. What's the best number for a quick call?";
    return result("phone", lines(prefix, state.phone ? consent : prompt));
  };
  if (direct) {
    state.declined = false;
    if (state.phone) return result("sent", "", true);
    return invite();
  }

  const number = readPhone(value);
  if (
    !number &&
    state.phone &&
    /\b(?:wrong number|incorrect number|change (?:my|the) number|made a mistake|typo|different number)\b/i.test(
      value,
    )
  ) {
    state.phone = "";
    state.awaitingConsent = false;
    state.paused = true;
    return result(
      "help",
      "I’ve cleared that number. If you’d like to continue, you can share a corrected number.",
    );
  }
  const withoutPhone = number
    ? value
        .replace(number, "")
        .trim()
        .replace(/[,;.!?]+$/, "")
    : value;
  if (number) state.phone = number;
  const answer =
    concern || (askingBrand ? brandAnswer(brand!.toLowerCase() === "hp" ? "HP" : brand!) : "");
  const acknowledge = topic ? "I can help with " + topic + ". 😊" : "Yes, I can help with that. 😊";
  const scheduled =
    /\b(?:after|before|at \d|only|schedule|later|tomorrow|morning|afternoon|evening|next week|tonight|tonite|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(
      withoutPhone,
    );
  const uncertain =
    (conditional.test(value) && !unknown) ||
    (!!(number || state.phone) &&
      /\b(?:only|if|after|before|morning|but|except|at \d|no|not|hold|wait|schedule|don['’]?t|do not|possibly|unsure|perhaps|might|rather|consider)\b/i.test(
        withoutPhone,
      ));
  const objection =
    /prefer (?:live )?chat|just tell|simple question|fix it myself|guide me|email me|send me|too old|buy a new|contacted|tried everything|not paying|can.t afford|tech.savvy|already tried|ask my family|try tomorrow|hard of hearing|why can.t you|wasted.*time/i.test(
      value,
    );
  if (
    uncertain ||
    (scheduled && !!state.phone) ||
    objection ||
    /(?:i'll get back|i’ll get back|prefer|rather|hesitat|uncomfortable|not sure about|not interested)/i.test(
      value,
    )
  ) {
    state.paused = true;
    state.awaitingConsent = false;
    // A restricted number needs fresh consent even if another offer was made earlier.
    if (state.phone)
      return result(
        "help",
        scheduled
          ? "I can’t schedule a specific time. I haven’t sent a request. Say ‘call me’ when you’re ready for a call."
          : answer ||
              "I haven’t requested a call. I can only request a call now. Please say ‘call me’ if that works for you.",
      );
    const reply = answer || "Take your time. You can request a call whenever you’re ready.";
    if (
      objection &&
      !state.followUp &&
      !/deaf|later|tomorrow|busy|not now|not comfortable|have to go/i.test(value)
    ) {
      state.followUp = true;
      return result("help", lines(reply, "Would you be comfortable with a quick call?"));
    }
    return result("help", reply);
  }

  // A number is actionable only in a direct response to an invitation, or after explicit consent.
  const symptom =
    /\b(?:error|code|offline|jam|cannot|help|issue|failed|not|stuck|won't|doesn’t|doesn't|problem|working|printing|wifi|paper|won’t|broken)\b/i.test(
      withoutPhone,
    );
  const problem =
    !unknown &&
    !yes &&
    !answer &&
    (!number || !!topic) &&
    !/^(?:help|can you help me|please help|ok|thanks?)$/i.test(normalized) &&
    !!(
      topic ||
      symptom ||
      value.includes("?") ||
      /^(?:what|how|why|where|can|does|will)\b/i.test(value)
    );
  const details =
    !yes &&
    !answer &&
    (!unknown || /my name is|i am |i.m /i.test(value)) &&
    !/^[+\d(). -]+$/.test(value) &&
    captureDetails(state, step, withoutPhone, problem);
  if (step === "details" && /^\d{2,6}$/.test(value)) state.model = value;
  if (
    (state.invited || state.awaitingConsent) &&
    !number &&
    (/^[+\d(). -]+$/.test(value) || /(?:phone|number).*\d/i.test(value))
  ) {
    state.phone = "";
    state.awaitingConsent = false;
    return result("phone", completeNumber);
  }
  if (askingBrand && !state.brand) state.brand = brand!.toUpperCase() === "HP" ? "HP" : brand!;
  // Only use a clearly identified name in a combined name and number response.
  const contact = number && !concern && !topic ? callbackDetails(value) : null;
  const providedName =
    contact &&
    !/\b(?:yes|sure|okay|ok|phone|number|here|please|now|my|send|text|contact|this|that|hello|use|no|first|thank|thanks|old|agreed|but|only|can|do|you|his|her|their)\b/i.test(
      contact.name,
    );
  if (providedName) state.name = contact.name;
  if (state.paused && !number) {
    if (yes && state.followUp && !state.phone) {
      state.invited = true;
      state.paused = false;
      return result("phone", "What number should the technician call you on?");
    }
    return result("help", answer || "Of course. Take your time. 😊");
  }
  if (state.phone) {
    const responseToOffer = step === "phone" && previous.invited && !previous.paused;
    const questionAnswered = !value.includes("?") || !!answer || !!topic;
    const contactOnly =
      !withoutPhone ||
      providedName ||
      /^(?:(?:yes|sure|ok|please)[, ]*)?(?:(?:my )?(?:phone|number|phone number|cell|mobile|contact number)(?: is)?|(?:call|reach) me(?: (?:at|on))?|you can call me(?: (?:at|on))?|here it is|thanks|thank you|please|yes|ok|sure)[: ,.!]*$/i.test(
        withoutPhone,
      );
    const clearAnswer = value.includes("?") && (answer || topic);
    // Do not interpret an objection or another person's number as a direct request.
    const ambiguous =
      /\b(?:wrong|bad|fake|example|invalid|test|someone else|don.t|dont|refuse|avoid|cancel|stop|ignore|not mine|someone.s|friend.s|brother.s|wife.s|husband.s|son.s|daughter.s|their|another|other number|or|declin\w*|text me|wait|except|hold off|can.t|cannot|unsure)\b/i.test(
        value,
      );
    const accepted = yes && previous.awaitingConsent;
    const clear =
      accepted ||
      (number && !ambiguous && responseToOffer && questionAnswered && (contactOnly || clearAnswer));
    state.awaitingConsent = !clear;
    state.paused = false;
    if (clear) return result("sent", answer || (value.includes("?") ? technical : ""), true);
    if (ambiguous && number) {
      state.phone = "";
      state.awaitingConsent = false;
      state.paused = true;
      return result(
        "help",
        "I haven’t sent a request. Please share only your own number if you want a callback.",
      );
    }
    return result("phone", lines(answer || (topic ? acknowledge : ""), consent));
  }
  if (step === "details" && !answer) {
    return invite(problem && value.includes("?") ? technical : "");
  }
  if (state.invited) {
    if (answer) return result("phone", answer);
    if (details && !problem)
      return result(
        "phone",
        state.name ? "Thanks, " + state.name + "! 😊" : "Thanks for sharing that. 😊",
      );
    return result("phone", technical || "A technician can discuss that with you by phone. 😊");
  }
  if (answer && !askingBrand) return result(step, answer);
  if (unknown) return invite();
  if (
    !state.problem &&
    !details &&
    !answer &&
    !yes &&
    !/^(?:help|can you help me|please help|ok|thanks?)$/i.test(normalized)
  )
    state.problem = value;
  if (state.model && state.name) return invite(answer || (problem ? acknowledge : ""));
  if (!state.problem)
    return result(
      "issue",
      lines(
        answer || (state.name ? "Thanks, " + state.name + "!" : "Of course!"),
        "What’s happening with your printer?",
      ),
    );
  if (state.detailsAsked) return invite(answer);
  state.detailsAsked = true;
  const prompt = state.model
    ? "May I have your name, please?"
    : state.name
      ? "What's the model number of your printer?"
      : "Just to double-check, what's the model number of your printer? And may I have your name, please?";
  return result("details", lines(answer || acknowledge, prompt));
}

export function confirmation(state: Intake) {
  return [
    "Callback Confirmation ✅",
    state.name && "Name: " + state.name,
    state.model && "Printer Model: " + state.model,
    state.problem && "Problem: " + state.problem,
    "Phone Number: " + state.phone,
    state.additional && "Additional Details: " + state.additional,
    state.brand &&
      !state.model.toLowerCase().includes(state.brand.toLowerCase()) &&
      "Printer Brand: " + state.brand,
    "Estimated callback time: " + callbackWindow,
    "Your request was sent. Please keep your phone nearby. 😊",
  ]
    .filter(Boolean)
    .join("\n");
}
