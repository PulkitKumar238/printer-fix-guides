import { CHAT_AUTO_OPEN_EVENT, CHAT_OPEN_EVENT } from "@/lib/own-chat";
import { beforeEach, it, expect, vi } from "vitest";
import { render, screen, act, fireEvent, cleanup } from "@testing-library/react";
import { OwnChat } from "@/components/funnel/OwnChat";
beforeEach(() => window.sessionStorage.clear());
const route = vi.hoisted(() => ({ pathname: "/guide/model" }));
vi.mock("@tanstack/react-router", () => ({ useRouterState: () => route.pathname }));
it("answers interruptions without advancing the callback prompts", () => {
  vi.useFakeTimers();
  const advance = (ms = 1200) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const send = (text: string) => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
    advance();
  };
  try {
    render(<OwnChat />);
    advance(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    advance();
    send("how to connect printer");
    expect(screen.getByText(/model number of your printer/i)).toBeTruthy();
    expect(screen.queryByText(/best number/i)).toBeNull();
    send("HP DeskJet 2755e, Pulkit");
    expect(screen.getByText(/Thanks, Pulkit! 😊 Our technicians/)).toBeTruthy();
    send("how much does it cost?");
    expect(screen.getByText(/guidance are free/)).toBeTruthy();
    advance(20000);
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
    send("paper jam");
    expect(screen.getByLabelText("Phone number or question")).toBeTruthy();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it("reopens once and submits a callback directly from the chat arrow", async () => {
  vi.useFakeTimers();
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(JSON.stringify({ success: true })));
  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1200);
    fireEvent.click(screen.getByLabelText("Minimize chat"));
    tick(6999);
    expect(screen.queryByRole("textbox")).toBeNull();
    tick(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Printer offline" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "HP DeskJet 2755e" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "+1 202 555 0142" } });
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Send callback request"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      "Customer name": "Not provided",
      "Printer model": "HP DeskJet 2755e",
      "Phone number": "+1 202 555 0142",
    });
    tick(1200);
    fireEvent.click(screen.getByLabelText("Minimize chat"));
    tick(8000);
    expect(screen.queryByRole("textbox")).toBeNull();
  } finally {
    fetchMock.mockRestore();
    cleanup();
    vi.useRealTimers();
  }
});

it("waits seven full seconds after the assistant's reply before reminding", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(6999);
    expect(screen.queryByText(/type a few words/)).toBeNull();
    tick(1);
    expect(screen.getAllByText(/type a few words/)).toHaveLength(1);
    tick(14000);
    expect(screen.getAllByText(/type a few words/)).toHaveLength(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "how to connect printer" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1100);
    tick(6999);
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
    tick(1);
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it("reopens after seven seconds without interrupting the name prompt", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1100);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Printer is offline" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1100);
    fireEvent.click(screen.getByLabelText("Minimize chat"));
    tick(6999);
    expect(screen.queryByRole("textbox")).toBeNull();
    tick(1);
    expect(screen.getByRole("textbox")).toBeTruthy();
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
    tick(6999);
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
    tick(1);
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it("reassures an uncertain visitor and asks one callback question at a time", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1100);
    const send = (value: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value } });
      fireEvent.click(screen.getByLabelText("Send answer"));
      tick(1100);
    };
    send("printer is offline");
    send("dont know");
    expect(screen.getByText(/best number for a quick call/)).toBeTruthy();
    expect(screen.getByLabelText("Phone number or question")).toBeTruthy();
    send("my name is Alex Smith");
    expect(screen.getByText(/Thanks, Alex Smith!/)).toBeTruthy();
    expect(screen.getByLabelText("Phone number or question")).toBeTruthy();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it("shows the number immediately and allows retry after a delivery timeout", async () => {
  vi.useFakeTimers();
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    )
    .mockResolvedValueOnce(new Response(JSON.stringify({ success: true })));
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1200);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Printer offline" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "HP DeskJet 2755e" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "+1 202 555 0142" } });
    fireEvent.click(screen.getByLabelText("Send callback request"));
    expect(screen.getByText("+1 202 555 0142")).toBeTruthy();
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
    expect(screen.queryByText(/Your request was sent/)).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByRole("status").textContent).toMatch(/Requesting callback/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText(/couldn’t confirm your callback request in time/i)).toBeTruthy();
    expect(screen.queryByText(/Callback Confirmation/)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry callback request" }));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText("+1 202 555 0142")).toHaveLength(1);
    expect(screen.getByText(/Your request was sent/)).toBeTruthy();
  } finally {
    fetchMock.mockRestore();
    cleanup();
    vi.useRealTimers();
  }
});

