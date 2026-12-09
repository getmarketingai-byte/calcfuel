/**
 * Server-rendered week-to-week chart.
 *
 * Each contiguous run of transcribed weeks is its own polyline. A missing week
 * is a blank band with no stroke across it, so the line cannot be read as a
 * continuous series.
 */

import {
  timelineGaps,
  timelineSegments,
  type TranscribedFuelWeek,
} from "@/lib/fuel-price-timeline";
import { parseIsoDateUtc } from "@/lib/fuel-price-cadence";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function axisDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

interface FuelPriceTimelineProps {
  weeks: readonly TranscribedFuelWeek[];
}

export default function FuelPriceTimeline({ weeks }: FuelPriceTimelineProps) {
  if (weeks.length === 0) return null;

  const width = 640;
  const height = 320;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 72;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const t0 = parseIsoDateUtc(weeks[0].pricesTo);
  const t1 = parseIsoDateUtc(weeks[weeks.length - 1].pricesTo);
  const span = Math.max(1, t1 - t0);
  const xOf = (iso: string) => padL + ((parseIsoDateUtc(iso) - t0) / span) * plotW;

  const values = weeks.flatMap((week) => [week.petrolCpl, week.dieselCpl]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = 20;
  const yLo = Math.floor((min - 5) / step) * step;
  const yHi = Math.ceil((max + 5) / step) * step;
  const yOf = (value: number) => padT + ((yHi - value) / (yHi - yLo)) * plotH;
  const ticks: number[] = [];
  for (let value = yLo; value <= yHi; value += step) ticks.push(value);

  const segments = timelineSegments(weeks);
  const gaps = timelineGaps(weeks);
  const latest = weeks[weeks.length - 1];
  const gapText =
    gaps.length === 0
      ? "No missing weeks in this range."
      : gaps
          .map(
            (gap) =>
              `The line breaks between ${gap.after.pricesToLabel} and ${gap.before.pricesToLabel} (${gap.days} days, not transcribed).`,
          )
          .join(" ");

  const description = `Five-city average unleaded and diesel in cents per litre for each ACCC week transcribed on this site, from ${weeks[0].pricesToLabel} to ${latest.pricesToLabel}. ${gapText} Latest transcribed week: unleaded ${latest.petrolCpl.toFixed(1)} cpl, diesel ${latest.dieselCpl.toFixed(1)} cpl. The vertical axis starts at ${yLo} cpl, not zero. Source: ACCC.`;

  const points = (pick: (week: TranscribedFuelWeek) => number, segment: readonly TranscribedFuelWeek[]) =>
    segment.map((week) => `${xOf(week.pricesTo).toFixed(1)},${yOf(pick(week)).toFixed(1)}`).join(" ");

  return (
    <figure className="my-6 not-prose">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          role="img"
          aria-labelledby="accc-week-timeline-title accc-week-timeline-desc"
          className="min-w-[36rem] text-gray-700 dark:text-gray-200"
        >
          <title id="accc-week-timeline-title">
            Five-city unleaded and diesel, week by week, transcribed weeks only
          </title>
          <desc id="accc-week-timeline-desc">{description}</desc>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={yOf(tick)}
                y2={yOf(tick)}
                className="stroke-gray-200 dark:stroke-gray-700"
                strokeWidth="1"
              />
              <text x={padL - 8} y={yOf(tick) + 4} textAnchor="end" fontSize="11" fill="currentColor">
                {tick}
              </text>
            </g>
          ))}
          {gaps.map((gap) => {
            const x1 = xOf(gap.after.pricesTo);
            const x2 = xOf(gap.before.pricesTo);
            const bandX = x1 + 10;
            const bandW = Math.max(0, x2 - x1 - 20);
            const showLabel = bandW >= 96;
            return (
              <g key={`${gap.after.pricesTo}-${gap.before.pricesTo}`}>
                <rect
                  x={bandX}
                  y={padT}
                  width={bandW}
                  height={plotH}
                  className="fill-gray-200/80 dark:fill-gray-700/50"
                />
                {showLabel ? (
                  <text
                    x={bandX + bandW / 2}
                    y={padT + plotH / 2}
                    textAnchor="middle"
                    fontSize="11"
                    fill="currentColor"
                  >
                    not transcribed
                  </text>
                ) : null}
              </g>
            );
          })}
          {segments.map((segment) => (
            <polyline
              key={`petrol-${segment[0].pricesTo}`}
              points={points((week) => week.petrolCpl, segment)}
              fill="none"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-sky-700 dark:stroke-sky-400"
            />
          ))}
          {segments.map((segment) => (
            <polyline
              key={`diesel-${segment[0].pricesTo}`}
              points={points((week) => week.dieselCpl, segment)}
              fill="none"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-orange-700 dark:stroke-orange-400"
            />
          ))}
          {weeks.map((week) => (
            <g key={week.pricesTo}>
              <circle cx={xOf(week.pricesTo)} cy={yOf(week.petrolCpl)} r="3.5" className="fill-sky-700 dark:fill-sky-400">
                <title>{`${week.pricesToLabel}: unleaded ${week.petrolCpl.toFixed(1)} cpl`}</title>
              </circle>
              <circle cx={xOf(week.pricesTo)} cy={yOf(week.dieselCpl)} r="3.5" className="fill-orange-700 dark:fill-orange-400">
                <title>{`${week.pricesToLabel}: diesel ${week.dieselCpl.toFixed(1)} cpl`}</title>
              </circle>
              <text
                x={xOf(week.pricesTo)}
                y={padT + plotH + 8}
                textAnchor="end"
                fontSize="11"
                fill="currentColor"
                transform={`rotate(-90 ${xOf(week.pricesTo).toFixed(1)} ${padT + plotH + 8})`}
              >
                {axisDate(week.pricesTo)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-700 dark:text-gray-300">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-4 rounded-sm bg-sky-700 dark:bg-sky-400" />
          Unleaded, five cities
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-4 rounded-sm bg-orange-700 dark:bg-orange-400" />
          Diesel, five cities
        </span>
        <span>Cents per litre. Axis starts at {yLo}, not zero. Source: ACCC.</span>
        <span>
          {gaps.length === 0
            ? "Every week in this range was transcribed."
            : `Blank bands are ${gaps.map((gap) => `${gap.days} days`).join(" and ")} with no saved report. The line is not joined across them.`}
        </span>
      </figcaption>
    </figure>
  );
}
