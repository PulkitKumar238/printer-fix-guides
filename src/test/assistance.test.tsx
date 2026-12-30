import { it, expect, vi } from "vitest";
import { render, screen, act, fireEvent, cleanup } from "@testing-library/react";
import { CallbackForm } from "@/components/funnel/Assistance";
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

it("accepts immediate submission, preserves an international number and retries after a rejection", async () => {
  const update = vi.fn();
  const post = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(JSON.stringify({ success: false })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ success: "true" })));
  try {
    render(<CallbackForm session={{ sessionId: "NG-TEST" }} update={update} />);
    expect(screen.queryByText(/FormSubmit/i)).toBeNull();
    expect(screen.getByText(/third-party service/i)).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "+64 21 000 0000" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Request My Callback" }));
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(post.mock.calls[0]?.[1]?.body))["Phone number"]).toBe(
      "+64 21 000 0000",
    );
    expect(update).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    });
    expect(update).toHaveBeenCalledWith({ callbackSent: true });
    expect(screen.getByText("Callback requested")).toBeTruthy();
  } finally {
    post.mockRestore();
    cleanup();
  }
});
