"use client";

import { DEFAULT_DIESEL_INPUT } from "@/lib/fuel-prices";

import { useEffect, useRef, useState } from "react";
import {
  CalculatorLifecycle,
  CalculatorShell,
  Disclaimer,
  InputGroup,
  Methodology,
  ResultCard,
  ResultGrid,
  SelectGroup,
  UnitToggle,
} from "@/components/calc";
import {
  calculateTowingTrip,
  TRAILER_PENALTIES,
  type TowingTripResult,
} from "@/domain/models/towingTrip";
import {
  adjustTowingForShapeAndSpeed,
  describeTowingShapeSpeed,
  formatTowingPercent,
  parseTowingShape,
  parseTowingSpeedKmh,
  TOWING_LAB_EVENTS,
  TOWING_SPEED_OPTIONS_KMH,
  towingPublishedBand,
  towingSpeedOptionLabel,
  type TowingShapeSpeedAdjustment,
  type TowingTrailerId,
} from "@/domain/models/towingShapeSpeed";
import type { UnitSystem } from "@/domain/units";
import { usePersistedUnit } from "@/hooks/usePersistedUnit";
import { trackCalculation, trackEvent } from "@/lib/analytics";

const DEFAULTS = {
  metric: { distance: "450", baseEfficiency: "10.5", fuelPrice: DEFAULT_DIESEL_INPUT },
  imperial: { distance: "280", baseEfficiency: "22", fuelPrice: "3.80" },
};

interface ShapeSpeedRange {
  low: TowingTripResult;
  high: TowingTripResult;
  adjustment: TowingShapeSpeedAdjustment;
  trailerId: TowingTrailerId | "custom";
  trailerLabel: string;
}

function moneyRange(low: number, high: number): string {
  const lo = Math.floor(low + 1e-6);
  const hi = Math.ceil(high - 1e-6);
  if (hi <= lo) return `about $${Math.round(low)}`;
  return `$${lo}–$${hi}`;
}

function amountRange(low: number, high: number, unit: string): string {
  const lo = Math.floor(low * 10 + 1e-6) / 10;
  const hi = Math.ceil(high * 10 - 1e-6) / 10;
  if (hi <= lo) return `about ${Math.round(low)} ${unit}`;
  return `${lo.toFixed(1)}–${hi.toFixed(1)} ${unit}`;
}

