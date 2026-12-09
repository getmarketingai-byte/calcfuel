/**
 * Optional shape and speed layer for the towing calculator.
 *
 * The published presets stay the default and the fallback. This layer runs only
 * when a visitor sets a van shape or a towing speed. It does not replace the
 * preset table.
 *
 * Shape uses the Caravan World back-to-back test already cited on the towing
 * page: otherwise-identical 5.95 m vans, full-height 15.07 L/100km and pop-top
 * 14.37 L/100km. The model keeps that ratio on total towing fuel. It does not
 * use an extra drag area.
 *
 * Speed uses the statement already on the towing page and the towing guide:
 * aerodynamic drag rises with the square of speed, and the penalty scales the
 * same way. Extra fuel above the unloaded figure is multiplied by (v / 100)².
 * 100 km/h is an assumption. The preset sources do not name a reference speed.
 */

import { TOWING_SOURCES, TRAILER_PENALTIES } from "./towingTrip";
import { KM_PER_MILE, type UnitSystem } from "../units";

export type TowingTrailerId = (typeof TRAILER_PENALTIES)[number]["id"];

/** Cited Caravan World totals for otherwise-identical 5.95 m Coronet vans. */
export const CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM = 15.07;
export const CARAVAN_WORLD_POP_TOP_L_PER_100KM = 14.37;

export function caravanWorldShapeMeanLPer100km(): number {
  return (CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM + CARAVAN_WORLD_POP_TOP_L_PER_100KM) / 2;
}

export type TowingShapeId = "pop-top" | "full-height";

/**
 * Multiplier on total towing fuel, relative to the average of the two cited vans.
 * The preset sits on that average, so full-height lands above it and pop-top below it,
 * and full-height / pop-top stays 15.07 / 14.37.
 */
export function towingShapeFactor(shape: TowingShapeId): number {
  const mean = caravanWorldShapeMeanLPer100km();
  if (shape === "full-height") return CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM / mean;
  return CARAVAN_WORLD_POP_TOP_L_PER_100KM / mean;
}

/** Assumption. Preset sources do not state this. The towing guide compares 100 km/h with 90 km/h. */
export const TOWING_REFERENCE_SPEED_KMH = 100;

/** Speeds named on the towing calculator page and the caravan fuel article. */
export const TOWING_SPEED_OPTIONS_KMH = [80, 90, 100, 110] as const;

export function towingSpeedFactor(speedKmh: number): number {
  const ratio = speedKmh / TOWING_REFERENCE_SPEED_KMH;
  return ratio * ratio;
}

/**
 * Published penalty bands. Each preset sits inside its band.
 * The heavy-van ends pair the Pajero tow-test ranges as widely as those ranges allow:
 * 21 L/100km with 11 L/100km, and 24 L/100km with 10 L/100km. That pairing is a reading
 * of the two cited ranges, not a penalty interval the test stated.
 */
export const TOWING_PENALTY_BANDS = {
  light: {
    lowPercent: 20,
    highPercent: 30,
    basis:
      "AutoSpeed measured 20–30% more fuel with an empty 6×4 box trailer. The preset is the middle of that range.",
  },
  boat: {
    lowPercent: 20,
    highPercent: 30,
    basis:
      "No published Australian boat-trailer test is cited. The band is the AutoSpeed box-trailer range the boat preset starts from.",
  },
  camper: {
    lowPercent: 30,
    highPercent: 50,
    basis:
      "Austrack Campers puts a caravan at 30–50%. The camper preset sits at the low end of that guidance.",
  },
  caravan: {
    lowPercent: 30,
    highPercent: 50,
    basis:
      "Austrack Campers puts a caravan at 30–50%. The preset is the middle of that guidance.",
  },
  large: {
    lowPercent: (21 / 11 - 1) * 100,
    highPercent: (24 / 10 - 1) * 100,
    basis:
      "Caravan World measured a Pajero at 21–24 L/100km towing a 2,400 kg van, against 10–11 L/100km unhitched. The low end pairs 21 with 11 and the high end pairs 24 with 10. The +100% preset is the round figure for consumption that roughly doubled, which also matches the Outback tow test's description.",
  },
} as const satisfies Record<
  TowingTrailerId,
  { lowPercent: number; highPercent: number; basis: string }
>;

export function towingPublishedBand(id: TowingTrailerId) {
  return TOWING_PENALTY_BANDS[id];
}

/**
 * Event names for the shape-and-speed lab. GA4 property 534354269 has no custom
 * dimensions, so the name is the whole measurement. Parameters are not required.
 */
