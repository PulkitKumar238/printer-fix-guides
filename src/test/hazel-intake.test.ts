import { describe, expect, it } from "vitest";
import { newIntake, intakeTurn, confirmation } from "@/lib/hazel-intake";
import type { ChatStep } from "@/lib/own-chat";

const number = "+1 202 555 0142";
const offer = "What's the best number for a quick call?";
function conversation(...messages: string[]) {
  let state = newIntake();
  let step: ChatStep = "issue";
  return messages.map((message) => {
    const turn = intakeTurn(state, step, message);
    state = turn.state;
    step = turn.next;
    return turn;
  });
}
const offline = "My printer is offline";
const invited = [offline, "HP DeskJet 2755e"];

describe("Hazel intake", () => {
  it("recognizes the issue, asks optional details once, and accepts model alone", () => {
    const [issue, details, call] = conversation(...invited, number);
    expect(issue?.text).toMatch(/online.*model number.*your name/is);
    expect(issue?.text).not.toMatch(/technician|phone|callback/i);
    expect(details?.text).toBe(
      "Thanks! 😊 Our technicians offer free step-by-step guidance to help resolve your printer issue. What's the best number for a quick call?",
    );
    expect(call?.send).toBe(true);
    expect(call?.state).toMatchObject({
      problem: offline,
      model: invited[1],
      name: "",
      phone: number,
    });
    expect(confirmation(call!.state)).not.toContain("Name:");
  });

  it.each([
    "skip",
    "no",
    "I don't know my model",
    "not sure",
    "it still won't print",
    "Alex",
    "Epson ET-2800",
  ])("continues after optional answer %s", (value) => {
    const [, reply] = conversation(offline, value);
    expect(reply?.text).toContain(offer);
    expect(reply?.text).not.toMatch(/model number|your name/i);
  });

  it("carries a name and model across interruptions and keeps extra details", () => {
    const [first, cost, model, more, call] = conversation(
      "I'm Alex, my printer is offline",
      "how much does it cost?",
      "Canon PIXMA TS3522",
      "I'm using Windows 11 and USB",
      number,
    );
    expect(first?.text).not.toMatch(/your name/i);
    expect(cost?.text).toMatch(/free/);
    expect(model?.text).toContain("Thanks, Alex!");
    expect(more?.text).not.toMatch(/restart|install|download/i);
    expect(call?.state).toMatchObject({
      name: "Alex",
      model: "Canon PIXMA TS3522",
      additional: "I'm using Windows 11 and USB",
    });
  });

  it("acknowledges a question as an issue and answers follow-ups without troubleshooting", () => {
    const [first, next, question] = conversation(
      "What is WPA/WEP?",
      "HP DeskJet 2755e, Sam",
      "How do I reset my router?",
    );
    expect(first?.text).toMatch(/Wi-Fi/);
    expect(next?.text).toContain("Thanks, Sam!");
    expect(question?.text).toMatch(/technician/i);
    expect(question?.text).not.toMatch(/button|hold|restart|best number/i);
  });

  it("skips questions for known details", () => {
    const [first, second] = conversation("My HP DeskJet 2755e is offline", "Alex");
    expect(first?.text).toContain("your name");
    expect(first?.text).not.toContain("model number");
    expect(second?.text).toContain("Thanks, Alex!");
    expect(
      conversation("My printer is offline, HP DeskJet 2755e, my name is Alex")[0]?.text,
    ).toContain(offer);
  });

  it("clarifies early numbers before sending anything", () => {
    const [early, yes] = conversation(number, "yes");
    expect(early?.send).toBe(false);
    expect(early?.text).toContain("yes or no");
    expect(yes?.send).toBe(true);
    expect(yes?.state.phone).toBe(number);
  });

  it.each([
    "don't call me",
    "call only after 6",
    "if it is free",
    "maybe later",
    "not right now",
    "only tomorrow",
    "do not call",
    "I'm not comfortable",
    "no thanks",
    "not interested",
    "don't share it",
    "no marketing calls",
  ])("holds the request for %s", (condition) => {
    const turns = conversation(...invited, number + " " + condition, "OK");
    expect(turns.some((turn) => turn.send)).toBe(false);
  });

  it("answers pricing with the number, then closes silently", () => {
    const turns = conversation(
      ...invited,
      number + ", is it free?",
      "OK",
      "Sure",
      "👍",
      "Thank you",
      "Will you guarantee a repair?",
      "When will I receive the call?",
    );
    expect(turns[2]?.send).toBe(true);
    expect(turns[2]?.text).toMatch(/free/);
    expect(turns.slice(3, 6).map((t) => t.text)).toEqual(["", "", ""]);
    expect(turns[6]?.text).toMatch(/welcome/i);
    expect(turns[7]?.text).toMatch(/guaranteed/);
    expect(turns[8]?.text).toMatch(/2 to 5/);
    expect(turns.filter((t) => t.send)).toHaveLength(1);
  });

  it("limits follow-ups and respects a refusal across a brand question", () => {
    const turns = conversation(
      ...invited,
      "I prefer chat",
      "Just tell me how to fix it",
      "No thanks",
      "Are you Canon?",
      number,
    );
    expect(turns.filter((t) => t.text.includes("comfortable with a quick call"))).toHaveLength(1);
    expect(turns[5]?.text).toMatch(/independent/);
    expect(turns.slice(4).every((t) => !t.send && !t.text.includes("?"))).toBe(true);
  });

  it("does not submit printer codes, incomplete numbers, or passwords", () => {
    for (const input of [
      "error code 123456789",
      "model number is 123456789",
      "1234",
      "my password is 12345678",
      "verification code 123456789",
    ]) {
      const reply = conversation(...invited, input)[2]!;
      expect(reply.send).toBe(false);
      expect(reply.state.phone).toBe("");
    }
  });

  it("does not send a conditional number on an acknowledgment", () => {
    const turns = conversation(...invited, number + " only after 6", "ok", "call me");
    expect(turns[2]?.text).toMatch(/schedule/);
    expect(turns[3]?.send).toBe(false);
    expect(turns[4]?.state.phone).toBe(number);
    expect(turns[4]?.send).toBe(true);
  });

  it("does not mistake a brand, operating system, or uncertainty for a name", () => {
    for (const input of ["HP", "Windows 11", "I have no idea", "I can't find my model"]) {
      const reply = conversation(offline, input)[1]!;
      expect(reply.state.name).toBe("");
      expect(reply.state.model).toBe("");
      expect(reply.text).toContain(offer);
    }
  });

  it("does not act on information identified as someone else's", () => {
    const turns = conversation(...invited, "my friend's " + number + ", is it free?", "yes");
    expect(turns.every((t) => !t.send)).toBe(true);
    expect(turns[2]?.state.phone).toBe("");
  });

  it("does not treat an unrelated OK after a pricing question as permission", () => {
    const turns = conversation(
      ...invited,
      number + " if it's free",
      "OK",
      "is it really free?",
      "okay",
    );
    expect(turns.every((t) => !t.send)).toBe(true);
  });
});
