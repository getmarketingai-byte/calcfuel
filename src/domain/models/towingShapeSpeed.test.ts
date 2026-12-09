import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { interestEventNames } from "@/lib/interest-probe";
import { DEFAULT_DIESEL_INPUT } from "@/lib/fuel-prices";
import { calculateTowingTrip, TOWING_SOURCES, TRAILER_PENALTIES } from "./towingTrip";
import {
  adjustTowingForShapeAndSpeed,
  CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM,
  CARAVAN_WORLD_POP_TOP_L_PER_100KM,
  caravanWorldShapeMeanLPer100km,
  describeTowingShapeSpeed,
  parseTowingSpeedKmh,
  TOWING_LAB_EVENTS,
  towingLabEventNames,
  towingPublishedBand,
  towingShapeFactor,
} from "./towingShapeSpeed";

const CARAVAN = TRAILER_PENALTIES.find((trailer) => trailer.id === "caravan")!;

function caravanAdjustment(shape: "pop-top" | "full-height" | null, speedKmh: number | null) {
  const band = towingPublishedBand("caravan");
  return adjustTowingForShapeAndSpeed({
    presetPenaltyPercent: CARAVAN.penaltyPercent,
    shape,
    speedKmh,
    publishedBand: { lowPercent: band.lowPercent, highPercent: band.highPercent },
  });
}

describe("towing preset results stay the default", () => {
  it("keeps the published preset penalties", () => {
    expect(TRAILER_PENALTIES.map((trailer) => [trailer.id, trailer.penaltyPercent])).toEqual([
      ["light", 25],
      ["boat", 25],
      ["camper", 30],
      ["caravan", 40],
      ["large", 100],
    ]);
  });

  it("returns the same trip as the flat preset when shape and speed are unset", () => {
    const price = parseFloat(DEFAULT_DIESEL_INPUT);
    for (const trailer of TRAILER_PENALTIES) {
      const band = towingPublishedBand(trailer.id);
      const adjustment = adjustTowingForShapeAndSpeed({
        presetPenaltyPercent: trailer.penaltyPercent,
        shape: null,
        speedKmh: null,
        publishedBand: { lowPercent: band.lowPercent, highPercent: band.highPercent },
      });
      expect(adjustment).not.toBeNull();
      expect(adjustment!.active).toBe(false);
      expect(adjustment!.penaltyPercent).toBe(trailer.penaltyPercent);

      const input = {
        unit: "metric" as const,
        distance: 450,
        baseEfficiency: 10.5,
        fuelPrice: price,
        penaltyPercent: trailer.penaltyPercent,
      };
      const direct = calculateTowingTrip(input);
      const viaPreset = calculateTowingTrip({
        ...input,
        penaltyPercent: adjustment!.penaltyPercent,
      });
      expect(viaPreset).toEqual(direct);
    }
  });

  it("matches the calculator default for a caravan preset", () => {
    const price = parseFloat(DEFAULT_DIESEL_INPUT);
    const result = calculateTowingTrip({
      unit: "metric",
      distance: 450,
      baseEfficiency: 10.5,
      fuelPrice: price,
      penaltyPercent: 40,
    });
    expect(result).not.toBeNull();
    expect(result!.normalFuel).toBeCloseTo(47.25, 5);
    expect(result!.towingFuel).toBeCloseTo(66.15, 5);
    expect(result!.extraFuel).toBeCloseTo(18.9, 5);
    expect(result!.effectiveLPer100km).toBeCloseTo(14.7, 5);
    expect(result!.towingCost).toBeCloseTo(66.15 * price, 5);
    expect(result!.penaltyPercent).toBe(40);
  });

  it("keeps each preset inside its published band", () => {
    for (const trailer of TRAILER_PENALTIES) {
      const band = towingPublishedBand(trailer.id);
      expect(band.lowPercent).toBeLessThanOrEqual(trailer.penaltyPercent);
      expect(band.highPercent).toBeGreaterThanOrEqual(trailer.penaltyPercent);
    }
    expect(towingPublishedBand("large").lowPercent).toBeCloseTo((21 / 11 - 1) * 100, 10);
    expect(towingPublishedBand("large").highPercent).toBeCloseTo((24 / 10 - 1) * 100, 10);
    expect(TOWING_SOURCES.cwPajero.finding).toContain("21–24");
    expect(TOWING_SOURCES.cwPajero.finding).toContain("10–11");
  });
});

