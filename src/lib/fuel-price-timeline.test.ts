import { describe, expect, it } from "vitest";
import { FIVE_CITY_AVERAGE, REGIONAL_AVERAGE, SOURCE_REPORT } from "./fuel-prices";
import {
  MAX_JOIN_DAYS,
  TRANSCRIBED_FUEL_WEEKS,
  daysBetween,
  liveFuelWeek,
  mergeLiveWeek,
  publishedFuelWeeks,
  timelineGaps,
  timelineSegments,
  type TranscribedFuelWeek,
} from "./fuel-price-timeline";

const REPORT_DATES = [
  "2026-08-21",
  "2026-09-18",
  "2026-09-24",
  "2026-10-02",
  "2026-11-13",
  "2026-11-20",
  "2026-11-27",
  "2026-12-04",
];

describe("ACCC transcribed weeks", () => {
  it("keeps only the reports that were committed, in price-date order", () => {
    expect(TRANSCRIBED_FUEL_WEEKS.map((week) => week.reportDate)).toEqual(REPORT_DATES);
    const priceDates = TRANSCRIBED_FUEL_WEEKS.map((week) => week.pricesTo);
    expect([...priceDates].sort()).toEqual(priceDates);
    expect(new Set(priceDates).size).toBe(priceDates.length);
  });

  it("transcribes the five-city and regional aggregates that were saved", () => {
    expect(
      TRANSCRIBED_FUEL_WEEKS.map((week) => [
        week.pricesTo,
        week.petrolCpl,
        week.dieselCpl,
        week.regionalPetrolCpl,
        week.regionalDieselCpl,
      ]),
    ).toEqual([
      ["2026-08-19", 200.7, 243.9, 208.7, 250.3],
      ["2026-09-16", 224.2, 267.9, 228.6, 270.9],
      ["2026-09-23", 237.1, 286.8, 242.7, 288.9],
      ["2026-09-30", 236.0, 283.3, 243.3, 287.5],
      ["2026-11-11", 219.2, 266.4, 236.9, 276.0],
      ["2026-11-18", 207.8, 258.3, 227.5, 269.2],
      ["2026-11-25", 199.5, 252.1, 218.8, 262.9],
      ["2026-12-02", 189.4, 244.0, 209.1, 254.9],
    ]);
  });

  it("credits an ACCC PDF for every archived week", () => {
    for (const week of TRANSCRIBED_FUEL_WEEKS) {
      expect(week.url).toMatch(
        /^https:\/\/www\.accc\.gov\.au\/system\/files\/weekly-fuel-price-monitoring-report-/,
      );
      expect(week.edition.length).toBeGreaterThan(0);
      expect(week.pricesTo < week.reportDate || week.pricesTo === week.reportDate).toBe(true);
    }
  });

  it("does not invent a week inside either uncommitted stretch", () => {
    const open = [
      ["2026-08-19", "2026-09-16"],
      ["2026-09-30", "2026-11-11"],
    ] as const;
    for (const week of publishedFuelWeeks()) {
      for (const [after, before] of open) {
        expect(week.pricesTo > after && week.pricesTo < before).toBe(false);
      }
    }
  });

  it("reads the latest week from the live snapshot", () => {
    const weeks = publishedFuelWeeks();
    const latest = weeks[weeks.length - 1];
    expect(latest).toEqual(liveFuelWeek());
    expect(latest.reportDate).toBe(SOURCE_REPORT.reportDate);
    expect(latest.petrolCpl).toBe(FIVE_CITY_AVERAGE.petrol);
    expect(latest.dieselCpl).toBe(FIVE_CITY_AVERAGE.diesel);
    expect(latest.regionalPetrolCpl).toBe(REGIONAL_AVERAGE.petrol);
    expect(latest.regionalDieselCpl).toBe(REGIONAL_AVERAGE.diesel);
    expect(weeks).toHaveLength(TRANSCRIBED_FUEL_WEEKS.length);
  });
});

describe("timeline gaps", () => {
  it("joins a weekly step and breaks when a report is missing", () => {
    expect(MAX_JOIN_DAYS).toBe(10);
    expect(daysBetween("2026-09-16", "2026-09-23")).toBe(7);
    expect(daysBetween("2026-09-23", "2026-09-30")).toBe(7);
    expect(daysBetween("2026-08-19", "2026-09-16")).toBe(28);
    expect(daysBetween("2026-09-30", "2026-11-11")).toBe(42);
    expect(daysBetween("2026-12-02", "2026-12-12")).toBe(10);
    expect(daysBetween("2026-12-02", "2026-12-13")).toBe(11);
  });

  it("plots three separate runs and does not bridge the blank weeks", () => {
    const weeks = publishedFuelWeeks();
    expect(timelineSegments(weeks).map((segment) => segment.map((week) => week.reportDate))).toEqual([
      ["2026-08-21"],
      ["2026-09-18", "2026-09-24", "2026-10-02"],
      ["2026-11-13", "2026-11-20", "2026-11-27", "2026-12-04"],
    ]);
    expect(timelineGaps(weeks).map((gap) => [gap.after.pricesTo, gap.before.pricesTo, gap.days])).toEqual([
      ["2026-08-19", "2026-09-16", 28],
      ["2026-09-30", "2026-11-11", 42],
    ]);
  });

  it("appends a newer live week without dropping archived weeks", () => {
    const newer: TranscribedFuelWeek = {
      ...liveFuelWeek(),
      reportDate: "2026-12-11",
      reportDateLabel: "Friday 11 December 2026",
      pricesTo: "2026-12-09",
      pricesToLabel: "9 December 2026",
      edition: "fortieth weekly report",
      petrolCpl: 188.0,
      dieselCpl: 242.0,
    };
    const merged = mergeLiveWeek(TRANSCRIBED_FUEL_WEEKS, newer);
    expect(merged.map((week) => week.reportDate)).toEqual([...REPORT_DATES, "2026-12-11"]);
    expect(merged.find((week) => week.reportDate === "2026-12-04")?.petrolCpl).toBe(189.4);
    const last = timelineSegments(merged).at(-1) ?? [];
    expect(last.map((week) => week.reportDate)).toEqual([
      "2026-11-13",
      "2026-11-20",
      "2026-11-27",
      "2026-12-04",
      "2026-12-11",
    ]);
  });

  it("leaves a gap when the next live week skips a report", () => {
    const skipped: TranscribedFuelWeek = {
      ...liveFuelWeek(),
      reportDate: "2026-12-18",
      pricesTo: "2026-12-16",
      pricesToLabel: "16 December 2026",
      reportDateLabel: "Friday 18 December 2026",
    };
    const segments = timelineSegments(mergeLiveWeek(TRANSCRIBED_FUEL_WEEKS, skipped));
    const last = segments.at(-1) ?? [];
    expect(last.map((week) => week.reportDate)).toEqual(["2026-12-18"]);
    expect(segments).toHaveLength(4);
  });

  it("prefers the live figures when the report date is already archived", () => {
    const stale = TRANSCRIBED_FUEL_WEEKS.map((week) =>
      week.reportDate === SOURCE_REPORT.reportDate ? { ...week, petrolCpl: 1 } : week,
    );
    const merged = mergeLiveWeek(stale);
    expect(merged.find((week) => week.reportDate === SOURCE_REPORT.reportDate)?.petrolCpl).toBe(
      FIVE_CITY_AVERAGE.petrol,
    );
  });
});
