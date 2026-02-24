# PHASE H — TRUE MULTI-AGENT SWARM

## Overview

The True Multi-Agent Swarm implements argumentative dynamics where agents argue, not agree. Agents challenge each other, conflicts are resolved via evidence, and the Skeptic can veto execution.

**Key Principle**: Agents must argue, not agree. Conflicts resolved via evidence.

## Agents

### Planner Agent
- **Role**: Generates execution plans
- **Position**: Supports execution
- **Behavior**: Creates detailed plans with evidence for why they will succeed
- **Awareness**: Addresses opposing arguments from other agents

### Researcher Agent
- **Role**: Conducts research and gathers information
- **Position**: Neutral (provides evidence)
- **Behavior**: Presents facts, not opinions
- **Output**: Research summary with sources, citations, and evidence

### Executor Agent
- **Role**: Executes plans and actions
- **Position**: Supports execution
- **Behavior**: Executes plans, but checks for Skeptic veto first
- **Veto Check**: Will not execute if Skeptic has vetoed with high confidence

### Skeptic Agent (NEW)
- **Role**: Challenges plans and can veto execution
- **Position**: Opposes (when issues found)
- **Behavior**: Critically evaluates plans, identifies potential failures
- **Veto Power**: Can veto execution if critical issues found (confidence > 0.8)
- **Evidence**: Provides evidence for concerns

### Quality Judge Agent (ENHANCED)
- **Role**: Scores final output quality
- **Position**: Neutral (provides scoring)
- **Behavior**: Objectively scores completeness, correctness, quality, evidence strength
- **Output**: Overall score (0.0 - 1.0) with reasoning

### Reputation Guard Agent (NEW)
- **Role**: Ensures reputation safety
- **Position**: Opposes risky actions
- **Behavior**: Identifies reputation risks, opposes actions that could embarrass user
- **Assessment**: Evaluates embarrassment risk, relationship damage, social norms

## Argumentative Dynamics

### Agent Arguments
Each agent provides:
- **Position**: support, oppose, or neutral
- **Evidence**: List of evidence supporting position
- **Reasoning**: Explanation of position
- **Confidence**: 0.0 - 1.0

### Conflict Detection
Conflicts are detected when:
- Agents have opposing positions (support vs oppose)
- Multiple agents disagree on execution approach

### Conflict Resolution
Conflicts resolved via evidence:
1. Collect all positions and evidence
2. Evaluate evidence strength
3. Determine winner based on evidence
4. Record resolution with reasoning

## Veto Mechanism

### Skeptic Veto
- Skeptic can veto execution if:
  - Critical issues found
  - Confidence > 0.8
  - Position is "oppose"

### Veto Effect
- Execution is blocked
- Orchestration status set to "vetoed"
- Executor Agent respects veto

## Orchestration Flow

1. **Phase 1**: Planning and Research (parallel, aware of each other)
   - Planner generates plan
   - Researcher gathers evidence

2. **Phase 2**: Challenge Phase
   - Skeptic challenges plan
   - Reputation Guard assesses risks
   - Check for veto

3. **Phase 3**: Conflict Resolution
   - Detect conflicts
   - Resolve via evidence
   - Record resolutions

4. **Phase 4**: Execution (if not vetoed)
   - Executor executes plan
   - Respects Skeptic veto

5. **Phase 5**: Quality Assessment
   - Quality Judge scores output
   - Final score recorded

## Example Scenarios

### Scenario 1: Skeptic Vetoes
**Task**: "Send email to all customers"
**Planner**: Supports execution, creates plan
**Skeptic**: Opposes - "No customer list, could send to wrong people"
**Result**: VETOED - Execution blocked

### Scenario 2: Conflict Resolution
**Task**: "Post on social media"
**Planner**: Supports - "Good engagement opportunity"
**Reputation Guard**: Opposes - "Content could be misinterpreted"
**Conflict**: Detected
**Resolution**: Reputation Guard wins - "Reputation risk outweighs engagement benefit"

### Scenario 3: Quality Scoring
**Task**: "Create report"
**All Agents**: Execute successfully
**Quality Judge**: Scores 0.85 overall
**Result**: Completed with high quality score

## Integration Points

1. **EXECUTE Mode**: Uses swarm for complex tasks
2. **PREPARE Mode**: Uses swarm for plan validation
3. **Conflict Logging**: All conflicts logged for audit

## Future Enhancements

- Learn from conflict resolutions
- Adaptive agent confidence thresholds
- Multi-round argumentation
- Consensus building mechanisms
- Agent specialization per domain
