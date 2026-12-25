"use client";
// The visitor's plan, read once per session from the site's own
// /api/pay/plan route (backend/pay.mjs). While it answers, or if it fails,
// the visitor is on the free tier: gated features stay gated and the free
// MP3 cap stands. Nobody is upgraded client-side — the tier only comes
// from this endpoint, never from a flag or a query parameter.
import { useEffect, useState } from "react";

export type PlanLimits = {
  batch: boolean;
  dj_exports: boolean;
  wav_export: boolean;
  mp3_cap_minutes: number;
};

export type PlanState = {
  tier: string;
  limits: PlanLimits;
  loaded: boolean;
};

export const FREE_LIMITS: PlanLimits = {
  batch: false,
  dj_exports: false,
  wav_export: false,
  mp3_cap_minutes: 10,
};

// Sales are paused by the owner (site-config: publicSalesAllowed = false):
// there is no billing backend, so every visitor is on the free tier and no
// plan request is made at all. When sales resume, restore the fetch of
// /api/pay/plan below.
const SALES_PAUSED = true;

let planPromise: Promise<PlanState> | null = null;

function fetchPlan(): Promise<PlanState> {
  if (SALES_PAUSED) {
    return Promise.resolve({ tier: "free", limits: FREE_LIMITS, loaded: true });
  }
  if (!planPromise) {
    planPromise = fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`plan ${res.status}`))))
      .then(
        (data: { tier?: string; limits?: Partial<PlanLimits> } | null): PlanState => ({
          tier: data?.tier || "free",
          limits: { ...FREE_LIMITS, ...(data?.limits ?? {}) },
          loaded: true,
        }),
      )
      .catch((): PlanState => ({ tier: "free", limits: FREE_LIMITS, loaded: true }));
  }
  return planPromise;
}

export function usePlan(): PlanState {
  const [plan, setPlan] = useState<PlanState>({ tier: "free", limits: FREE_LIMITS, loaded: false });
  useEffect(() => {
    let live = true;
    void fetchPlan().then((state) => {
      if (live) setPlan(state);
    });
    return () => {
      live = false;
    };
  }, []);
  return plan;
}

export function isPro(plan: PlanState): boolean {
  return plan.loaded && plan.tier !== "free";
}