describe("shape and speed move the optional estimate", () => {
  it("keeps full-height and pop-top in the Caravan World ratio", () => {
    expect(TOWING_SOURCES.cwPopTop.finding).toContain(String(CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM));
    expect(TOWING_SOURCES.cwPopTop.finding).toContain(String(CARAVAN_WORLD_POP_TOP_L_PER_100KM));
    expect(towingShapeFactor("full-height")).toBeGreaterThan(1);
    expect(towingShapeFactor("pop-top")).toBeLessThan(1);
    const shapeRatio = towingShapeFactor("full-height") / towingShapeFactor("pop-top");
    expect(shapeRatio).toBeCloseTo(
      CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM / CARAVAN_WORLD_POP_TOP_L_PER_100KM,
      12
    );
    // Drag-area ratios of 1.9 / 1.2 / 0.7 are a different model. This ratio stays on the cited litres.
    expect(Math.abs(shapeRatio - 1.9 / 1.2)).toBeGreaterThan(0.4);
    expect(Math.abs(shapeRatio - 1.2 / 0.7)).toBeGreaterThan(0.4);

    const solo = caravanWorldShapeMeanLPer100km() / 1.4;
    const full = caravanAdjustment("full-height", null)!;
    const pop = caravanAdjustment("pop-top", null)!;
    const fullTrip = calculateTowingTrip({
      unit: "metric",
      distance: 100,
      baseEfficiency: solo,
      fuelPrice: 2,
      penaltyPercent: full.penaltyPercent,
    })!;
    const popTrip = calculateTowingTrip({
      unit: "metric",
      distance: 100,
      baseEfficiency: solo,
      fuelPrice: 2,
      penaltyPercent: pop.penaltyPercent,
    })!;

    expect(fullTrip.effectiveLPer100km).toBeCloseTo(CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM, 5);
    expect(popTrip.effectiveLPer100km).toBeCloseTo(CARAVAN_WORLD_POP_TOP_L_PER_100KM, 5);
    expect(fullTrip.towingFuel).toBeGreaterThan(popTrip.towingFuel);
    expect(fullTrip.effectiveLPer100km / popTrip.effectiveLPer100km).toBeCloseTo(
      CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM / CARAVAN_WORLD_POP_TOP_L_PER_100KM,
      8
    );
  });

  it("uses more fuel at a higher speed and scales the extra with the square of speed", () => {
    const slow = caravanAdjustment(null, 90)!;
    const fast = caravanAdjustment(null, 110)!;
    const base = {
      unit: "metric" as const,
      distance: 450,
      baseEfficiency: 10.5,
      fuelPrice: 2.55,
    };
    const slowTrip = calculateTowingTrip({ ...base, penaltyPercent: slow.penaltyPercent })!;
    const fastTrip = calculateTowingTrip({ ...base, penaltyPercent: fast.penaltyPercent })!;

    expect(fast.active).toBe(true);
    expect(fastTrip.towingFuel).toBeGreaterThan(slowTrip.towingFuel);
    expect(fastTrip.towingCost).toBeGreaterThan(slowTrip.towingCost);
    expect(fastTrip.extraFuel / slowTrip.extraFuel).toBeCloseTo((110 / 90) ** 2, 6);
    expect(fast.lowPenaltyPercent).toBeLessThan(fast.penaltyPercent);
    expect(fast.highPenaltyPercent).toBeGreaterThan(fast.penaltyPercent);

    const imperial = {
      unit: "imperial" as const,
      distance: 280,
      baseEfficiency: 22,
      fuelPrice: 3.8,
    };
    const slowImperial = calculateTowingTrip({
      ...imperial,
      penaltyPercent: slow.penaltyPercent,
    })!;
    const fastImperial = calculateTowingTrip({
      ...imperial,
      penaltyPercent: fast.penaltyPercent,
    })!;
    expect(fastImperial.towingFuel).toBeGreaterThan(slowImperial.towingFuel);
  });

  it("moves full-height and higher speed up from the preset, and pop-top at 80 km/h down", () => {
    const preset = calculateTowingTrip({
      unit: "metric",
      distance: 450,
      baseEfficiency: 10.5,
      fuelPrice: 2,
      penaltyPercent: CARAVAN.penaltyPercent,
    })!;
    const taller = calculateTowingTrip({
      unit: "metric",
      distance: 450,
      baseEfficiency: 10.5,
      fuelPrice: 2,
      penaltyPercent: caravanAdjustment("full-height", 110)!.penaltyPercent,
    })!;
    const lower = calculateTowingTrip({
      unit: "metric",
      distance: 450,
      baseEfficiency: 10.5,
      fuelPrice: 2,
      penaltyPercent: caravanAdjustment("pop-top", 80)!.penaltyPercent,
    })!;
    expect(taller.towingFuel).toBeGreaterThan(preset.towingFuel);
    expect(lower.towingFuel).toBeLessThan(preset.towingFuel);
  });

  it("keeps the adjusted full-height estimate inside the published band, away from the low end", () => {
    const price = 2.44;
    const input = {
      unit: "metric" as const,
      distance: 450,
      baseEfficiency: 10.5,
      fuelPrice: price,
    };
    const preset = calculateTowingTrip({ ...input, penaltyPercent: CARAVAN.penaltyPercent })!;
    expect(preset.towingCost).toBeCloseTo(161.41, 2);

    for (const [speed, midCost] of [
      [110, 175.16],
      [90, 156.27],
    ] as const) {
      const adjustment = caravanAdjustment("full-height", speed)!;
      const mid = calculateTowingTrip({ ...input, penaltyPercent: adjustment.penaltyPercent })!;
      const low = calculateTowingTrip({
        ...input,
        penaltyPercent: adjustment.lowPenaltyPercent,
      })!;
      const high = calculateTowingTrip({
        ...input,
        penaltyPercent: adjustment.highPenaltyPercent,
      })!;
      expect(mid.towingCost).toBeCloseTo(midCost, 2);
      expect(mid.towingCost).toBeGreaterThan(low.towingCost);
      expect(mid.towingCost).toBeLessThan(high.towingCost);
      expect(mid.towingCost.toFixed(2)).not.toBe(low.towingCost.toFixed(2));
    }
  });

  it("leaves the central caravan penalty on the preset at 100 km/h with no shape", () => {
    const atReference = caravanAdjustment(null, 100)!;
    expect(atReference.active).toBe(true);
    expect(atReference.penaltyPercent).toBeCloseTo(CARAVAN.penaltyPercent, 8);
    expect(atReference.hasPublishedRange).toBe(true);
    expect(atReference.lowPenaltyPercent).toBeLessThan(CARAVAN.penaltyPercent);
    expect(atReference.highPenaltyPercent).toBeGreaterThan(CARAVAN.penaltyPercent);
  });

  it("does not clamp published presets at the lowest offered speed and pop-top", () => {
    for (const trailer of TRAILER_PENALTIES) {
      const band = towingPublishedBand(trailer.id);
      const adjustment = adjustTowingForShapeAndSpeed({
        presetPenaltyPercent: trailer.penaltyPercent,
        shape: "pop-top",
        speedKmh: 80,
        publishedBand: { lowPercent: band.lowPercent, highPercent: band.highPercent },
      })!;
      expect(adjustment.clampedToUnloaded).toBe(false);
      expect(adjustment.lowPenaltyPercent).toBeGreaterThan(0);
    }
  });

  it("accepts only the speeds named on the page", () => {
    expect(parseTowingSpeedKmh("")).toBeNull();
    expect(parseTowingSpeedKmh("70")).toBeNull();
    expect(parseTowingSpeedKmh("120")).toBeNull();
    expect(parseTowingSpeedKmh("90")).toBe(90);
  });
});

