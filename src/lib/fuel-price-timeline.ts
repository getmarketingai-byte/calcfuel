/**
 * Week-to-week ACCC five-city prices this site has actually transcribed.
 *
 * `src/lib/fuel-prices.ts` stores only the latest snapshot. Earlier weeks below
 * are copied from commits of that file, one row per published report that was
 * saved. Weeks that were never committed are absent on purpose. Do not
 * interpolate them.
 *
 * The live snapshot is merged in at read time, so a price refresh still appears
 * on the chart before this archive is updated. When you replace the live
 * snapshot, copy the outgoing week into TRANSCRIBED_FUEL_WEEKS first — see
 * docs/accc-price-refresh.md. Otherwise the week you just overwrote survives
 * only if it was already archived.
 */

import {
  FIVE_CITY_AVERAGE,
  REGIONAL_AVERAGE,
  SOURCE_REPORT,
} from "./fuel-prices";
import { parseIsoDateUtc } from "./fuel-price-cadence";

export interface TranscribedFuelWeek {
  reportDate: string;
  reportDateLabel: string;
  /** The day the ACCC says the prices run to. The chart uses this, not the publication date. */
  pricesTo: string;
  pricesToLabel: string;
  edition: string;
  url: string;
  /** Five-city average unleaded, cents per litre, as published. */
  petrolCpl: number;
  /** Five-city average diesel, cents per litre, as published. */
  dieselCpl: number;
  regionalPetrolCpl: number;
  regionalDieselCpl: number;
}

/**
 * Join two successive transcribed weeks only when their price dates are this
 * close. A normal ACCC step is 7 days. Anything longer is at least one missing
 * report, and the line must break.
 */
export const MAX_JOIN_DAYS = 10;

const MS_PER_DAY = 86_400_000;

/**
 * Archived transcriptions, oldest first. Figures are the five-city and regional
 * aggregates from that week's `fuel-prices.ts`, not recomputed here.
 */
export const TRANSCRIBED_FUEL_WEEKS: readonly TranscribedFuelWeek[] = [
  {
    reportDate: "2026-08-21",
    reportDateLabel: "Friday 21 August 2026",
    pricesTo: "2026-08-19",
    pricesToLabel: "19 August 2026",
    edition: "twenty-fourth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-21-august-2026.pdf",
    petrolCpl: 200.7,
    dieselCpl: 243.9,
    regionalPetrolCpl: 208.7,
    regionalDieselCpl: 250.3,
  },
  {
    reportDate: "2026-09-18",
    reportDateLabel: "Friday 18 September 2026",
    pricesTo: "2026-09-16",
    pricesToLabel: "16 September 2026",
    edition: "twenty-eighth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-18-september-2026.pdf",
    petrolCpl: 224.2,
    dieselCpl: 267.9,
    regionalPetrolCpl: 228.6,
    regionalDieselCpl: 270.9,
  },
  {
    reportDate: "2026-09-24",
    reportDateLabel: "Thursday 24 September 2026",
    pricesTo: "2026-09-23",
    pricesToLabel: "23 September 2026",
    edition: "twenty-ninth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-24-september-2026.pdf",
    petrolCpl: 237.1,
    dieselCpl: 286.8,
    regionalPetrolCpl: 242.7,
    regionalDieselCpl: 288.9,
  },
  {
    reportDate: "2026-10-02",
    reportDateLabel: "Friday 2 October 2026",
    pricesTo: "2026-09-30",
    pricesToLabel: "30 September 2026",
    edition: "thirtieth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-2-october-2026.pdf",
    petrolCpl: 236.0,
    dieselCpl: 283.3,
    regionalPetrolCpl: 243.3,
    regionalDieselCpl: 287.5,
  },
  {
    reportDate: "2026-11-13",
    reportDateLabel: "Friday 13 November 2026",
    pricesTo: "2026-11-11",
    pricesToLabel: "11 November 2026",
    edition: "thirty-sixth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-13-november-2026.pdf",
    petrolCpl: 219.2,
    dieselCpl: 266.4,
    regionalPetrolCpl: 236.9,
    regionalDieselCpl: 276.0,
  },
  {
    reportDate: "2026-11-20",
    reportDateLabel: "Friday 20 November 2026",
    pricesTo: "2026-11-18",
    pricesToLabel: "18 November 2026",
    edition: "thirty-seventh weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-20-november-2026.pdf",
    petrolCpl: 207.8,
    dieselCpl: 258.3,
    regionalPetrolCpl: 227.5,
    regionalDieselCpl: 269.2,
  },
  {
    reportDate: "2026-11-27",
    reportDateLabel: "Friday 27 November 2026",
    pricesTo: "2026-11-25",
    pricesToLabel: "25 November 2026",
    edition: "thirty-eighth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-27-november-2026.pdf",
    petrolCpl: 199.5,
    dieselCpl: 252.1,
    regionalPetrolCpl: 218.8,
    regionalDieselCpl: 262.9,
  },
  {
    reportDate: "2026-12-04",
    reportDateLabel: "Friday 4 December 2026",
    pricesTo: "2026-12-02",
    pricesToLabel: "2 December 2026",
    edition: "thirty-ninth weekly report",
    url: "https://www.accc.gov.au/system/files/weekly-fuel-price-monitoring-report-4-december-2026.pdf",
    petrolCpl: 189.4,
    dieselCpl: 244.0,
    regionalPetrolCpl: 209.1,
    regionalDieselCpl: 254.9,
  },
];

