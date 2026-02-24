/**
 * V5.1 — Calm microcopy per approval type. Summary ≤80, why ≤120, next ≤120.
 */

export interface ApprovalMicrocopy {
  summary: string
  why: string
  next: string
}

const MICROCOPY: Record<string, ApprovalMicrocopy> = {
  destructive_step: {
    summary: 'This changes data permanently.',
    why: 'Approve once so it can proceed safely.',
    next: 'The operator will apply the change and confirm.',
  },
  enable_scope: {
    summary: 'Access is required to continue.',
    why: 'Approve to enable limited access.',
    next: 'The operator will use only the access you approve.',
  },
  connect_provider: {
    summary: 'Sign in required.',
    why: 'Continue on paired device.',
    next: 'Use the resume link or code on your device.',
  },
  upgrade_required: {
    summary: 'Limit reached.',
    why: 'Upgrade to continue handling automatically.',
    next: 'Go to billing to upgrade, then return here.',
  },
  suggest_goal: {
    summary: 'Operator detected an unmanaged process.',
    why: 'Approve to let it handle this going forward.',
    next: 'A new goal will be created and maintained automatically.',
  },
  allow_operator: {
    summary: 'Grant responsibility.',
    why: 'It will maintain this automatically.',
    next: 'The operator will keep this in good standing.',
  },
  confirm_once: {
    summary: 'One-time approval to proceed.',
    why: 'Permission needed for this step.',
    next: 'The operator will run this once and report back.',
  },
  execute_step: {
    summary: 'Run this step.',
    why: 'Approve to execute now.',
    next: 'The operator will run the step and update you.',
  },
  // V9: New approval types
  clarify_command: {
    summary: 'Need a bit more information.',
    why: 'Command was not specific enough.',
    next: 'Answer questions to continue.',
  },
  pair_device: {
    summary: 'Pair a device to continue.',
    why: 'Browser actions require a paired device.',
    next: 'Continue on paired device.',
  },
  install_runtime_node: {
    summary: 'Install runtime node to continue.',
    why: 'Dev workspace tasks require runtime node.',
    next: 'Install runtime node.',
  },
  suggest_autofix: {
    summary: 'Fix billing access mismatch',
    why: "Access wasn't granted after payment. I can correct it.",
    next: 'One tap to fix.',
  },
  enable_routine: {
    summary: 'Turn on daily inbox clean',
    why: "I'll check and handle this on schedule.",
    next: 'Tap to activate.',
  },
  clarify_routine: {
    summary: 'Set a schedule',
    why: 'Pick when this should run.',
    next: 'Answer to continue.',
  },
  routine_action_required: {
    summary: 'Inbox clean needs approval',
    why: "I can do this now, but approval is required.",
    next: 'Fix it or Not now.',
  },
  // V13.5 — Template install flows (calm copy only)
  template_install_connect_required: {
    summary: 'Connect one system to install',
    why: 'This setup needs access to run.',
    next: 'Connect in settings, then return here.',
  },
  template_install_needs_choice: {
    summary: 'Choose which account',
    why: 'This setup needs a target account.',
    next: 'Pick one to continue.',
  },
  // V13.7 — Pack install flows
  pack_install_connect_required: {
    summary: 'Connect one system to install',
    why: 'This pack needs access to run.',
    next: 'Connect in settings, then return here.',
  },
  pack_install_needs_choice: {
    summary: 'Choose which account',
    why: 'This pack needs a target account.',
    next: 'Pick one to continue.',
  },
  enable_pack: {
    summary: 'Turn on this pack',
    why: "I'll run these routines on schedule.",
    next: 'Tap to activate.',
  },
}

/** V13.7 — Primary CTA label per approval type (mobile, min 44px). */
export const PRIMARY_BUTTON_LABELS: Record<string, string> = {
  pack_install_connect_required: 'Connect',
  pack_install_needs_choice: 'Choose',
  enable_pack: 'Turn on',
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s
  return s.slice(0, max - 3) + '...'
}

/**
 * Get microcopy for approval type. Falls back to reason_statement for summary if no map.
 */
export function getApprovalMicrocopy(
  approvalType: string,
  reasonStatement: string,
  explanation?: { what?: string; why?: string; next?: string }
): ApprovalMicrocopy {
  const base = MICROCOPY[approvalType] ?? {
    summary: truncate(reasonStatement, 80),
    why: 'Your approval is needed to continue.',
    next: 'Approve to proceed.',
  }
  return {
    summary: truncate(explanation?.what ?? base.summary, 80),
    why: truncate(explanation?.why ?? base.why, 120),
    next: truncate(explanation?.next ?? base.next, 120),
  }
}
