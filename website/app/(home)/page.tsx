import { FeaturesSection } from "@/components/landing/features-section";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { NumbersSection } from "@/components/landing/numbers-section";
import { OpenSourceSection } from "@/components/landing/open-source-section";
import { QuickStartSection } from "@/components/landing/quick-start-section";
import { TwoWaysSection } from "@/components/landing/two-ways-section";
import { WorksWithSection } from "@/components/landing/works-with-section";
import { loadShownRelease } from "@/lib/download/load-shown-release";

/**
 * The landing page for the first beta (WS-02, docs/plans/07-site.md, Landing page for the first
 * beta): only what the static mode editor does today, in the order 07-site.md lists the
 * sections. Numbers comes before Open source as the landing-page plan adds it. The hero and the
 * quick start add self-hosting only when the build has a shown release (WS-07.9).
 */
export default function HomePage() {
  const shownRelease = loadShownRelease();
  return (
    <div className="flex flex-col">
      <HeroSection shownRelease={shownRelease} />
      <HowItWorksSection />
      <TwoWaysSection />
      <QuickStartSection shownRelease={shownRelease} />
      <WorksWithSection />
      <FeaturesSection />
      <NumbersSection />
      <OpenSourceSection />
    </div>
  );
}
