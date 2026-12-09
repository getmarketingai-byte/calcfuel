"use client";

import { FormEvent, ReactElement, cloneElement, useEffect, useId, useRef, useState } from "react";
import {
  trackInterestFigureContributed,
  trackInterestPromptAnswered,
  trackInterestPromptShown,
} from "@/lib/analytics";
import {
  AU_STATES,
  MARINA_FUELS,
  TRAILER_TYPES,
  VEHICLE_TYPES,
  sydneyTodayIso,
  takeFirstInterestAnswer,
  validateMarinaContribution,
  validateTowingContribution,
  type FieldErrors,
  type InterestAnswer,
  type InterestOffer,
} from "@/lib/interest-probe";

const ANSWERS: { id: InterestAnswer; label: string }[] = [
  { id: "yes", label: "Yes" },
  { id: "own_figure", label: "I'd add my own figure" },
  { id: "no", label: "No" },
];

const inputClass =
  "w-full min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-base text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white";

interface InterestProbeProps {
  offer: InterestOffer;
  heading: string;
  lede: string;
}

export default function InterestProbe({ offer, heading, lede }: InterestProbeProps) {
  const headingId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const firstAnswer = useRef<InterestAnswer | null>(null);
  const [answer, setAnswer] = useState<InterestAnswer | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");

  const [marinaName, setMarinaName] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [priceAudPerL, setPriceAudPerL] = useState("");
  const [observedOn, setObservedOn] = useState("");

  const [vehicleType, setVehicleType] = useState("");
  const [trailerType, setTrailerType] = useState("");
  const [unloaded, setUnloaded] = useState("");
  const [towing, setTowing] = useState("");
  const [distanceKm, setDistanceKm] = useState("");

  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!active || !entries.some((entry) => entry.isIntersecting)) return;
        active = false;
        observer.disconnect();
        trackInterestPromptShown(offer);
      },
      { threshold: 0 },
    );
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [offer]);

  useEffect(() => {
    if (answer !== "own_figure" || submitted) return;
    formRef.current?.querySelector<HTMLElement>("input, select")?.focus();
  }, [answer, submitted]);

  function choose(next: InterestAnswer) {
    if (submitted || next === answer) return;
    const decision = takeFirstInterestAnswer(firstAnswer.current, next);
    firstAnswer.current = decision.sent;
    if (decision.record) trackInterestPromptAnswered(offer, next);
    setAnswer(next);
    setFormError("");
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const today = sydneyTodayIso();
    const result =
      offer === "marina"
        ? validateMarinaContribution({
            marinaName,
            state: stateCode,
            fuelType,
            priceAudPerL,
            observedOn,
            today,
          })
        : validateTowingContribution({
            vehicleType,
            trailerType,
            unloadedLPer100km: unloaded,
            towingLPer100km: towing,
            distanceKm,
          });

    if (!result.ok) {
      setErrors(result.errors);
      const first = Object.keys(result.errors)[0];
      if (first) {
        formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
      }
      return;
    }

    try {
      trackInterestFigureContributed(offer, result.event);
    } catch {
      setFormError("That figure could not be counted. Check the fields and try again.");
      return;
    }
    setErrors({});
    setSubmitted(true);
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      data-interest-offer={offer}
      className="my-8 rounded-xl border border-gray-200 bg-white p-4 sm:p-5 dark:border-gray-700 dark:bg-gray-950"
    >
      <h2 id={headingId} className="text-xl font-bold text-gray-900 dark:text-white">
        {heading}
      </h2>
      <p className="mt-2 text-gray-700 dark:text-gray-300">{lede}</p>
      <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
        Answer in one click. An email is not needed.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap" role="group" aria-label="Your answer">
        {ANSWERS.map((option) => {
          const selected = answer === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              disabled={submitted}
              onClick={() => choose(option.id)}
              className={[
                "min-h-11 w-full rounded-lg border px-4 text-sm font-medium sm:w-auto",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-gray-950",
                "disabled:cursor-default disabled:text-gray-900 dark:disabled:text-white",
                selected
                  ? "border-orange-700 bg-orange-50 text-gray-900 dark:border-orange-400 dark:bg-orange-950 dark:text-white"
                  : "border-gray-300 bg-white text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white",
              ].join(" ")}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {answer === "yes" || answer === "no" ? (
        <p className="mt-4 text-sm text-gray-800 dark:text-gray-200" role="status">
          {thanks(offer, answer)}
        </p>
      ) : null}

      {answer === "own_figure" && !submitted ? (
        <form ref={formRef} onSubmit={onSubmit} autoComplete="off" className="mt-4 space-y-3" noValidate>
          <p className="text-sm text-gray-700 dark:text-gray-300">{formIntro(offer)}</p>
          {formError ? (
            <p className="text-sm text-red-700 dark:text-red-300" role="alert">
              {formError}
            </p>
          ) : null}
          {offer === "marina" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="interest-marina-name" label="Marina or fuel dock" hint="The dock, not your name." error={errors.marinaName} className="sm:col-span-2">
                <input
                  data-field="marinaName"
                  value={marinaName}
                  onChange={(event) => setMarinaName(event.target.value)}
                  maxLength={80}
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
              <Field id="interest-marina-state" label="State or territory" error={errors.state}>
                <select data-field="state" value={stateCode} onChange={(event) => setStateCode(event.target.value)}>
                  <option value="">Choose</option>
                  {AU_STATES.map((state) => (
                    <option key={state.value} value={state.value}>
                      {state.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="interest-marina-fuel" label="Fuel" error={errors.fuelType}>
                <select data-field="fuelType" value={fuelType} onChange={(event) => setFuelType(event.target.value)}>
                  <option value="">Choose</option>
                  {MARINA_FUELS.map((fuel) => (
                    <option key={fuel.value} value={fuel.value}>
                      {fuel.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="interest-marina-price" label="Price per litre (dollars)" hint="For example, 2.45." error={errors.priceAudPerL}>
                <input
                  data-field="priceAudPerL"
                  inputMode="decimal"
                  value={priceAudPerL}
                  onChange={(event) => setPriceAudPerL(event.target.value)}
                />
              </Field>
              <Field id="interest-marina-date" label="Date you saw it" error={errors.observedOn}>
                <input
                  data-field="observedOn"
                  type="date"
                  max={sydneyTodayIso()}
                  value={observedOn}
                  onChange={(event) => setObservedOn(event.target.value)}
                />
              </Field>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="interest-tow-vehicle" label="Vehicle type" hint="Body type only, not the registration." error={errors.vehicleType}>
                <select data-field="vehicleType" value={vehicleType} onChange={(event) => setVehicleType(event.target.value)}>
                  <option value="">Choose</option>
                  {VEHICLE_TYPES.map((vehicle) => (
                    <option key={vehicle.value} value={vehicle.value}>
                      {vehicle.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="interest-tow-trailer" label="Trailer type" error={errors.trailerType}>
                <select data-field="trailerType" value={trailerType} onChange={(event) => setTrailerType(event.target.value)}>
                  <option value="">Choose</option>
                  {TRAILER_TYPES.map((trailer) => (
                    <option key={trailer.value} value={trailer.value}>
                      {trailer.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="interest-tow-solo" label="Use without the trailer (L/100 km)" error={errors.unloadedLPer100km}>
                <input
                  data-field="unloadedLPer100km"
                  inputMode="decimal"
                  value={unloaded}
                  onChange={(event) => setUnloaded(event.target.value)}
                />
              </Field>
              <Field id="interest-tow-towing" label="Use while towing (L/100 km)" error={errors.towingLPer100km}>
                <input
                  data-field="towingLPer100km"
                  inputMode="decimal"
                  value={towing}
                  onChange={(event) => setTowing(event.target.value)}
                />
              </Field>
              <Field id="interest-tow-distance" label="Distance (km)" hint="Kilometres covered while you measured it." error={errors.distanceKm} className="sm:col-span-2">
                <input
                  data-field="distanceKm"
                  inputMode="numeric"
                  value={distanceKm}
                  onChange={(event) => setDistanceKm(event.target.value)}
                />
              </Field>
            </div>
          )}
          <button
            type="submit"
            className="min-h-11 w-full rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 sm:w-auto dark:bg-white dark:text-gray-900 dark:focus-visible:ring-offset-gray-950"
          >
            Count this figure
          </button>
        </form>
      ) : null}

      {submitted ? (
        <p className="mt-4 text-sm text-gray-800 dark:text-gray-200" role="status">
          Thanks. The figure is counted. It is not published as a price list.
        </p>
      ) : null}

      <noscript>
        <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
          This question needs JavaScript to record an answer. The calculator above works without it.
        </p>
      </noscript>
    </section>
  );
}

function thanks(offer: InterestOffer, answer: "yes" | "no"): string {
  if (offer === "marina" && answer === "yes") {
    return "Thanks. That tells us a dock list would help. There is not one on this site.";
  }
  if (offer === "marina") {
    return "Thanks. The calculator keeps using the price you type in.";
  }
  if (answer === "yes") {
    return "Thanks. That tells us a measured figure would help. The presets stay as published figures.";
  }
  return "Thanks. The published presets stay as they are.";
}

function formIntro(offer: InterestOffer): string {
  if (offer === "marina") {
    return "Add one dock if you know what it charged. Do not enter your name, email or phone. The dock name is not kept. Only the state, fuel, price and date are counted.";
  }
  return "Add one trip you measured. Do not enter your name, email or registration. Only the vehicle type, trailer type and the three numbers are counted.";
}

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactElement<{
    id?: string;
    className?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean | undefined;
  }>;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className ? `min-w-0 ${className}` : "min-w-0"}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-800 dark:text-gray-200">
        {label}
      </label>
      {cloneElement(children, {
        id,
        className: inputClass,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })}
      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-gray-600 dark:text-gray-300">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
