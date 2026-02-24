"use client";

import React from "react";
import { AutopilotClientView } from "./AutopilotClientView";

type Owned = { id: string; taskId: string; name: string; summary: string | null; endedAt: Date | null }[];
type NeedsYou = { id: string; name: string; intent: string; primaryDomain: string | null; lastRun: { taskId: string; result: string | null } | null }[];
type InProgress = { id: string; intent: string; status: string; updatedAt: Date }[];
type Monitors = { id: string; name: string; status: string | null; lastRun: { startedAt: Date; result: string | null } | null }[];
type ProofPacks = { id: string; intent: string; status: string; updatedAt: Date }[];

export interface AutopilotClientProps {
  owned: Owned;
  needsYou: NeedsYou;
  inProgress: InProgress;
  monitors: Monitors;
  proofPacks: ProofPacks;
  unstableDomains: string[];
  responsibilityHealth: Record<string, string>;
  executionTrends: {
    successToday: number;
    blockedToday: number;
    recoveredToday: number;
  };
  economicInsights: {
    timeSavedToday: number;
    valueGeneratedToday: number;
    executionTimeUsedMinutes: number;
  };
}

export function AutopilotClient(props: AutopilotClientProps) {
  const { owned, needsYou, inProgress, monitors, proofPacks, unstableDomains, responsibilityHealth, executionTrends, economicInsights } = props;

  return React.createElement(AutopilotClientView, {
    owned,
    needsYou,
    inProgress,
    monitors,
    proofPacks,
    unstableDomains,
    responsibilityHealth,
    executionTrends,
    economicInsights,
  });
}