export const TOWING_LAB_EVENTS = {
  seen: "towing_optional_inputs_seen",
  shapeUsed: "towing_shape_used",
  speedUsed: "towing_speed_used",
} as const;

export function towingLabEventNames(): string[] {
  return [TOWING_LAB_EVENTS.seen, TOWING_LAB_EVENTS.shapeUsed, TOWING_LAB_EVENTS.speedUsed];
}

export function parseTowingShape(value: string): TowingShapeId | null {
  if (value === "pop-top" || value === "full-height") return value;
  return null;
}

export function parseTowingSpeedKmh(value: string): number | null {
  if (value === "") return null;
  const speed = Number(value);
  if (!TOWING_SPEED_OPTIONS_KMH.some((option) => option === speed)) return null;
  return speed;
}

export function towingSpeedOptionLabel(speedKmh: number, unit: UnitSystem): string {
  if (unit === "metric") return `${speedKmh} km/h`;
  const mph = Math.round(speedKmh / KM_PER_MILE);
  return `${mph} mph (${speedKmh} km/h)`;
}

export interface TowingPublishedBandInput {
  lowPercent: number;
  highPercent: number;
}

export interface TowingShapeSpeedInput {
  presetPenaltyPercent: number;
  shape: TowingShapeId | null;
  /** Null leaves the reference speed in place and does not by itself turn the layer on. */
  speedKmh: number | null;
  /** Null for a custom penalty, which has no published band. */
  publishedBand: TowingPublishedBandInput | null;
}

export interface TowingShapeSpeedAdjustment {
  active: boolean;
  presetPenaltyPercent: number;
  shape: TowingShapeId | null;
  speedKmh: number | null;
  shapeFactor: number;
  speedFactor: number;
  penaltyPercent: number;
  lowPenaltyPercent: number;
  highPenaltyPercent: number;
  hasPublishedRange: boolean;
  /** A negative model result was raised so towing use stays at least the unloaded figure. */
  clampedToUnloaded: boolean;
  referenceSpeedKmh: number;
}

/** Penalty percent after speed scales the extra and shape scales total towing fuel. */
export function penaltyAfterShapeAndSpeed(
  basePenaltyPercent: number,
  speedFactor: number,
  shapeFactor: number
): number {
  const towingMultiple = (1 + (basePenaltyPercent / 100) * speedFactor) * shapeFactor;
  return (towingMultiple - 1) * 100;
}

export function adjustTowingForShapeAndSpeed(
  input: TowingShapeSpeedInput
): TowingShapeSpeedAdjustment | null {
  const { presetPenaltyPercent, shape, speedKmh, publishedBand } = input;
  if (!Number.isFinite(presetPenaltyPercent) || presetPenaltyPercent < 0) return null;
  if (speedKmh !== null && (!Number.isFinite(speedKmh) || speedKmh <= 0)) return null;
  if (
    publishedBand &&
    (!Number.isFinite(publishedBand.lowPercent) ||
      !Number.isFinite(publishedBand.highPercent) ||
      publishedBand.lowPercent < 0 ||
      publishedBand.highPercent < publishedBand.lowPercent)
  ) {
    return null;
  }

  const base = {
    presetPenaltyPercent,
    referenceSpeedKmh: TOWING_REFERENCE_SPEED_KMH,
  };

  if (shape === null && speedKmh === null) {
    return {
      ...base,
      active: false,
      shape: null,
      speedKmh: null,
      shapeFactor: 1,
      speedFactor: 1,
      penaltyPercent: presetPenaltyPercent,
      lowPenaltyPercent: presetPenaltyPercent,
      highPenaltyPercent: presetPenaltyPercent,
      hasPublishedRange: false,
      clampedToUnloaded: false,
    };
  }

  const shapeFactor = shape ? towingShapeFactor(shape) : 1;
  const speedFactor = speedKmh === null ? 1 : towingSpeedFactor(speedKmh);
  const rawMid = penaltyAfterShapeAndSpeed(presetPenaltyPercent, speedFactor, shapeFactor);
  const rawLow = publishedBand
    ? penaltyAfterShapeAndSpeed(publishedBand.lowPercent, speedFactor, shapeFactor)
    : rawMid;
  const rawHigh = publishedBand
    ? penaltyAfterShapeAndSpeed(publishedBand.highPercent, speedFactor, shapeFactor)
    : rawMid;
  const clamp = (penalty: number) => Math.max(0, penalty);

  return {
    ...base,
    active: true,
    shape,
    speedKmh,
    shapeFactor,
    speedFactor,
    penaltyPercent: clamp(rawMid),
    lowPenaltyPercent: clamp(rawLow),
    highPenaltyPercent: clamp(rawHigh),
    hasPublishedRange: publishedBand !== null,
    clampedToUnloaded: rawMid < 0 || rawLow < 0 || rawHigh < 0,
  };
}

