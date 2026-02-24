import Link from "next/link";

export default function HomePage() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto" }}>
      <h1>ExecutionOS</h1>
      <p>Outcome-first task execution. Do X → plan → permissions → confirm → execute → verify.</p>
      <nav style={{ display: "flex", gap: "1rem", marginTop: "1.5rem" }}>
        <Link href="/app">Task box (app)</Link>
        <Link href="/api/auth/signin">Sign in</Link>
      </nav>
    </main>
  );
}
