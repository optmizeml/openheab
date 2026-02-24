/**
 * Deterministic intent scoring engine for trust router.
 * Score buckets: explicit_action, planning, analysis, ambiguous.
 * Mode decision table: EXECUTE / PREPARE / THINK / CLARIFY.
 * Confidence must exceed 0.8 for hard mode (EXECUTE/PREPARE); otherwise CLARIFY.
 */

export type IntentMode = 'EXECUTE' | 'PREPARE' | 'THINK' | 'CLARIFY'

export interface IntentScores {
  explicit_action_score: number
  planning_score: number
  analysis_score: number
  ambiguous_score: number
}

export interface IntentEngineResult {
  mode: IntentMode
  confidence: number
  scores: IntentScores
  reasoning: string
}

// Execution: explicit action + target (recipient/platform/doc) => EXECUTE. Action without target => CLARIFY.
const EXPLICIT_ACTION_PATTERNS = [
  /\b(send|post|submit|book|schedule|message|publish|share|invite|upload|execute|run|do it|go ahead|proceed|apply)\b/i,
  /\b(email|call|text|dm|tweet)\s+(the|my|our|to)\b/i,
  /\b(create|set up|fill out)\s+(a |an |the )?(calendar|meeting|event|form)\b/i,
  // Clear execution with target (strong signal)
  /\bsend\s+(email|message)\s+(\w+\s+)?to\b/i, // "send email to X", "send email 1 to X"
  /\bbook\s+(a\s+)?meeting\s+(with|for)\b/i,
  /\bschedule\s+(a\s+)?(call|meeting)\s+(with|for)\b/i,
  /\bpost\s+(this\s+)?on\s+(linkedin|twitter|facebook|slack)\b/i,
  /\bsend\s+this\s+to\s+\d+\s+leads\b/i,
  /\bsend\s+this\s+(?:\w+\s+)*to\s+\d+\s+leads\b/i, // "send this script to 10 leads"
  /\bapply\s+to\s+\d+\s+jobs\b/i,
  /\bbook\s+(a\s+)?(calendar\s+)?event\s+(for|with)\b/i,
  /\bsubmit\s+(application|form)\s+to\b/i,
  /\bapply\s+(to|on)\b/i,
  // Target-present boost so EXECUTE reaches 0.9 threshold
  /\b(with|to)\s+\S+@\S+/i, // email
  /\b(call|meeting)\s+with\s+\S+/i, // "call with sarah", "meeting with john"
]

