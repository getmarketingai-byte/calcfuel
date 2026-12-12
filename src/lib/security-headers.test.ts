import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { SECURITY_HEADERS, contentSecurityPolicy } from "./security-headers";

describe("security headers", () => {
  it("sets the headers that were missing from next.config and vercel.json", async () => {
    expect(nextConfig.headers).toBeTypeOf("function");
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0]?.source).toBe("/:path*");

    const values = Object.fromEntries(rules[0]!.headers.map((header) => [header.key, header.value]));
    for (const header of SECURITY_HEADERS) {
      expect(values[header.key]).toBe(header.value);
    }
    expect(values["Content-Security-Policy"]).toBeUndefined();
  });

  it("keeps the content security policy in report-only mode and names the loaded third parties", () => {
    const policy = contentSecurityPolicy();
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");

    for (const origin of [
      "https://pagead2.googlesyndication.com",
      "https://www.googletagmanager.com",
      "https://fundingchoicesmessages.google.com",
      "https://va.vercel-scripts.com",
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://googleads.g.doubleclick.net",
      "https://www.google.com.au",
    ]) {
      expect(policy).toContain(origin);
    }
  });
});
