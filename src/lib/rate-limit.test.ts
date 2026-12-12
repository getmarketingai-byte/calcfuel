import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientRateLimitKey,
  consumeFixedWindow,
  rateLimit,
  rateLimitResponse,
} from "./rate-limit";

describe("rate limit", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads the client address from the first forwarded hop", () => {
    const request = new Request("https://calcfuel.com/api/subscribe", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
    });
    expect(clientRateLimitKey(request, "subscribe")).toBe("subscribe:203.0.113.9");
  });

  it("allows the window, then denies with a retry delay", async () => {
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    const key = `memory:${crypto.randomUUID()}`;
    const now = 1_700_000_000_000;
    for (let i = 0; i < 3; i++) {
      const decision = await rateLimit({ key, limit: 3, windowMs: 60_000, now });
      expect(decision.allowed).toBe(true);
    }
    const denied = await rateLimit({ key, limit: 3, windowMs: 60_000, now: now + 1000 });
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 59 });
  });

  it("returns 429 with Retry-After", async () => {
    const response = rateLimitResponse(59);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("59");
    expect(await response.json()).toEqual({ error: "Too many requests" });
  });

  it("counts a shared fixed window independently of process memory", async () => {
    const counts = new Map<string, number>();
    const counter = {
      incr: async (key: string) => {
        const next = (counts.get(key) ?? 0) + 1;
        counts.set(key, next);
        return next;
      },
      pexpire: async () => 1,
      pttl: async () => 10_000,
    };

    const key = "shared:203.0.113.8";
    expect((await consumeFixedWindow(counter, key, 1, 60_000, 5_000)).allowed).toBe(true);
    const denied = await consumeFixedWindow(counter, key, 1, 60_000, 5_000);
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 10 });
    expect(counts.size).toBe(1);
  });
});
