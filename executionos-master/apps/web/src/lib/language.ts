/**
 * Language mapping for positioning layer.
 * Maps system terms to user-facing language.
 */

export const language = {
  task: "Action",
  tasks: "Actions",
  responsibility: "Guard",
  responsibilities: "Guards",
  monitor: "Watch",
  monitors: "Watches",
  blocked: "Needs you",
  run: "Attempt",
  runs: "Attempts",
  verified: "Confirmed",
  verify: "Confirm",
  verification: "Confirmation",
  status: {
    active: "Watching",
    needs_you: "Needs you",
    paused: "Paused",
    satisfied: "Satisfied",
    error: "Error",
    completed: "Completed",
    failed: "Failed",
    blocked: "Needs you",
    cancelled: "Cancelled",
    pending: "Pending",
    running: "Running",
  },
};

export function translate(term: keyof typeof language): string {
  return language[term] || term;
}
