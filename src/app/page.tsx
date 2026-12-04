import { BuiltForBoth } from "@/components/landing/BuiltForBoth";
import { ClearanceTimeline } from "@/components/landing/ClearanceTimeline";
import { Footer } from "@/components/landing/Footer";
import { FreeToolsComparison } from "@/components/landing/FreeToolsComparison";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Nav } from "@/components/landing/Nav";
import { Pricing } from "@/components/landing/Pricing";
import { SdgImpact } from "@/components/landing/SdgImpact";
import { Status } from "@/components/landing/Status";

export default function Home() {
  return (
    <>
      <Nav />
      <main id="main">
        <Hero />
        <ClearanceTimeline />
        <HowItWorks />
        <FreeToolsComparison />
        <BuiltForBoth />
        <Pricing />
        <SdgImpact />
        <Status />
      </main>
      <Footer />
    </>
  );
}
