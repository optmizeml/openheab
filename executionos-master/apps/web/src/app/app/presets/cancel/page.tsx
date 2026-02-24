import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";
import { CancelPresetForm } from "./CancelPresetForm";

export default async function CancelPresetPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");

  return (
    <main style={{ maxWidth: 480, margin: "0 auto" }}>
      <p><Link href="/app" style={{ color: "#94a3b8" }}>← Command Center</Link></p>
      <h1>Cancel a subscription</h1>
      <p style={{ color: "#94a3b8", marginTop: "0.25rem" }}>
        ExecutionOS will open the site, navigate to billing, and run the cancellation flow with your confirmation and proof.
      </p>
      <CancelPresetForm />
    </main>
  );
}
