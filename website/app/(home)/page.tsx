import { HeroSection } from "@/components/landing/hero-section";
import { OpenSourceSection } from "@/components/landing/open-source-section";
import { RoadmapGridSection } from "@/components/landing/roadmap-grid-section";
import { TwoWaysSection } from "@/components/landing/two-ways-section";

/** The landing page; its full set of sections comes with WS-02 (docs/plans/07-site.md). */
export default function HomePage() {
  return (
    <div className="flex flex-col">
      <HeroSection />
      <RoadmapGridSection />
      <TwoWaysSection />
      <OpenSourceSection />
    </div>
  );
}