describe("shape and speed assumptions and events", () => {
  it("names the Caravan World ratio, the square-of-speed assumption, and the reference speed", () => {
    const adjustment = caravanAdjustment("full-height", 110)!;
    const text = describeTowingShapeSpeed({
      adjustment,
      trailerId: "caravan",
      trailerLabel: CARAVAN.label,
    }).join(" ");
    expect(text).toContain("15.07");
    expect(text).toContain("14.37");
    expect(text).toContain("square of speed");
    expect(text).toContain("100 km/h is an assumption");
    expect(text).toContain("(110 ÷ 100)²");
    expect(text).not.toMatch(/drag area|square metre/i);
  });

  it("counts seeing the inputs, using shape, and using speed as separate event names", () => {
    const names = towingLabEventNames();
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual([
      TOWING_LAB_EVENTS.seen,
      TOWING_LAB_EVENTS.shapeUsed,
      TOWING_LAB_EVENTS.speedUsed,
    ]);
    const interest = new Set(interestEventNames());
    for (const name of names) {
      expect(name).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
      expect(interest.has(name)).toBe(false);
      expect(name).not.toBe("calculation_performed");
    }
    expect(interestEventNames().filter((name) => name.startsWith("interest_towing_"))).toEqual([
      "interest_towing_shown",
      "interest_towing_yes",
      "interest_towing_own_figure",
      "interest_towing_no",
      "interest_towing_contributed",
    ]);
  });

  it("leaves the towing page title, description, H1, and interest prompt in place", () => {
    const page = readFileSync(
      new URL("../../app/calculators/towing-fuel-cost-calculator/page.tsx", import.meta.url),
      "utf8"
    );
    expect(page).toContain('title: "Towing Fuel Calculator: Caravan & Trailer (AU)"');
    expect(page).toContain(
      "Caravan towing fuel calculator: extra litres and dollars vs unloaded at"
    );
    expect(page).toContain(">Towing Fuel Cost Calculator</h1>");
    expect(page).toContain('heading="Would your own towing figure be more useful?"');
    expect(page).toContain(
      'lede="The trailer options in this calculator are published presets. They are not a measurement of extra fuel use for your own vehicle and trailer."'
    );
  });
});
