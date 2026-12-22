"use client";
// The owner's analytics tags (lib/site-config.json, analyticsTags). The page
// renders nothing; on a production build only, one effect reads the config and
// appends each configured vendor's loader to document.head with its bootstrap
// written as ordinary code (never script text), skipping tags already present
// so a repeat render cannot load one twice.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type PlausibleTag = { src?: string; domain?: string };

type AnalyticsTagsConfig = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: PlausibleTag | string;
};

function srcWithId(src: string, id: string) {
  try {
    const url = new URL(src);
    url.searchParams.set("id", id);
    return url.toString();
  } catch {
    return src.includes("?") ? `${src}&id=${encodeURIComponent(id)}` : `${src}?id=${encodeURIComponent(id)}`;
  }
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTagsConfig }).analyticsTags;
    if (!tags || typeof tags !== "object") return;

    const appended = (src: string) => {
      if (window.__analyticsTagsLoaded?.has(src)) return true;
      if (document.head.querySelector(`script[src="${src}"]`)) {
        window.__analyticsTagsLoaded?.add(src);
        return true;
      }
      return false;
    };
    const add = (src: string, attrs: Record<string, string> = {}) => {
      if (appended(src)) return;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
      document.head.appendChild(script);
      (window.__analyticsTagsLoaded ??= new Set()).add(src);
    };

    // GA4
    if (typeof tags.ga4 === "string" && tags.ga4) {
      const w = window as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        w.dataLayer!.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      add(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Google Tag Manager
    if (typeof tags.gtm === "string" && tags.gtm) {
      const w = window as { dataLayer?: Record<string, unknown>[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      add(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Microsoft Clarity
    if (typeof tags.clarity === "string" && tags.clarity) {
      const w = window as { clarity?: ((...args: unknown[]) => void) & { q?: unknown[] } };
      w.clarity =
        w.clarity ||
        function (...args: unknown[]) {
          (w.clarity!.q = w.clarity!.q || []).push(args);
        };
      add(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Cloudflare Web Analytics beacon
    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      add("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible
    if (tags.plausible) {
      const plausible: PlausibleTag = typeof tags.plausible === "string" ? { src: tags.plausible } : tags.plausible;
      try {
        const url = new URL(plausible.src ?? "");
        if (url.protocol === "https:") {
          const attrs: Record<string, string> = {};
          if (plausible.domain) attrs["data-domain"] = plausible.domain;
          add(url.toString(), attrs);
        }
      } catch {
        // invalid or missing src: skip
      }
    }
  }, []);

  return null;
}
