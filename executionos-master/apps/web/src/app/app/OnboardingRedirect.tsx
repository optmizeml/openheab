"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

export function OnboardingRedirect() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (pathname?.startsWith("/app/welcome") || pathname?.startsWith("/api")) return;
    
    fetch("/api/onboarding/status")
      .then((r) => r.json())
      .then((d) => {
        if (!d.completed) {
          router.push("/app/welcome");
        }
      })
      .catch(() => {});
  }, [pathname, router]);

  return null;
}