export function daysBetween(earlierIso: string, laterIso: string): number {
  return Math.round((parseIsoDateUtc(laterIso) - parseIsoDateUtc(earlierIso)) / MS_PER_DAY);
}

export function liveFuelWeek(): TranscribedFuelWeek {
  return {
    reportDate: SOURCE_REPORT.reportDate,
    reportDateLabel: SOURCE_REPORT.reportDateLabel,
    pricesTo: SOURCE_REPORT.pricesTo,
    pricesToLabel: SOURCE_REPORT.pricesToLabel,
    edition: SOURCE_REPORT.edition,
    url: SOURCE_REPORT.url,
    petrolCpl: FIVE_CITY_AVERAGE.petrol,
    dieselCpl: FIVE_CITY_AVERAGE.diesel,
    regionalPetrolCpl: REGIONAL_AVERAGE.petrol,
    regionalDieselCpl: REGIONAL_AVERAGE.diesel,
  };
}

/** Replace a matching report date with the live row, or append a newer week. Never invent a gap-filler. */
export function mergeLiveWeek(
  weeks: readonly TranscribedFuelWeek[],
  live: TranscribedFuelWeek = liveFuelWeek(),
): TranscribedFuelWeek[] {
  const next = weeks.map((week) => ({ ...week }));
  const index = next.findIndex((week) => week.reportDate === live.reportDate);
  if (index >= 0) next[index] = { ...live };
  else next.push({ ...live });
  next.sort((a, b) => (a.pricesTo < b.pricesTo ? -1 : a.pricesTo > b.pricesTo ? 1 : 0));
  return next;
}

export function publishedFuelWeeks(): TranscribedFuelWeek[] {
  return mergeLiveWeek(TRANSCRIBED_FUEL_WEEKS);
}

/** Contiguous runs. A run of one week is drawn as a point, not joined to a later week across a gap. */
export function timelineSegments(
  weeks: readonly TranscribedFuelWeek[],
  maxJoinDays: number = MAX_JOIN_DAYS,
): TranscribedFuelWeek[][] {
  if (weeks.length === 0) return [];
  const segments: TranscribedFuelWeek[][] = [[weeks[0]]];
  for (let i = 1; i < weeks.length; i++) {
    const gap = daysBetween(weeks[i - 1].pricesTo, weeks[i].pricesTo);
    if (gap > maxJoinDays) segments.push([weeks[i]]);
    else segments[segments.length - 1].push(weeks[i]);
  }
  return segments;
}

export interface TimelineGap {
  after: TranscribedFuelWeek;
  before: TranscribedFuelWeek;
  days: number;
}

export function timelineGaps(
  weeks: readonly TranscribedFuelWeek[],
  maxJoinDays: number = MAX_JOIN_DAYS,
): TimelineGap[] {
  const gaps: TimelineGap[] = [];
  for (let i = 1; i < weeks.length; i++) {
    const days = daysBetween(weeks[i - 1].pricesTo, weeks[i].pricesTo);
    if (days > maxJoinDays) {
      gaps.push({ after: weeks[i - 1], before: weeks[i], days });
    }
  }
  return gaps;
}
