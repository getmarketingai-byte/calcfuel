/**
 * Free interest test. Answers and contributed figures are analytics only.
 * Payloads are an allowlist: no name, email, marina name, registration or other
 * free text. The marina name is checked so the form can reject an email or a
 * phone number, then dropped before anything is recorded.
 */

import { parseIsoDateUtc } from "./fuel-price-cadence";

export const INTEREST_OFFERS = ["marina", "towing"] as const;
export type InterestOffer = (typeof INTEREST_OFFERS)[number];

export const INTEREST_ANSWERS = ["yes", "own_figure", "no"] as const;
export type InterestAnswer = (typeof INTEREST_ANSWERS)[number];

export type InterestEventKind = "shown" | InterestAnswer | "contributed";

/**
 * Offer and answer are in the event name because the GA4 property has no custom
 * dimensions, so parameters such as `offer` do not appear in reports. The same
 * values are still sent as parameters.
 *
 * `interest_marina_shown`, `interest_marina_yes`, `interest_marina_own_figure`,
 * `interest_marina_no`, `interest_marina_contributed`, and the `towing` set.
 */
export function interestEventName(offer: InterestOffer, kind: InterestEventKind): string {
  return `interest_${offer}_${kind}`;
}

export function interestEventNames(): string[] {
  const names: string[] = [];
  for (const offer of INTEREST_OFFERS) {
    names.push(interestEventName(offer, "shown"));
    for (const answer of INTEREST_ANSWERS) names.push(interestEventName(offer, answer));
    names.push(interestEventName(offer, "contributed"));
  }
  return names;
}

/** The first click is the answered event. A later change of selection is not sent. */
export function takeFirstInterestAnswer(
  sent: InterestAnswer | null,
  next: InterestAnswer,
): { sent: InterestAnswer; record: boolean } {
  if (sent !== null) return { sent, record: false };
  return { sent: next, record: true };
}

export const AU_STATES = [
  { value: "ACT", label: "ACT" },
  { value: "NSW", label: "NSW" },
  { value: "NT", label: "NT" },
  { value: "QLD", label: "QLD" },
  { value: "SA", label: "SA" },
  { value: "TAS", label: "TAS" },
  { value: "VIC", label: "VIC" },
  { value: "WA", label: "WA" },
] as const;

export const MARINA_FUELS = [
  { value: "unleaded", label: "Unleaded" },
  { value: "premium", label: "Premium unleaded" },
  { value: "diesel", label: "Diesel" },
] as const;

export const VEHICLE_TYPES = [
  { value: "ute", label: "Ute" },
  { value: "suv", label: "SUV" },
  { value: "wagon", label: "Wagon" },
  { value: "sedan", label: "Sedan" },
  { value: "van", label: "Van" },
  { value: "other", label: "Other" },
] as const;

export const TRAILER_TYPES = [
  { value: "light", label: "Box or utility trailer" },
  { value: "boat", label: "Boat on trailer" },
  { value: "camper", label: "Camper trailer" },
  { value: "caravan", label: "Caravan or pop-top" },
  { value: "large", label: "Large van or fifth-wheel" },
  { value: "other", label: "Other" },
] as const;

/** Keys a contribution event is allowed to carry. `offer` is added by the tracker. */
export const CONTRIBUTION_KEYS = [
  "offer",
  "state",
  "fuel_type",
  "price_aud_per_l",
  "observed_on",
  "vehicle_type",
  "trailer_type",
  "unloaded_l_per_100km",
  "towing_l_per_100km",
  "extra_l_per_100km",
  "distance_km",
] as const;

const ALLOWED_KEYS = new Set<string>(CONTRIBUTION_KEYS);

export type InterestParams = Record<string, string | number>;

export type FieldErrors = Record<string, string>;

export type ContributionResult =
  | { ok: true; event: InterestParams }
  | { ok: false; errors: FieldErrors };

