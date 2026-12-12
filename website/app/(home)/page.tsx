import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { OpenSourceSection } from "@/components/landing/open-source-section";
import { TwoWaysSection } from "@/components/landing/two-ways-section";
import { WorksWithSection } from "@/components/landing/works-with-section";

/**
 * The landing page for the first beta (WS-02, docs/plans/07-site.md, Landing page for the first
 * beta): only what the static mode editor does today, in the order 07-site.md lists the
 * sections. Quick start comes after Two ways, Features after Works with and Numbers before Open
 * source as the landing-page plan adds them.
 */
export default function HomePage() {
  return (
    <div className="flex flex-col">
      <HeroSection />
      <HowItWorksSection />
      <TwoWaysSection />
      <WorksWithSection />
      <OpenSourceSection />
    </div>
  );
}
