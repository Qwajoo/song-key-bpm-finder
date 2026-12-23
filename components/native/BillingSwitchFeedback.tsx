"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Visible feedback for the pricing page's Monthly / Yearly switch (the uncontrolled
 * radio fieldset Layout's Plans renders): the card swap itself is pure CSS, so this
 * announces the chosen period in words next to the plans the moment the visitor
 * clicks, for pointer, keyboard and screen-reader users alike (role="status").
 * Shows nothing before the first click, so it never reads as a result.
 */
export function BillingSwitchFeedback({ month, year }: { month: string; year: string }) {
  const [message, setMessage] = useState("");
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const onChange = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.name === "ss-billing") {
        setMessage(target.value === "year" ? year : month);
      }
    };
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  }, [month, year]);

  return (
    <p
      ref={ref}
      className="kb-billing-status"
      role="status"
      aria-live="polite"
      data-billing-feedback={message ? "shown" : "idle"}
    >
      {message}
    </p>
  );
}
