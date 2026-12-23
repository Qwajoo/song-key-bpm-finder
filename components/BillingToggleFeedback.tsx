"use client";

import { useEffect } from "react";

/**
 * Billing-toggle feedback where :has() is unavailable: keeps the wrap's
 * data-period on the checked radio (globals.css attribute fallbacks key on
 * it) and names the switch as a radiogroup. Pure progressive enhancement —
 * the platform's radios stay the only state; this only mirrors the checked
 * one onto the wrap's attribute, so the click always answers visibly.
 */
export default function BillingToggleFeedback() {
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    document.querySelectorAll<HTMLElement>(".ss-plans-wrap").forEach((w) => {
      const fieldset = w.querySelector(".ss-plan-periods");
      if (!fieldset || w.dataset.periodBound) return;
      w.dataset.periodBound = "1";
      fieldset.setAttribute("role", "radiogroup");
      const sync = () => {
        const checked = w.querySelector<HTMLInputElement>(
          'input[name="ss-billing"]:checked'
        );
        if (checked) w.dataset.period = checked.value;
      };
      const onChange = (e: Event) => {
        const t = e.target as HTMLInputElement | null;
        if (t && t.name === "ss-billing") w.dataset.period = t.value;
      };
      sync();
      w.addEventListener("change", onChange);
      // The kit's wiring sets checked programmatically (no change event),
      // so a click listener keeps the attribute in step.
      w.addEventListener("click", sync);
      cleanups.push(() => {
        w.removeEventListener("change", onChange);
        w.removeEventListener("click", sync);
      });
    });
    return () => cleanups.forEach((fn) => fn());
  }, []);
  return null;
}
