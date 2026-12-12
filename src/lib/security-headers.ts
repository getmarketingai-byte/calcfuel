/**
 * Response headers applied from next.config.ts.
 *
 * vercel.json and next.config previously set none of these.
 * Content-Security-Policy-Report-Only does not block; it records mismatches
 * while AdSense, GA4, Funding Choices, and Vercel Analytics keep loading.
 *
 * Third-party hosts:
 * - pagead2.googlesyndication.com — AdSense script in src/app/layout.tsx
 * - www.googletagmanager.com — GA4 gtag.js in src/app/layout.tsx
 * - fundingchoicesmessages.google.com — CMP script in src/components/GoogleCmp.tsx
 * - va.vercel-scripts.com — dev script host for @vercel/analytics and
 *   @vercel/speed-insights (production uses same-origin /_vercel/*)
 * - google-analytics.com, analytics.google.com, doubleclick.net,
 *   googleadservices.com, adservice.google.com, tpc.googlesyndication.com,
 *   www.google.com, www.gstatic.com — endpoints those AdSense and GA4
 *   scripts request (Google tag CSP guide, Analytics with ads features)
 */

export type SecurityHeader = {
  key: string;
  value: string;
};

const SCRIPT_HOSTS = [
  "https://pagead2.googlesyndication.com",
  "https://tpc.googlesyndication.com",
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://fundingchoicesmessages.google.com",
  "https://googleads.g.doubleclick.net",
  "https://adservice.google.com",
  "https://www.googleadservices.com",
  "https://www.google.com",
  "https://www.gstatic.com",
  "https://va.vercel-scripts.com",
];

const CONNECT_HOSTS = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://pagead2.googlesyndication.com",
  "https://fundingchoicesmessages.google.com",
  "https://googleads.g.doubleclick.net",
  "https://stats.g.doubleclick.net",
  "https://ad.doubleclick.net",
  "https://adservice.google.com",
  "https://www.googleadservices.com",
  "https://www.google.com",
  "https://www.google.com.au",
  "https://va.vercel-scripts.com",
];

const IMAGE_HOSTS = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://pagead2.googlesyndication.com",
  "https://tpc.googlesyndication.com",
  "https://googleads.g.doubleclick.net",
  "https://stats.g.doubleclick.net",
  "https://www.google.com",
  "https://www.google.com.au",
  "https://www.gstatic.com",
  "https://fundingchoicesmessages.google.com",
];

const FRAME_HOSTS = [
  "https://googleads.g.doubleclick.net",
  "https://tpc.googlesyndication.com",
  "https://fundingchoicesmessages.google.com",
  "https://www.google.com",
  "https://www.googletagmanager.com",
  "https://pagead2.googlesyndication.com",
];

export function contentSecurityPolicy(): string {
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline' ${SCRIPT_HOSTS.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${IMAGE_HOSTS.join(" ")}`,
    "font-src 'self' data:",
    `connect-src 'self' ${CONNECT_HOSTS.join(" ")}`,
    `frame-src 'self' ${FRAME_HOSTS.join(" ")}`,
    "frame-ancestors 'none'",
  ];
  return directives.join("; ");
}

export const SECURITY_HEADERS: readonly SecurityHeader[] = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: contentSecurityPolicy(),
  },
];