export function formatTowingPercent(penaltyPercent: number): string {
  const rounded = Math.round(penaltyPercent * 10) / 10;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
  return rounded.toFixed(1);
}

function formatDecimal(value: number, places: number): string {
  const factor = 10 ** places;
  const rounded = Math.round(value * factor) / factor;
  return rounded.toFixed(places).replace(/\.?0+$/, "");
}

export function describeTowingShapeSpeed(args: {
  adjustment: TowingShapeSpeedAdjustment;
  trailerId: TowingTrailerId | "custom";
  trailerLabel: string;
}): string[] {
  const { adjustment, trailerId, trailerLabel } = args;
  const lines: string[] = [];
  const preset = formatTowingPercent(adjustment.presetPenaltyPercent);
  const full = CARAVAN_WORLD_FULL_HEIGHT_L_PER_100KM;
  const pop = CARAVAN_WORLD_POP_TOP_L_PER_100KM;
  const mean = formatDecimal(caravanWorldShapeMeanLPer100km(), 2);
  const shapeSource = `${TOWING_SOURCES.cwPopTop.name} (${TOWING_SOURCES.cwPopTop.date})`;

  lines.push(
    `Anchor: the ${trailerLabel} preset of +${preset}%. Clear shape and speed to use that preset on its own.`
  );

  if (adjustment.shape === null) {
    lines.push(
      `Shape is left on the preset. ${shapeSource} measured otherwise-identical 5.95 m vans at ${full} L/100km full-height and ${pop} L/100km pop-top, about 5% apart, so this preset covers both.`
    );
  } else {
    const chosenLitres = adjustment.shape === "full-height" ? full : pop;
    const chosenName = adjustment.shape === "full-height" ? "Full-height" : "Pop-top";
    lines.push(
      `${chosenName} multiplies total towing fuel by ${chosenLitres} / ${mean}. ${shapeSource} measured ${full} L/100km full-height and ${pop} L/100km pop-top on otherwise-identical 5.95 m vans. ${mean} is their average, which is where the preset sits. Full-height towing fuel stays ${full} / ${pop} times pop-top towing fuel, about 5%. The 0.7 L/100km gap is that test's tow vehicle; other vehicles keep the ratio.`
    );
    if (trailerId !== "caravan") {
      lines.push(
        `That pair was measured on caravans. The same ratio is applied to this ${trailerLabel}.`
      );
    }
  }

  if (adjustment.speedKmh === null) {
    lines.push(
      `Speed is left at the ${adjustment.referenceSpeedKmh} km/h reference, so the extra fuel is not rescaled. ${adjustment.referenceSpeedKmh} km/h is an assumption: the preset sources do not state a reference speed. It is the highway figure this site compares with 90 km/h.`
    );
  } else {
    lines.push(
      `Extra fuel above the unloaded figure is multiplied by (${adjustment.speedKmh} ÷ ${adjustment.referenceSpeedKmh})² = ${formatDecimal(adjustment.speedFactor, 2)}. This site states that aerodynamic drag rises with the square of speed, and the towing guide says the penalty scales the same way. RACV notes that dropping from 110 km/h to 90 km/h can save several L/100km and gives no percentage.`
    );
    lines.push(
      `${adjustment.referenceSpeedKmh} km/h is an assumption: the preset sources do not name a reference speed. The whole extra is scaled, because those sources do not split rolling resistance from drag.`
    );
  }

  if (adjustment.hasPublishedRange && trailerId !== "custom") {
    const band = towingPublishedBand(trailerId);
    lines.push(
      `Range: published guidance of +${formatTowingPercent(band.lowPercent)}% to +${formatTowingPercent(band.highPercent)}% before shape and speed. ${band.basis} Both ends then take the same shape and speed factors.`
    );
  } else if (adjustment.active) {
    lines.push(
      "A custom penalty has no published low and high, so this adjusted figure has no sourced range."
    );
  }

  if (adjustment.clampedToUnloaded) {
    lines.push("The adjusted figure was kept at or above the unloaded fuel use.");
  }

  return lines;
}