const MARINA_NAME = /^[\p{L}\p{N}][\p{L}\p{N}&'.,\- /()]{1,79}$/u;

export function sydneyTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function optionValues(options: readonly { value: string }[]): Set<string> {
  return new Set(options.map((option) => option.value));
}

function parseDecimal(raw: string, maxDecimals: number): number | null {
  const trimmed = raw.trim();
  const pattern = maxDecimals === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${maxDecimals}})?$`);
  if (!pattern.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isIsoDate(value: string): boolean {
  try {
    parseIsoDateUtc(value);
    return true;
  } catch {
    return false;
  }
}

export interface MarinaContributionInput {
  marinaName: string;
  state: string;
  fuelType: string;
  priceAudPerL: string;
  observedOn: string;
  today: string;
}

export function validateMarinaContribution(input: MarinaContributionInput): ContributionResult {
  const errors: FieldErrors = {};
  const name = input.marinaName.trim().replace(/\s+/g, " ");
  const digits = name.replace(/\D/g, "");

  if (name.includes("@")) {
    errors.marinaName = "Leave the email address out. The dock name is enough.";
  } else if (digits.length >= 8) {
    errors.marinaName = "Leave the phone number out. The dock name is enough.";
  } else if (!MARINA_NAME.test(name)) {
    errors.marinaName = "Enter the marina or fuel-dock name.";
  }

  if (!optionValues(AU_STATES).has(input.state)) {
    errors.state = "Choose a state or territory.";
  }
  if (!optionValues(MARINA_FUELS).has(input.fuelType)) {
    errors.fuelType = "Choose the fuel type.";
  }

  const price = parseDecimal(input.priceAudPerL, 2);
  if (price === null || price < 0.5 || price > 6) {
    errors.priceAudPerL = "Enter the price per litre in dollars, from 0.50 to 6.00.";
  }

  if (!isIsoDate(input.observedOn) || !isIsoDate(input.today)) {
    errors.observedOn = "Enter the date you saw that price.";
  } else if (input.observedOn > input.today) {
    errors.observedOn = "That date is in the future.";
  } else if (input.observedOn < "2024-01-01") {
    errors.observedOn = "Enter a date from 2024 onwards.";
  }

  if (
    Object.keys(errors).length > 0 ||
    price === null ||
    !optionValues(AU_STATES).has(input.state) ||
    !optionValues(MARINA_FUELS).has(input.fuelType)
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    event: {
      state: input.state,
      fuel_type: input.fuelType,
      price_aud_per_l: price,
      observed_on: input.observedOn,
    },
  };
}

export interface TowingContributionInput {
  vehicleType: string;
  trailerType: string;
  unloadedLPer100km: string;
  towingLPer100km: string;
  distanceKm: string;
}

export function validateTowingContribution(input: TowingContributionInput): ContributionResult {
  const errors: FieldErrors = {};

  if (!optionValues(VEHICLE_TYPES).has(input.vehicleType)) {
    errors.vehicleType = "Choose a vehicle type.";
  }
  if (!optionValues(TRAILER_TYPES).has(input.trailerType)) {
    errors.trailerType = "Choose a trailer type.";
  }

  const unloaded = parseDecimal(input.unloadedLPer100km, 2);
  if (unloaded === null || unloaded < 2 || unloaded > 30) {
    errors.unloadedLPer100km = "Enter fuel use without the trailer, from 2 to 30 L/100 km.";
  }

  const towing = parseDecimal(input.towingLPer100km, 2);
  if (towing === null || towing < 2 || towing > 60) {
    errors.towingLPer100km = "Enter fuel use while towing, from 2 to 60 L/100 km.";
  } else if (unloaded !== null && towing <= unloaded) {
    errors.towingLPer100km = "Towing use should be higher than the figure without the trailer. Check both.";
  }

  const distance = parseDecimal(input.distanceKm, 0);
  if (distance === null || distance < 1 || distance > 20000) {
    errors.distanceKm = "Enter the distance in kilometres, from 1 to 20,000.";
  }

  if (Object.keys(errors).length > 0 || unloaded === null || towing === null || distance === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    event: {
      vehicle_type: input.vehicleType,
      trailer_type: input.trailerType,
      unloaded_l_per_100km: unloaded,
      towing_l_per_100km: towing,
      extra_l_per_100km: round2(towing - unloaded),
      distance_km: distance,
    },
  };
}

/** Refuse any contribution payload that is not on the allowlist or that carries free text. */
export function assertNonPersonal(params: Record<string, string | number | boolean | undefined>): void {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (!ALLOWED_KEYS.has(key)) {
      throw new Error(`Refusing field outside the interest-test allowlist: ${key}`);
    }
    if (typeof value === "string" && (value.includes("@") || /https?:/i.test(value))) {
      throw new Error(`Refusing free text on ${key}`);
    }
  }
}
