import { HeroSection } from "@/components/landing/hero-section";
import { OpenSourceSection } from "@/components/landing/open-source-section";

/**
 * The landing page for the first beta (WS-02, docs/plans/07-site.md, Landing page for the first
 * beta): only what the static mode editor does today. The sections come in the order 07-site.md
 * lists them; the ones between the hero and open source are added by the landing-page plan.
 */
export default function HomePage() {
  return (
    <div className="flex flex-col">
      <HeroSection />
      <OpenSourceSection />
    </div>
  );
}
