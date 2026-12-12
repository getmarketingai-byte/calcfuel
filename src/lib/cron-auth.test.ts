import { afterEach, describe, expect, it } from "vitest";
import { isCronAuthorized } from "./cron-auth";

const TEST_SECRET = "test-cron-secret-not-real";

function withAuth(authorization?: string): Request {
  const headers = new Headers();
  if (authorization !== undefined) {
    headers.set("authorization", authorization);
  }
  return new Request("https://calcfuel.com/api/bluesky-post", { headers });
}

describe("isCronAuthorized", () => {
  const original = process.env.CRON_SECRET;

  afterEach(() => {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  });

  it("rejects when CRON_SECRET is unset, even with a bearer token", () => {
    delete process.env.CRON_SECRET;
    expect(isCronAuthorized(withAuth())).toBe(false);
    expect(isCronAuthorized(withAuth(`Bearer ${TEST_SECRET}`))).toBe(false);
  });

  it("rejects when CRON_SECRET is empty", () => {
    process.env.CRON_SECRET = "";
    expect(isCronAuthorized(withAuth(`Bearer ${TEST_SECRET}`))).toBe(false);
    expect(isCronAuthorized(withAuth("Bearer "))).toBe(false);
  });

  it("rejects a missing, wrong, or differently sized bearer", () => {
    process.env.CRON_SECRET = TEST_SECRET;
    expect(isCronAuthorized(withAuth())).toBe(false);
    expect(isCronAuthorized(withAuth("Bearer wrong-secret"))).toBe(false);
    expect(isCronAuthorized(withAuth("Bearer "))).toBe(false);
    expect(isCronAuthorized(withAuth(`Bearer ${TEST_SECRET}x`))).toBe(false);
    expect(isCronAuthorized(withAuth(`Bearer x${TEST_SECRET}`))).toBe(false);
    expect(isCronAuthorized(withAuth(TEST_SECRET))).toBe(false);
    expect(isCronAuthorized(withAuth(`bearer ${TEST_SECRET}`))).toBe(false);
  });

  it("accepts only the exact bearer", () => {
    process.env.CRON_SECRET = TEST_SECRET;
    expect(isCronAuthorized(withAuth(`Bearer ${TEST_SECRET}`))).toBe(true);
  });
});
