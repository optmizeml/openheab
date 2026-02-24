import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";
import { NewMonitorForm } from "../NewMonitorForm";

const PRESETS = [
  { name: "Watch support inbox", intent: "Check for new support replies and update ticket", intervalSec: 600 },
  { name: "Check invoices daily", intent: "Check for invoice status and download new invoices", intervalSec: 86400 },
  { name: "Monitor cancellations", intent: "Monitor cancellations/refunds until confirmed", intervalSec: 3600 },
];

export default async function NewMonitorPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    redirect("/api/auth/signin");
  }

  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "1rem" }}>
      <h1>New monitor</h1>
      <p>
        <Link href="/app/monitors" style={{ color: "#94a3b8" }}>← Monitors</Link>
      </p>
      <NewMonitorForm />
      <section style={{ marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1rem", color: "#94a3b8" }}>Presets</h2>
        <p style={{ fontSize: "0.9rem", color: "#64748b" }}>Click to prefill:</p>
        <ul style={{ listStyle: "none", padding: 0 }}>
          {PRESETS.map((p) => (
            <li key={p.name} style={{ marginBottom: "0.5rem" }}>
              <NewMonitorForm
                presetName={p.name}
                presetIntent={p.intent}
                presetIntervalSec={p.intervalSec}
              />
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
