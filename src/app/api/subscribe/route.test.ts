import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as subscribe } from "@/app/api/subscribe/route";

function post(ip: string, email: string): Request {
  return new Request("https://calcfuel.com/api/subscribe", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({ email }),
  });
}

describe("subscribe fails closed without MailerLite", () => {
  const originalKey = process.env.MAILERLITE_API_KEY;

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (originalKey === undefined) delete process.env.MAILERLITE_API_KEY;
    else process.env.MAILERLITE_API_KEY = originalKey;
  });

  it("returns 503 and does not call MailerLite when the API key is unset", async () => {
    delete process.env.MAILERLITE_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await subscribe(post("203.0.113.40", "reader@example.com"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Subscription unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