it("starts the issue reminder on opening the steps chat after a long model preview", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    const view = render(<OwnChat />);
    tick(15000);
    tick(1100);
    tick(60000);
    route.pathname = "/guide/steps";
    view.rerender(<OwnChat />);
    tick(5000);
    expect(screen.queryByText(/type a few words/)).toBeNull();
    act(() => window.dispatchEvent(new CustomEvent(CHAT_AUTO_OPEN_EVENT)));
    expect(screen.queryByRole("button", { name: "Printer is offline" })).toBeNull();
    expect(screen.getByRole("textbox")).toBeTruthy();
    tick(6999);
    expect(screen.queryByText(/type a few words/)).toBeNull();
    tick(1);
    expect(screen.getAllByText(/type a few words/)).toHaveLength(1);
  } finally {
    route.pathname = "/guide/model";
    cleanup();
    vi.useRealTimers();
  }
});

it("respects a visitor who minimized chat before the steps countdown finishes", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    route.pathname = "/guide/steps";
    render(<OwnChat />);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1100);
    fireEvent.click(screen.getByLabelText("Minimize chat"));
    tick(3900);
    act(() => window.dispatchEvent(new CustomEvent(CHAT_AUTO_OPEN_EVENT)));
    expect(screen.queryByRole("textbox")).toBeNull();
    tick(3099);
    expect(screen.queryByRole("textbox")).toBeNull();
    tick(1);
    expect(screen.getByRole("textbox")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Minimize chat"));
    act(() => window.dispatchEvent(new CustomEvent(CHAT_OPEN_EVENT)));
    expect(screen.getByRole("textbox")).toBeTruthy();
  } finally {
    route.pathname = "/guide/model";
    cleanup();
    vi.useRealTimers();
  }
});

it("keeps greetings conversational even with a brand in the saved model field", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    window.sessionStorage.setItem(
      "nextguide-session",
      JSON.stringify({ sessionId: "NG-TEST", brand: "hp", model: "hp", issue: "offline" }),
    );
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1200);
    const send = (value: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value } });
      fireEvent.click(screen.getByLabelText("Send answer"));
      tick(1200);
    };
    send("hii");
    expect(screen.getByText(/What’s going wrong with your printer\?/)).toBeTruthy();
    expect(screen.queryByText(/model number of your printer/i)).toBeNull();
    expect(screen.queryByText(/best number/i)).toBeNull();
    send("Hi, my printer is offline");
    expect(screen.getByLabelText("Printer model (name optional)")).toBeTruthy();
    send("HP");
    expect(screen.getByText(/best number/i)).toBeTruthy();
    send("DeskJet 2755e");
    expect(screen.getByLabelText("Phone number or question")).toBeTruthy();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it("keeps an early number private until consent and never confirms a rejected request", async () => {
  vi.useFakeTimers();
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: "Please activate this form" })),
    );
  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const enter = (value: string) =>
    fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    expect(screen.getByText(/I'm Hazel. How can I help you today/)).toBeTruthy();
    enter("+1 202 555 0142");
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    expect(screen.getByText(/yes or no/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    enter("yes");
    expect(screen.getByText(/third-party service/i)).toBeTruthy();
    expect(screen.queryByText(/FormSubmit/i)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Send callback request"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Callback Confirmation/)).toBeNull();
    expect(screen.getByText(/activation/i)).toBeTruthy();
    enter("no thanks");
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    expect(screen.queryByText(/Retry callback request/)).toBeNull();
    fireEvent.click(screen.getByLabelText("Minimize chat"));
    tick(20000);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(window.sessionStorage)).not.toContain("555 0142");
  } finally {
    fetchMock.mockRestore();
    cleanup();
    vi.useRealTimers();
  }
});
