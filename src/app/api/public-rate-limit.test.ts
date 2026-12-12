import { describe, expect, it, vi } from "vitest";
import { POST as subscribe } from "@/app/api/subscribe/route";
import { POST as suggest } from "@/app/api/suggest/route";
import { POST as vote } from "@/app/api/suggest/vote/route";
import { SUBSCRIBE_LIMIT, SUGGEST_LIMIT, VOTE_LIMIT } from "@/lib/rate-limit";

function post(path: string, ip: string, body: unknown): Request {
  return new Request(`https://calcfuel.com${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

async function exhaust(
  handler: (request: Request) => Promise<Response>,
  path: string,
  ip: string,
  body: unknown,
  limit: number,
) {
  const statuses: number[] = [];
  for (let i = 0; i < limit; i++) {
    const response = await handler(post(path, ip, body));
    statuses.push(response.status);
  }
  const blocked = await handler(post(path, ip, body));
  return { statuses, blocked };
}

describe("public form routes rate limit", () => {
  it("returns 429 from subscribe before calling MailerLite", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const ip = `203.0.113.${crypto.randomUUID().slice(0, 8)}`;

    const { statuses, blocked } = await exhaust(
      subscribe,
      "/api/subscribe",
      ip,
      { email: "not-an-email" },
      SUBSCRIBE_LIMIT.limit,
    );

    expect(statuses.every((status) => status === 400)).toBe(true);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    expect(await blocked.json()).toEqual({ error: "Too many requests" });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("returns 429 from suggest before writing a suggestion", async () => {
    const ip = `198.51.100.${crypto.randomUUID().slice(0, 8)}`;
    const { statuses, blocked } = await exhaust(
      suggest,
      "/api/suggest",
      ip,
      {},
      SUGGEST_LIMIT.limit,
    );

    expect(statuses.every((status) => status === 400)).toBe(true);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: "Too many requests" });
  });

  it("returns 429 from suggest votes before writing a vote", async () => {
    const ip = `192.0.2.${crypto.randomUUID().slice(0, 8)}`;
    const { statuses, blocked } = await exhaust(
      vote,
      "/api/suggest/vote",
      ip,
      {},
      VOTE_LIMIT.limit,
    );

    expect(statuses.every((status) => status === 400)).toBe(true);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: "Too many requests" });
  });
});