// Planning/strategy/campaign/roadmap => PREPARE (must not contain explicit execution verbs in same phrase)
const PLANNING_PATTERNS = [
  /\b(plan|strategy|roadmap|timeline|approach|method|workflow|system|framework|process|project)\b/i,
  /\b(how should i|what's the best way|steps to)\b/i,
  /\b(develop a plan|draft a plan|strategic plan|campaign plan|go-to-market|project plan)\b/i,
  /\b(outline a plan|create a strategy|marketing plan)\b/i,
  /\b(plan|create|develop)\s+(a\s+)?(marketing\s+)?campaign\b/i, // "plan a marketing campaign"
  /\b(outline a workflow|design a process|structure a project|organize a plan|prepare a roadmap|draft a timeline|build a framework|develop a system)\b/i,
  /\b(strategy|plan)\s+(for|my)\s+/i, // "make a strategy for growth", "plan my content calendar"
  /\b(content\s+calendar|plan\s+\d+)\b/i, // "plan my content calendar", "plan 1".."plan 10"
  /\b(outreach\s+plan|create\s+an?\s+outreach\s+plan)\b/i, // "outreach plan", "create an outreach plan"
]

// Analysis/explain/evaluate/compare => THINK
const ANALYSIS_PATTERNS = [
  /\b(analyze|analysis|evaluate|assess|review|examine|study|research|investigate)\b/i,
  /\b(explain|describe|summarize|break down|outline|understand)\b/i,
  /\b(what does|what is|why does|how does)\b/i,
  /\b(compare|evaluate)\b/i,
  /\b(analyze|explain|evaluate|review)\s+(this|that|the)\s+/i, // "analyze this data", "explain the concept"
  /\b(sales\s+script|cover\s+letter|blog\s+post)\b/i,
  /\b(write|create|draft|make|generate)\s+(a\s+)?(sales\s+script|cover\s+letter|blog\s+post|content)\b/i,
  /\b(explain\s+how|outline\s+the\s+process|rewrite|brainstorm)\b/i,
  /\b(find\s+information|study\s+best\s+practices)\b/i,
  /\bcontent\b/i, // "create content 1", "write content"
]

const EXPLICIT_STRONG_WEIGHT = 0.45 // patterns 4+: clear action+target
const EXPLICIT_BASE_WEIGHT = 0.35  // patterns 1–3
const EXPLICIT_TARGET_BOOST = 0.1  // target present (N leads, platform name, etc.)

const EXPLICIT_TARGET_PATTERNS = [
  /\bto\s+\d+\s+leads\b/i,
  /\b(on|to)\s+(linkedin|twitter|facebook|slack|instagram)\b/i,
  /\bto\s+\d+\s+jobs\b/i,
  /\bevent\s+for\s+(tomorrow|next|today)\b/i,
]

/**
 * Compute raw scores in [0, 1] from pattern matches and length.
 */
function computeScores(text: string): IntentScores {
  const t = text.trim().toLowerCase()
  const len = t.length
  let explicit = 0
  let planning = 0
  let analysis = 0
  const explicitBase = EXPLICIT_ACTION_PATTERNS.slice(0, 3)
  const explicitStrong = EXPLICIT_ACTION_PATTERNS.slice(3)
  for (const p of explicitBase) {
    if (p.test(text)) explicit += EXPLICIT_BASE_WEIGHT
  }
  for (const p of explicitStrong) {
    if (p.test(text)) explicit += EXPLICIT_STRONG_WEIGHT
  }
  for (const p of EXPLICIT_TARGET_PATTERNS) {
    if (p.test(text)) explicit += EXPLICIT_TARGET_BOOST
  }
  for (const p of PLANNING_PATTERNS) {
    if (p.test(text)) planning += 0.4
  }
  for (const p of ANALYSIS_PATTERNS) {
    if (p.test(text)) analysis += 0.4
  }
  explicit = Math.min(1, explicit)
  planning = Math.min(1, planning)
  analysis = Math.min(1, analysis)
  const ambiguous = len < 10 ? 0.6 : len < 20 ? 0.3 : 0.1
  return {
    explicit_action_score: explicit,
    planning_score: planning,
    analysis_score: analysis,
    ambiguous_score: ambiguous,
  }
}

const CONFIDENCE_THRESHOLD = 0.8

/**
 * Deterministic mode from scores. Decision table:
 * - EXECUTE if explicit_action_score > 0.8
 * - PREPARE if planning_score > 0.8
 * - THINK if analysis_score > 0.8
 * - CLARIFY otherwise (or when max score < 0.8)
 */
export function scoreIntent(text: string): IntentEngineResult {
  const scores = computeScores(text)
  const { explicit_action_score, planning_score, analysis_score, ambiguous_score } = scores
  const max = Math.max(explicit_action_score, planning_score, analysis_score)
  let mode: IntentMode = 'CLARIFY'
  let confidence = 0.5
  let reasoning = 'Ambiguous or low-confidence input.'

  if (explicit_action_score >= CONFIDENCE_THRESHOLD && explicit_action_score >= planning_score && explicit_action_score >= analysis_score) {
    mode = 'EXECUTE'
    confidence = explicit_action_score
    reasoning = 'Explicit action verbs and targets; routing to EXECUTE.'
  } else if (planning_score >= CONFIDENCE_THRESHOLD && planning_score >= explicit_action_score && planning_score >= analysis_score) {
    mode = 'PREPARE'
    confidence = planning_score
    reasoning = 'Planning/strategy intent; routing to PREPARE.'
  } else if (analysis_score >= CONFIDENCE_THRESHOLD && analysis_score >= explicit_action_score && analysis_score >= planning_score) {
    mode = 'THINK'
    confidence = analysis_score
    reasoning = 'Analysis/explanation intent; routing to THINK.'
  } else if (ambiguous_score > 0.5 || max < CONFIDENCE_THRESHOLD) {
    mode = 'CLARIFY'
    confidence = Math.max(ambiguous_score, 1 - max)
    reasoning = 'Low confidence or ambiguous; routing to CLARIFY.'
  } else {
    mode = max === explicit_action_score ? 'EXECUTE' : max === planning_score ? 'PREPARE' : 'THINK'
    confidence = max
    reasoning = `Highest score ${mode}; confidence ${confidence.toFixed(2)}.`
  }

  return {
    mode,
    confidence,
    scores,
    reasoning,
  }
}
