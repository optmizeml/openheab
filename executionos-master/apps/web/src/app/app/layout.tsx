import { ReconnectBanner } from "./ReconnectBanner";
import { AppNav } from "./AppNav";
import { StatusBar } from "./StatusBar";
import { OnboardingRedirect } from "./OnboardingRedirect";
import { NarrativeBanner } from "./NarrativeBanner";

export default function AppSectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <OnboardingRedirect />
      <AppNav />
      <NarrativeBanner />
      <StatusBar />
      <ReconnectBanner />
      <div style={{ padding: "0 1rem 2rem" }}>{children}</div>
    </>
  );
}
