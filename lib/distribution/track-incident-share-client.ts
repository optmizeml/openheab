/**
 * Client-safe: track incident share via API (no server Supabase import)
 */

export async function trackIncidentShareFromClient(publicToken: string): Promise<void> {
  try {
    await fetch('/api/distribution/incident-share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicToken }),
    })
  } catch {
    // Best effort
  }
}
