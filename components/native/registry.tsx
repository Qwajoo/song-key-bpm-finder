import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { AbletonFindBpmOfClipPage } from "./AbletonFindBpmOfClipPage";
import { AbletonAutoDetectBpmPage } from "./AbletonAutoDetectBpmPage";
import { RekordboxKeyDetectionPage } from "./RekordboxKeyDetectionPage";
import { AccuracyPage } from "./AccuracyPage";
import { PitchBpmChangerPage } from "./PitchBpmChangerPage";
import { CamelotKeyFinderPage } from "./CamelotKeyFinderPage";
import { CamelotWheelPage } from "./CamelotWheelPage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { HowToFindTheKeyPage } from "./HowToFindTheKeyPage";
import { FindBpmOfYoutubeSongPage } from "./FindBpmOfYoutubeSongPage";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { RefundPage } from "./RefundPage";
import { SampleKeyFinderPage } from "./SampleKeyFinderPage";
import { TapTempoPage } from "./TapTempoPage";
import { MusicTempoChangerPage } from "./MusicTempoChangerPage";
import { TermsPage } from "./TermsPage";
import { TunebatKeyFinderPage } from "./TunebatKeyFinderPage";
import { HelpPage } from "./HelpPage";
import { AboutUsPage } from "./AboutUsPage";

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
  "/ableton-find-bpm-of-clip/": AbletonFindBpmOfClipPage,
  "/accuracy/": AccuracyPage,
  "/bpm-changer/": PitchBpmChangerPage,
  "/camelot-key-finder/": CamelotKeyFinderPage,
  "/camelot-wheel/": CamelotWheelPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/how-to-find-the-key-of-a-song/": HowToFindTheKeyPage,
  "/find-bpm-of-youtube-song/": FindBpmOfYoutubeSongPage,
  "/music-tempo-changer/": MusicTempoChangerPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/rekordbox-key-detection/": RekordboxKeyDetectionPage,
  "/refund/": RefundPage,
  "/sample-key-finder/": SampleKeyFinderPage,
  "/tap-tempo/": TapTempoPage,
  "/terms/": TermsPage,
  "/tunebat-key-finder/": TunebatKeyFinderPage,
  "/help/": HelpPage,
  "/about-us/": AboutUsPage,
};

