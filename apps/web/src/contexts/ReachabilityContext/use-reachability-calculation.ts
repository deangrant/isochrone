import type { FeatureCollection } from "geojson";
import type { Dispatch, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  INVALID_TRAVEL_MODE_MESSAGE,
  MISSING_START_LOCATION_MESSAGE,
  REACH_CALCULATION_FAILED_MESSAGE,
} from "@/pages/Reachability/constants/reachability-ui-copy";
import type { TravelMode } from "@/pages/Reachability/constants/travel-modes.constants";
import { TRAVEL_MODE_OPTIONS } from "@/pages/Reachability/constants/travel-modes.constants";
import { runReachabilityCalculation } from "@/pages/Reachability/utils/run-reachability-calculation";
import type { ReachabilityOrigin } from "@/types/reachability.types";
import type { IReachabilityClient } from "@/types/reachability-client.types";
import type { ReachabilitySettings } from "./index.types";

interface UseReachabilityCalculationOptions {
  origin: ReachabilityOrigin | null;
  reachability: IReachabilityClient;
  setBoundsToFit: Dispatch<
    SetStateAction<[[number, number], [number, number]] | null>
  >;
  settings: ReachabilitySettings;
}

/** Runs reachability calculations and tracks result state. */
export function useReachabilityCalculation({
  origin,
  reachability,
  setBoundsToFit,
  settings,
}: UseReachabilityCalculationOptions) {
  const [result, setResult] = useState<FeatureCollection | null>(null);
  const [resultTravelMode, setResultTravelMode] = useState<TravelMode | null>(
    null,
  );
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const resetCalculation = useCallback(() => {
    abortRef.current?.abort();
    setResult(null);
    setResultTravelMode(null);
    setError(null);
    setCalculating(false);
  }, []);

  const calculate = useCallback(async () => {
    if (!origin) {
      setError(MISSING_START_LOCATION_MESSAGE);
      return;
    }

    const travelOption = TRAVEL_MODE_OPTIONS.find(
      (option) => option.value === settings.travelMode,
    );
    if (!travelOption) {
      setError(INVALID_TRAVEL_MODE_MESSAGE);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setCalculating(true);
    setError(null);

    try {
      const outcome = await runReachabilityCalculation(
        reachability,
        origin,
        settings,
        travelOption.profile,
        controller.signal,
      );

      if (controller.signal.aborted) {
        return;
      }

      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }

      setResult(outcome.result);
      setResultTravelMode(settings.travelMode);
      if (outcome.bounds) {
        setBoundsToFit(outcome.bounds);
      }
    } catch {
      if (controller.signal.aborted) {
        return;
      }

      setError(REACH_CALCULATION_FAILED_MESSAGE);
    } finally {
      if (!controller.signal.aborted) {
        setCalculating(false);
      }
    }
  }, [origin, reachability, setBoundsToFit, settings]);

  return {
    calculate,
    calculating,
    error,
    resetCalculation,
    result,
    resultTravelMode,
  };
}
