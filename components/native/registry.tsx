import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { AbletonAutoDetectBpmPage } from "./AbletonAutoDetectBpmPage";
import { AccuracyPage } from "./AccuracyPage";
import { BatchAnalyzerPage } from "./BatchAnalyzerPage";
import { CamelotWheelPage } from "./CamelotWheelPage";
import { HowToFindTheKeyPage } from "./HowToFindTheKeyPage";
import { HomePage } from "./HomePage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { PitchBpmChangerPage } from "./PitchBpmChangerPage";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { RefundPage } from "./RefundPage";
import { TapTempoPage } from "./TapTempoPage";
import { TermsPage } from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/ableton-auto-detect-bpm/": AbletonAutoDetectBpmPage,
  "/accuracy/": AccuracyPage,
  "/batch-analyzer/": BatchAnalyzerPage,
  "/camelot-wheel/": CamelotWheelPage,
  "/contact/": ContactPage,
  "/how-to-find-the-key-of-a-song/": HowToFindTheKeyPage,
  "/cookies/": CookiesPage,
  "/pitch-bpm-changer/": PitchBpmChangerPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/tap-tempo/": TapTempoPage,
  "/terms/": TermsPage,
};

