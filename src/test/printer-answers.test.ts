import { describe, expect, it } from "vitest";
import {
  GENERIC_PRINTER_REPLY,
  printerQuestionReply,
  withQuickCallbackOffer,
} from "@/lib/printer-answers";

describe("printer question replies", () => {
  it("recognizes a misspelled driver question", () => {
    expect(printerQuestionReply("how to install driev"))?.toContain("driver installation");
  });

  it("recognizes offline and paper jam typos", () => {
    expect(printerQuestionReply("my printr is offlne"))?.toContain("offline");
    expect(printerQuestionReply("paper jma, what do I do?"))?.toContain("paper jam");
  });

  it("does not mistake a name or model for a question", () => {
    expect(printerQuestionReply("Alex Smith")).toBeNull();
    expect(printerQuestionReply("HP DeskJet 2755e")).toBeNull();
  });

  it("acknowledges an unfamiliar question without inventing a diagnosis", () => {
    expect(printerQuestionReply("Can you help me with this?"))?.toBe(GENERIC_PRINTER_REPLY);
  });

  it("offers a callback after the answer and asks for the phone last", () => {
    expect(withQuickCallbackOffer("Here is a setup step.", false)).toContain(
      "may I have your name? I'll ask for your phone number next.",
    );
    expect(withQuickCallbackOffer("Here is a setup step.", true)).toContain(
      "what phone number can they call you on?",
    );
  });
});