function ShapeSpeedResult({
  result,
  range,
  fuelUnit,
  unit,
}: {
  result: TowingTripResult;
  range: ShapeSpeedRange;
  fuelUnit: string;
  unit: UnitSystem;
}) {
  const { adjustment } = range;
  const assumptions = describeTowingShapeSpeed({
    adjustment,
    trailerId: range.trailerId,
    trailerLabel: range.trailerLabel,
  });
  const sourcedRange = adjustment.hasPublishedRange;

  return (
    <div className="space-y-4">
      <ResultGrid columns={2}>
        <ResultCard
          label="Without towing"
          value={`$${result.normalCost.toFixed(2)}`}
          hint={`${result.normalFuel.toFixed(1)} ${fuelUnit}`}
          tone="info"
        />
        <ResultCard
          label={sourcedRange ? "With towing (range)" : "With towing (adjusted)"}
          value={
            sourcedRange
              ? moneyRange(range.low.towingCost, range.high.towingCost)
              : `about $${Math.round(result.towingCost)}`
          }
          hint={
            sourcedRange
              ? amountRange(range.low.towingFuel, range.high.towingFuel, fuelUnit)
              : `about ${Math.round(result.towingFuel)} ${fuelUnit}`
          }
          tone="primary"
        />
      </ResultGrid>
      <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-gray-700 dark:text-gray-300">
        {sourcedRange ? (
          <p>
            Towing adds {moneyRange(range.low.extraCost, range.high.extraCost)} (
            {amountRange(range.low.extraFuel, range.high.extraFuel, fuelUnit)}). That is +
            {formatTowingPercent(adjustment.lowPenaltyPercent)}% to +
            {formatTowingPercent(adjustment.highPenaltyPercent)}% more fuel than unloaded
            {unit === "metric" ? (
              <>
                , about{" "}
                {amountRange(
                  range.low.effectiveLPer100km,
                  range.high.effectiveLPer100km,
                  "L/100km"
                )}{" "}
                while towing
              </>
            ) : null}
            .
          </p>
        ) : (
          <p>
            About ${Math.round(result.extraCost)} extra ({Math.round(result.extraFuel)} {fuelUnit}), +
            {formatTowingPercent(adjustment.penaltyPercent)}% after shape and speed
            {unit === "metric" ? (
              <>
                . About {result.effectiveLPer100km.toFixed(0)} L/100km while towing
              </>
            ) : null}
            .
          </p>
        )}
      </div>
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 p-4 text-sm text-gray-700 dark:text-gray-300">
        <p className="font-semibold text-gray-900 dark:text-white">Assumptions</p>
        <ul className="mt-2 list-disc space-y-2 pl-5 leading-relaxed">
          {assumptions.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function TowingFuelCalc() {
  const [unit, setUnit] = usePersistedUnit("metric");
  const [distance, setDistance] = useState(DEFAULTS.metric.distance);
  const [baseEfficiency, setBaseEfficiency] = useState(DEFAULTS.metric.baseEfficiency);
  const [fuelPrice, setFuelPrice] = useState(DEFAULTS.metric.fuelPrice);
  const [trailerIdx, setTrailerIdx] = useState(3);
  const [customPenalty, setCustomPenalty] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [shapeValue, setShapeValue] = useState("");
  const [speedValue, setSpeedValue] = useState("");
  const [result, setResult] = useState<TowingTripResult | null>(null);
  const [range, setRange] = useState<ShapeSpeedRange | null>(null);
  const [error, setError] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optionalRef = useRef<HTMLFieldSetElement | null>(null);
  const seenSent = useRef(false);
  const shapeUsedSent = useRef(false);
  const speedUsedSent = useRef(false);

  const switchUnit = (next: UnitSystem) => {
    if (next === unit) return;
    setUnit(next);
    const d = DEFAULTS[next];
    setDistance(d.distance);
    setBaseEfficiency(d.baseEfficiency);
    setFuelPrice(d.fuelPrice);
  };

  useEffect(() => {
    const el = optionalRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      if (!seenSent.current) {
        seenSent.current = true;
        trackEvent(TOWING_LAB_EVENTS.seen);
      }
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || seenSent.current) return;
        seenSent.current = true;
        trackEvent(TOWING_LAB_EVENTS.seen);
        observer.disconnect();
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const noteOptionalInputsSeen = () => {
    if (seenSent.current) return;
    seenSent.current = true;
    trackEvent(TOWING_LAB_EVENTS.seen);
  };

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const d = parseFloat(distance);
      const e = parseFloat(baseEfficiency);
      const p = parseFloat(fuelPrice);
      const trailer = TRAILER_PENALTIES[trailerIdx];
      const penalty = useCustom ? parseFloat(customPenalty) : trailer.penaltyPercent;

      if (useCustom && (isNaN(penalty) || penalty < 0 || penalty > 200)) {
        setError("Custom penalty must be between 0 and 200%.");
        setResult(null);
        setRange(null);
        return;
      }

      if (![d, e, p].every(Number.isFinite) || d <= 0 || e <= 0 || p < 0) {
        setError("");
        setResult(null);
        setRange(null);
        return;
      }

      const shape = parseTowingShape(shapeValue);
      const speedKmh = parseTowingSpeedKmh(speedValue);
      const band = useCustom ? null : towingPublishedBand(trailer.id);
      const adjustment = adjustTowingForShapeAndSpeed({
        presetPenaltyPercent: penalty,
        shape,
        speedKmh,
        publishedBand: band
          ? { lowPercent: band.lowPercent, highPercent: band.highPercent }
          : null,
      });

      if (!adjustment) {
        setError("Shape and speed could not be applied to that penalty.");
        setResult(null);
        setRange(null);
        return;
      }

      const trip = calculateTowingTrip({
        unit,
        distance: d,
        baseEfficiency: e,
        fuelPrice: p,
        penaltyPercent: adjustment.penaltyPercent,
      });

      if (!trip) {
        setError("");
        setResult(null);
        setRange(null);
        return;
      }

      if (adjustment.active) {
        const lowTrip = calculateTowingTrip({
          unit,
          distance: d,
          baseEfficiency: e,
          fuelPrice: p,
          penaltyPercent: adjustment.lowPenaltyPercent,
        });
        const highTrip = calculateTowingTrip({
          unit,
          distance: d,
          baseEfficiency: e,
          fuelPrice: p,
          penaltyPercent: adjustment.highPenaltyPercent,
        });
        if (!lowTrip || !highTrip) {
          setError("Shape and speed could not be applied to that penalty.");
          setResult(null);
          setRange(null);
          return;
        }
        setRange({
          low: lowTrip,
          high: highTrip,
          adjustment,
          trailerId: useCustom ? "custom" : trailer.id,
          trailerLabel: useCustom ? "custom penalty" : trailer.label,
        });
      } else {
        setRange(null);
      }

      setError("");
      setResult(trip);
      trackCalculation("towing_fuel_cost", {
        unit,
        distance: d,
        base_efficiency: e,
        fuel_price: p,
        penalty_pct: adjustment.penaltyPercent,
        towing_cost: parseFloat(trip.towingCost.toFixed(2)),
      });
    }, 150);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [
    distance,
    baseEfficiency,
    fuelPrice,
    trailerIdx,
    customPenalty,
    useCustom,
    unit,
    shapeValue,
    speedValue,
  ]);

  const fuelUnit = unit === "metric" ? "L" : "gal";

  return (
    <>
    <CalculatorLifecycle
      calculatorId="towing_fuel_cost"
      category="towing"
      hasResult={!!result}
      unitSystem={unit}
    />
    <CalculatorShell
      title="Towing Fuel Cost"
      description="See how much extra fuel a trailer or caravan adds to a trip — and what that costs."
      toolbar={
        <UnitToggle
          value={unit}
          onChange={switchUnit}
          metricLabel="km / L/100km"
          imperialLabel="Miles / MPG"
        />
      }
      results={
        result ? (
          range ? (
            <ShapeSpeedResult result={result} range={range} fuelUnit={fuelUnit} unit={unit} />
          ) : (
          <div className="space-y-4">
            <ResultGrid columns={2}>
              <ResultCard
                label="Without towing"
                value={`$${result.normalCost.toFixed(2)}`}
                hint={`${result.normalFuel.toFixed(1)} ${fuelUnit}`}
                tone="info"
              />
              <ResultCard
                label="With towing"
                value={`$${result.towingCost.toFixed(2)}`}
                hint={`${result.towingFuel.toFixed(1)} ${fuelUnit}`}
                tone="primary"
              />
            </ResultGrid>
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-gray-700 dark:text-gray-300">
              Towing adds{" "}
              <strong className="text-red-600 dark:text-red-400">${result.extraCost.toFixed(2)}</strong> (
              {result.extraFuel.toFixed(1)} {fuelUnit}) — a{" "}
              <strong>{result.penaltyPercent}% fuel penalty</strong>
              {unit === "metric" ? (
                <>
                  . Effective use while towing:{" "}
                  <strong>{result.effectiveLPer100km.toFixed(1)} L/100km</strong>
                </>
              ) : null}
              .
            </div>
          </div>
          )
        ) : error ? (
          <p className="text-red-500 text-sm" role="alert">
            {error}
          </p>
        ) : (
          <p className="text-sm text-gray-700 dark:text-gray-300">
            Enter distance, unloaded economy, and fuel price to compare towing cost.
          </p>
        )
      }
      footer={
        <div className="space-y-4">
          <Methodology>
            <p>
              Towing worsens efficiency by a penalty percentage (preset by trailer class, or custom).
              Metric: L/100km × (1 + penalty%). Imperial: MPG ÷ (1 + penalty%). Extra cost is towing
              fuel cost minus unloaded fuel cost for the same distance.
            </p>
            {range ? (
              <p>
                With a shape or a speed set, that single penalty is replaced by the range shown with
                the result. The preset remains the anchor. The lines under the result are the assumptions.
              </p>
            ) : null}
          </Methodology>
          <Disclaimer variant="towing" />
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputGroup
          label={unit === "metric" ? "Trip distance (km)" : "Trip distance (miles)"}
          type="number"
          inputMode="decimal"
          min="0"
          value={distance}
          onChange={(e) => setDistance(e.target.value)}
        />
        <InputGroup
          label={
            unit === "metric"
              ? "Unloaded fuel use (L/100km)"
              : "Unloaded fuel economy (MPG)"
          }
          type="number"
          inputMode="decimal"
          min="0"
          step="0.1"
          value={baseEfficiency}
          onChange={(e) => setBaseEfficiency(e.target.value)}
        />
        <InputGroup
          label={unit === "metric" ? "Fuel price (per litre)" : "Fuel price (per gallon)"}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={fuelPrice}
          onChange={(e) => setFuelPrice(e.target.value)}
        />
        <SelectGroup
          label="What are you towing?"
          value={useCustom ? "custom" : String(trailerIdx)}
          onChange={(e) => {
            if (e.target.value === "custom") setUseCustom(true);
            else {
              setUseCustom(false);
              setTrailerIdx(parseInt(e.target.value, 10));
            }
          }}
        >
          {TRAILER_PENALTIES.map((t, i) => (
            <option key={t.id} value={String(i)}>
              {t.label} (+{t.penaltyPercent}%)
            </option>
          ))}
          <option value="custom">Custom fuel penalty %</option>
        </SelectGroup>
      </div>

      {useCustom ? (
        <div className="mt-4 max-w-xs">
          <InputGroup
            label="Custom fuel penalty (%)"
            type="number"
            min="0"
            max="200"
            value={customPenalty}
            onChange={(e) => setCustomPenalty(e.target.value)}
            hint="e.g. 20 means 20% more fuel while towing"
          />
        </div>
      ) : null}

      <fieldset
        ref={optionalRef}
        className="mt-4 rounded-xl border border-gray-200 p-4 dark:border-gray-700"
      >
        <legend className="px-1 text-sm font-medium text-gray-900 dark:text-white">
          Trailer or van shape and towing speed (optional)
        </legend>
        <p className="text-sm text-gray-700 dark:text-gray-300">
          Leave both unset and the result stays the published preset. Choose a shape or a speed and
          the estimate uses those inputs and shows a range.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectGroup
            label="Trailer or van shape"
            value={shapeValue}
            className="min-h-11 text-base"
            onChange={(e) => {
              const next = e.target.value;
              setShapeValue(next);
              if (!parseTowingShape(next)) return;
              noteOptionalInputsSeen();
              if (!shapeUsedSent.current) {
                shapeUsedSent.current = true;
                trackEvent(TOWING_LAB_EVENTS.shapeUsed);
              }
            }}
            hint="Pop-top and full-height follow the Caravan World test of otherwise-identical 5.95 m vans: 14.37 and 15.07 L/100km, about 5% apart."
          >
            <option value="">Leave as the preset</option>
            <option value="pop-top">Pop-top</option>
            <option value="full-height">Full-height</option>
          </SelectGroup>
          <SelectGroup
            label="Towing speed"
            value={speedValue}
            className="min-h-11 text-base"
            onChange={(e) => {
              const next = e.target.value;
              setSpeedValue(next);
              if (parseTowingSpeedKmh(next) === null) return;
              noteOptionalInputsSeen();
              if (!speedUsedSent.current) {
                speedUsedSent.current = true;
                trackEvent(TOWING_LAB_EVENTS.speedUsed);
              }
            }}
            hint="Extra fuel scales with the square of speed from 100 km/h. That reference speed is an assumption."
          >
            <option value="">Leave speed out</option>
            {TOWING_SPEED_OPTIONS_KMH.map((speed) => (
              <option key={speed} value={String(speed)}>
                {towingSpeedOptionLabel(speed, unit)}
              </option>
            ))}
          </SelectGroup>
        </div>
      </fieldset>
    </CalculatorShell>
    </>
  );
}
