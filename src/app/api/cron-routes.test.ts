import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GET as blueskyPost } from "@/app/api/bluesky-post/route";
import { GET as bskyEngage } from "@/app/api/bsky-engage/route";
import { GET as indexNow } from "@/app/api/indexnow/route";

const TEST_SECRET = "test-cron-secret-not-real";
const TEST_BLUESKY_PASSWORD = "test-bluesky-app-password";

/**
 * Records request URLs only. Call arguments can include credentials, so the
 * stub must not keep headers or bodies for a failed assertion to print.
 */
const fetchedUrls: string[] = [];

function installFetchStub() {
  fetchedUrls.length = 0;
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    fetchedUrls.push(url);
    return Promise.resolve({
      ok: false,
      status: 503,
      text: async () => "stub",
      json: async () => ({}),
    });
  });
}

function request(path: string, authorization?: string): Request {
  const headers = new Headers();
  if (authorization !== undefined) headers.set("authorization", authorization);
  return new Request(`https://calcfuel.com${path}`, { headers });
}

const routes = [
  { name: "/api/bluesky-post", path: "/api/bluesky-post", GET: blueskyPost },
  { name: "/api/bsky-engage", path: "/api/bsky-engage", GET: bskyEngage },
  { name: "/api/indexnow", path: "/api/indexnow", GET: indexNow },
] as const;

const blueskyRoutes = routes.filter((route) => route.path !== "/api/indexnow");

describe("cron routes fail closed", () => {
  const originalSecret = process.env.CRON_SECRET;
  const originalMastodon = process.env.MASTODON_ACCESS_TOKEN;
  const originalBluesky = process.env.BLUESKY_APP_PASSWORD;

  beforeEach(() => {
    delete process.env.CRON_SECRET;
    delete process.env.MASTODON_ACCESS_TOKEN;
    delete process.env.BLUESKY_APP_PASSWORD;
    installFetchStub();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
    if (originalMastodon === undefined) delete process.env.MASTODON_ACCESS_TOKEN;
    else process.env.MASTODON_ACCESS_TOKEN = originalMastodon;
    if (originalBluesky === undefined) delete process.env.BLUESKY_APP_PASSWORD;
    else process.env.BLUESKY_APP_PASSWORD = originalBluesky;
  });

  it.each(routes)(
    "$name returns 401 and does not call out when CRON_SECRET is unset",
    async ({ path, GET }) => {
      const res = await GET(request(path, `Bearer ${TEST_SECRET}`));
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
      expect(fetchedUrls).toEqual([]);
    },
  );

  it.each(routes)(
    "$name returns 401 and does not call out when the bearer is wrong",
    async ({ path, GET }) => {
      process.env.CRON_SECRET = TEST_SECRET;
      const res = await GET(request(path, "Bearer wrong-secret"));
      expect(res.status).toBe(401);
      expect(fetchedUrls).toEqual([]);
    },
  );

  it.each(routes)(
    "$name returns 401 when the header is missing",
    async ({ path, GET }) => {
      process.env.CRON_SECRET = TEST_SECRET;
      const res = await GET(request(path));
      expect(res.status).toBe(401);
      expect(fetchedUrls).toEqual([]);
    },
  );

  it.each(routes)(
    "$name passes the gate for the matching bearer and still does not use the network",
    async ({ path, GET }) => {
      process.env.CRON_SECRET = TEST_SECRET;
      process.env.BLUESKY_APP_PASSWORD = TEST_BLUESKY_PASSWORD;
      const res = await GET(request(path, `Bearer ${TEST_SECRET}`));
      expect(res.status).not.toBe(401);
      expect(fetchedUrls.length).toBeGreaterThan(0);
      expect(fetchedUrls.every((url) => url.startsWith("https://"))).toBe(true);
    },
  );

  it.each(blueskyRoutes)(
    "$name does not call Bluesky when BLUESKY_APP_PASSWORD is unset",
    async ({ path, GET }) => {
      process.env.CRON_SECRET = TEST_SECRET;
      const res = await GET(request(path, `Bearer ${TEST_SECRET}`));
      expect(res.status).not.toBe(401);
      expect(fetchedUrls.some((url) => url.includes("bsky.social"))).toBe(false);
    },
  );
});

describe("Bluesky app password is not hardcoded", () => {
  const appPasswordLiteral = /["'][a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}["']/;

  it("reads BLUESKY_APP_PASSWORD from the environment and routes call that helper", () => {
    const helper = readFileSync(resolve(process.cwd(), "src/lib/bluesky-password.ts"), "utf8");
    expect(helper).toContain("process.env.BLUESKY_APP_PASSWORD");
    expect(helper).not.toMatch(appPasswordLiteral);

    for (const relativePath of [
      "src/app/api/bluesky-post/route.ts",
      "src/app/api/bsky-engage/route.ts",
    ]) {
      const source = readFileSync(resolve(process.cwd(), relativePath), "utf8");
      expect(source).toContain("blueskyAppPassword()");
      expect(source).not.toContain("BSKY_APP_PASSWORD");
      expect(source).not.toMatch(appPasswordLiteral);
    }
  });
});
