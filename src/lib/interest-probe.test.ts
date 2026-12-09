import { describe, expect, it } from "vitest";
import {
  CONTRIBUTION_KEYS,
  INTEREST_EVENT,
  assertNonPersonal,
  validateMarinaContribution,
  validateTowingContribution,
} from "./interest-probe";

const TODAY = "2026-12-09";

const marina = {
  marinaName: "Royal Prince Alfred Yacht Club",
  state: "NSW",
  fuelType: "diesel",
  priceAudPerL: "2.45",
  observedOn: "2026-12-01",
  today: TODAY,
};

describe("marina contribution", () => {
  it("records state, fuel, price and date, and drops the dock name", () => {
    const result = validateMarinaContribution(marina);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.event).toEqual({
      state: "NSW",
      fuel_type: "diesel",
      price_aud_per_l: 2.45,
      observed_on: "2026-12-01",
    });
    expect(JSON.stringify(result.event)).not.toContain("Royal Prince");
    expect(Object.keys(result.event).every((key) => (CONTRIBUTION_KEYS as readonly string[]).includes(key))).toBe(
      true,
    );
  });

  it("rejects an email, a phone number, a future date and a price outside range", () => {
    expect(validateMarinaContribution({ ...marina, marinaName: "skipper@example.com" }).ok).toBe(false);
    expect(validateMarinaContribution({ ...marina, marinaName: "Dock 0412345678" }).ok).toBe(false);
    expect(validateMarinaContribution({ ...marina, observedOn: "2026-12-20" }).ok).toBe(false);
    expect(validateMarinaContribution({ ...marina, priceAudPerL: "9.50" }).ok).toBe(false);
    expect(validateMarinaContribution({ ...marina, priceAudPerL: "2.455" }).ok).toBe(false);
    const email = validateMarinaContribution({ ...marina, marinaName: "skipper@example.com" });
    expect(email.ok).toBe(false);
    if (!email.ok) expect(email.errors.marinaName).toMatch(/email/i);
  });
});

describe("towing contribution", () => {
  const towing = {
    vehicleType: "ute",
    trailerType: "caravan",
    unloadedLPer100km: "10.5",
    towingLPer100km: "14.70",
    distanceKm: "860",
  };

  it("records vehicle type, trailer type and the measured figures", () => {
    const result = validateTowingContribution(towing);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.event).toEqual({
      vehicle_type: "ute",
      trailer_type: "caravan",
      unloaded_l_per_100km: 10.5,
      towing_l_per_100km: 14.7,
      extra_l_per_100km: 4.2,
      distance_km: 860,
    });
  });

  it("rejects a towing figure that is not higher than the solo figure", () => {
    const result = validateTowingContribution({ ...towing, towingLPer100km: "10.5" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.towingLPer100km).toMatch(/higher/i);
  });
});

describe("non-personal analytics payloads", () => {
  it("allows the contribution keys and refuses a name or an email", () => {
    expect(() =>
      assertNonPersonal({
        offer: "marina",
        state: "QLD",
        fuel_type: "unleaded",
        price_aud_per_l: 2.1,
        observed_on: "2026-11-02",
      }),
    ).not.toThrow();

    expect(() => assertNonPersonal({ offer: "marina", marina_name: "Hobart dock" })).toThrow(/allowlist/);
    expect(() => assertNonPersonal({ offer: "towing", email: "a@b.com" })).toThrow(/allowlist/);
    expect(() => assertNonPersonal({ offer: "marina", state: "user@example.com" })).toThrow(/free text/);
  });

  it("uses stable event names", () => {
    expect(INTEREST_EVENT).toEqual({
      shown: "interest_prompt_shown",
      answered: "interest_prompt_answered",
      contributed: "interest_figure_contributed",
    });
  });
});
