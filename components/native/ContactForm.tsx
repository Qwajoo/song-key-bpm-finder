"use client";

// The site's contact form: posts to the site's own Worker (/api/_site/contact),
// which stores the message in D1. The reply address and the message are the
// only fields; on failure the visitor's text stays in place for a retry.
import { useState, type FormEvent } from "react";

import type { UiStrings } from "@/lib/ui-strings";

type Status = "idle" | "sending" | "sent" | "error";

export function ContactForm({ ui }: { ui: UiStrings }) {
  const [status, setStatus] = useState<Status>("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: String(data.get("email") ?? ""), message: String(data.get("message") ?? "") }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setStatus("sent");
      form.reset();
    } catch {
      setStatus("error");
    }
  }

  const busy = status === "sending";
  const state = status === "idle" ? "empty" : status === "sending" ? "working" : status === "sent" ? "success" : "error";
  return (
    <form className="kb-contact-form" data-shipsite-contact data-state={state} onSubmit={submit}>
      <label htmlFor="contact-email">{ui.contact.email}</label>
      <input id="contact-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
      <p className="kb-hint">{ui.contact.emailHint}</p>
      <label htmlFor="contact-message">{ui.contact.message}</label>
      <textarea id="contact-message" name="message" rows={7} required />
      <p className="kb-hint">{ui.contact.messageHint}</p>
      <button type="submit" className="ss-primary" aria-busy={busy || undefined}>
        {busy ? ui.contact.sending : ui.contact.send}
      </button>
      <p className="kb-contact-status" data-shipsite-status role="status" aria-live="polite">
        {status === "sent" ? ui.contact.sent : status === "error" ? ui.contact.error : ""}
      </p>
    </form>
  );
}
