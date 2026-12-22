import { it, expect, vi } from "vitest";
import { render, screen, act, fireEvent, cleanup } from "@testing-library/react";
import { OwnChat } from "@/components/funnel/OwnChat";
vi.mock("@tanstack/react-router", () => ({ useRouterState: () => "/guide/model" }));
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
    expect(screen.getByText(/help with the connection/i)).toBeTruthy();
    expect(screen.getByText(/what’s your name/i)).toBeTruthy();
    expect(screen.queryByText(/best number/i)).toBeNull();
    send("how to install driev");
    expect(screen.getByText(/driver installation/)).toBeTruthy();
    expect(screen.getByLabelText("Your name or question")).toBeTruthy();
    send("my name is pulkit");
    expect(screen.getByText(/Thanks, Pulkit! What number/)).toBeTruthy();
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
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "my name is Alex" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1200);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "+1 202 555 0142" } });
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Send callback request"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      "Customer name": "Alex",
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
    tick(1100);
    tick(6999);
    expect(screen.queryByText(/Still there\?/)).toBeNull();
    tick(1);
    expect(screen.getAllByText(/Still there\?/)).toHaveLength(1);
    tick(14000);
    expect(screen.getAllByText(/Still there\?/)).toHaveLength(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "how to connect printer" } });
    fireEvent.click(screen.getByLabelText("Send answer"));
    tick(1100);
    tick(6999);
    expect(screen.queryByText(/Still need help\?/)).toBeNull();
    tick(1);
    expect(screen.getAllByText(/Still need help\?/)).toHaveLength(1);
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it("gives the visitor seven fresh seconds to read after a minimized chat reopens", () => {
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  try {
    render(<OwnChat />);
    tick(5100);
    fireEvent.click(screen.getByLabelText(/Open printer help chat/));
    tick(1100);
    fireEvent.click(screen.getByRole("button", { name: "Printer is offline" }));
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
    expect(screen.getAllByText(/Still need help\?/)).toHaveLength(1);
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
    send("can you help me");
    send("dont know");
    expect(screen.getByText(/You don't need to know the exact cause/)).toBeTruthy();
    expect(screen.getByLabelText("Your name or question")).toBeTruthy();
    send("Alex Smith");
    expect(screen.getByText(/Thanks, Alex Smith! What number/)).toBeTruthy();
    expect(screen.getByLabelText("Phone number or question")).toBeTruthy();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});
