import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import Link from "next/link";

export default async function ResponsibilityConnectPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const responsibility = await prisma.responsibility.findUnique({
    where: { id: params.id, userId: user.id },
  });
  if (!responsibility) redirect("/app/responsibilities");

  // Auto-detect domain from intent (simple heuristic)
  const domainHint = responsibility.primaryDomain ?? (() => {
    const intent = responsibility.intent.toLowerCase();
    if (intent.includes("netflix")) return "netflix.com";
    if (intent.includes("spotify")) return "spotify.com";
    if (intent.includes("adobe")) return "adobe.com";
    return null;
  })();

  return (
    <main style={{ maxWidth: 600, margin: "0 auto", padding: "2rem 1rem" }}>
      <h1>Connect Account</h1>
      <p style={{ color: "#94a3b8", marginBottom: "1.5rem" }}>
        Connect the required site to start this responsibility.
      </p>
      {domainHint ? (
        <div>
          <p style={{ marginBottom: "1rem" }}>
            Detected domain: <strong>{domainHint}</strong>
          </p>
          <Link
            href={`/app/browser/connect?domain=${encodeURIComponent(domainHint)}&returnTo=/app/responsibilities/${params.id}`}
            style={{
              display: "inline-block",
              padding: "0.75rem 1.5rem",
              background: "#3b82f6",
              color: "#fff",
              borderRadius: 6,
              textDecoration: "none",
              fontWeight: 500,
            }}
          >
            Connect {domainHint}
          </Link>
        </div>
      ) : (
        <div>
          <p style={{ marginBottom: "1rem" }}>
            Which site does this responsibility need?
          </p>
          <Link
            href={`/app/browser/connect?returnTo=/app/responsibilities/${params.id}`}
            style={{
              display: "inline-block",
              padding: "0.75rem 1.5rem",
              background: "#3b82f6",
              color: "#fff",
              borderRadius: 6,
              textDecoration: "none",
              fontWeight: 500,
            }}
          >
            Connect a domain
          </Link>
        </div>
      )}
      <p style={{ marginTop: "1.5rem" }}>
        <Link href={`/app/responsibilities/${params.id}`} style={{ color: "#94a3b8" }}>
          ← Back to responsibility
        </Link>
      </p>
    </main>
  );
}
