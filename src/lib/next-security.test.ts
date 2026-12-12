import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * npm audit's aggregated `next` range on 16.2.4 was
 * `9.3.4-canary.0 - 16.4.4` at critical severity. 16.4.5 is the first
 * 16.x release outside that range. 16.5.1 is the current stable 16.x
 * release (npm dist-tag `latest` on 12 Dec 2026) and is what this app pins.
 */
const AUDIT_FLOOR = [16, 4, 5] as const;
const PATCHED_RELEASE = [16, 5, 1] as const;

const NAMED_ADVISORIES = [
  { id: "GHSA-2464-fhr4-w9xw", patched: [16, 4, 1] },
  { id: "GHSA-2xp9-vwfh-vxw4", patched: [16, 3, 3] },
  { id: "GHSA-673q-mjm6-r5xr", patched: [16, 4, 1] },
  { id: "GHSA-vcvr-r3jv-pc5j", patched: [16, 3, 6] },
  { id: "GHSA-p293-qw3h-jr36", patched: [16, 3, 3] },
] as const;

type Triple = readonly [number, number, number];

type PackageJson = {
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

function parseRelease(version: string): [number, number, number] {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!match) {
    throw new Error(`Cannot parse version: ${version}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function atLeast(version: string, floor: Triple): boolean {
  const [major, minor, patch] = parseRelease(version);
  if (major !== floor[0]) return major > floor[0];
  if (minor !== floor[1]) return minor > floor[1];
  return patch >= floor[2];
}

function readPackage(relativePath: string): PackageJson {
  const fullPath = resolve(process.cwd(), relativePath);
  return JSON.parse(readFileSync(fullPath, "utf8")) as PackageJson;
}

function installedVersion(relativePath: string): string {
  const version = readPackage(relativePath).version;
  if (!version) {
    throw new Error(`No version in ${relativePath}`);
  }
  return version;
}

function declaredMinimum(range: string): string {
  const match = /(\d+\.\d+\.\d+)/.exec(range);
  if (!match) {
    throw new Error(`Cannot read a version from range: ${range}`);
  }
  return match[1];
}

describe("Next.js advisory floor", () => {
  it("treats 16.2.4 and 16.4.4 as unpatched and 16.4.5 and later as patched", () => {
    expect(atLeast("16.2.4", AUDIT_FLOOR)).toBe(false);
    expect(atLeast("16.4.4", AUDIT_FLOOR)).toBe(false);
    expect(atLeast("16.4.5", AUDIT_FLOOR)).toBe(true);
    expect(atLeast("16.5.1", AUDIT_FLOOR)).toBe(true);
    expect(atLeast("16.5.1", PATCHED_RELEASE)).toBe(true);
    expect(atLeast("16.4.6", PATCHED_RELEASE)).toBe(false);
  });

  it("rejects the previous release for every named advisory", () => {
    for (const advisory of NAMED_ADVISORIES) {
      expect(atLeast("16.2.4", advisory.patched), advisory.id).toBe(false);
    }
  });
});

describe("installed Next.js security release", () => {
  const root = readPackage("package.json");
  const nextVersion = installedVersion("node_modules/next/package.json");
  const eslintNextVersion = installedVersion("node_modules/eslint-config-next/package.json");
  const sharpVersion = installedVersion("node_modules/sharp/package.json");
  const postcssVersion = installedVersion("node_modules/next/node_modules/postcss/package.json");
  const sourceMapVersion = installedVersion("node_modules/source-map-js/package.json");
  const nextPackage = readPackage("node_modules/next/package.json");

  it("installs the current patched 16.x release", () => {
    expect(atLeast(nextVersion, AUDIT_FLOOR)).toBe(true);
    expect(atLeast(nextVersion, PATCHED_RELEASE)).toBe(true);
    expect(atLeast(eslintNextVersion, PATCHED_RELEASE)).toBe(true);
    expect(atLeast(declaredMinimum(root.dependencies?.next ?? ""), PATCHED_RELEASE)).toBe(true);
    expect(atLeast(declaredMinimum(root.devDependencies?.["eslint-config-next"] ?? ""), PATCHED_RELEASE)).toBe(true);
  });

  it("is at or above the patched version for each named advisory", () => {
    for (const advisory of NAMED_ADVISORIES) {
      expect(atLeast(nextVersion, advisory.patched), advisory.id).toBe(true);
    }
  });

  it("ships the memory-safe image optimizer Next.js 16.5 added for the image advisories", () => {
    const required = nextPackage.dependencies?.["@next/safe-image-optimization"];
    expect(required).toBeTruthy();
    expect(installedVersion("node_modules/@next/safe-image-optimization/package.json")).toBe(required);
  });

  it("uses a sharp build above the image-optimization advisory", () => {
    const sharpRange = nextPackage.optionalDependencies?.sharp ?? "";
    expect(atLeast(declaredMinimum(sharpRange), [0, 35, 6])).toBe(true);
    expect(atLeast(sharpVersion, [0, 35, 6])).toBe(true);
    expect(atLeast("0.34.5", [0, 35, 6])).toBe(false);
    expect(atLeast("0.35.5", [0, 35, 6])).toBe(false);
  });

  it("uses a postcss build above the nested high advisory", () => {
    expect(nextPackage.dependencies?.postcss).toBe("8.5.23");
    expect(atLeast(postcssVersion, [8, 5, 23])).toBe(true);
    expect(atLeast("8.4.31", [8, 5, 23])).toBe(false);
  });

  it("resolves source-map-js above 1.2.1, which next's postcss still depends on", () => {
    expect(atLeast(sourceMapVersion, [1, 3, 0])).toBe(true);
    expect(atLeast("1.2.1", [1, 3, 0])).toBe(false);
  });
});

describe("dev dependency advisory floor", () => {
  it("installs cross-spawn above the 7.0.0–7.1.0 advisories", () => {
    expect(atLeast(installedVersion("node_modules/cross-spawn/package.json"), [7, 1, 1])).toBe(true);
    expect(atLeast("7.1.0", [7, 1, 1])).toBe(false);
  });

  it("installs vite above the 8.2.0–8.2.3 advisories", () => {
    expect(atLeast(installedVersion("node_modules/vite/package.json"), [8, 2, 4])).toBe(true);
    expect(atLeast("8.2.2", [8, 2, 4])).toBe(false);
    expect(atLeast("8.2.3", [8, 2, 4])).toBe(false);
  });

  it("installs vitest and its mocker above the moderate advisories", () => {
    const vitestVersion = installedVersion("node_modules/vitest/package.json");
    expect(atLeast(vitestVersion, [4, 1, 12])).toBe(true);
    expect(parseRelease(vitestVersion)[0]).toBe(4);
    expect(atLeast(installedVersion("node_modules/@vitest/mocker/package.json"), [4, 1, 12])).toBe(true);
    expect(atLeast("4.1.11", [4, 1, 12])).toBe(false);
  });

  it("installs the typescript-eslint minimatch above 11.0.7", () => {
    expect(
      atLeast(
        installedVersion(
          "node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch/package.json",
        ),
        [11, 0, 8],
      ),
    ).toBe(true);
    expect(atLeast("11.0.7", [11, 0, 8])).toBe(false);
  });

  it("keeps Next.js on 16.5.x", () => {
    const [major, minor] = parseRelease(installedVersion("node_modules/next/package.json"));
    expect(major).toBe(16);
    expect(minor).toBe(5);
  });
});

describe("dynamic Open Graph route", () => {
  it("keeps request-controlled ImageResponse on the Edge runtime", () => {
    const source = readFileSync(resolve(process.cwd(), "src/app/api/og/route.tsx"), "utf8");
    expect(source).toContain('import { ImageResponse } from "next/og"');
    expect(source).toContain('export const runtime = "edge"');
    expect(source).not.toContain('runtime = "nodejs"');
  });
});
