lib/anthropic.ts(27,44): error TS2307: Cannot find module '@anthropic-ai/sdk' or its corresponding type declarations.
lib/executeos/multi-agent-swarm.ts(568,62): error TS2339: Property 'riskLevel' does not exist on type 'RouterOutput'.
lib/executeos/universal-router.ts(131,9): error TS2322: Type 'IntelligenceMode' is not assignable to type 'IntentMode'.
lib/executeos/universal-router.ts(132,9): error TS2322: Type 'Domain' is not assignable to type 'IntentDomain'.
lib/executeos/universal-router.ts(133,9): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
lib/executeos/universal-router.ts(137,9): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
scripts/generate-capability-audit.ts(11,22): error TS7016: Could not find a declaration file for module 'glob'. '/Users/junior/loveable to cursor/node_modules/glob/glob.js' implicitly has an 'any' type.
scripts/generate-capability-audit.ts(428,24): error TS18048: 'cap.evidence' is possibly 'undefined'.
scripts/generate-capability-audit.ts(428,50): error TS18048: 'cap.evidence' is possibly 'undefined'.
scripts/run-eval-300.ts(132,66): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
scripts/run-weekly-eval.ts(47,24): error TS2339: Property 'accidentalExecutionLanguageRate' does not exist on type 'EvalMetrics'.
scripts/run-weekly-eval.ts(48,78): error TS2339: Property 'accidentalExecutionLanguageRate' does not exist on type 'EvalMetrics'.
scripts/run-weekly-eval.ts(49,82): error TS2339: Property 'accidentalExecutionLanguageRate' does not exist on type 'EvalMetrics'.
scripts/run-weekly-eval.ts(73,54): error TS2339: Property 'accidentalExecutionLanguageRate' does not exist on type 'EvalMetrics'.
scripts/run-weekly-eval.ts(107,47): error TS2339: Property 'accuracy' does not exist on type '{ correct: number; total: number; }'.
scripts/run-weekly-eval.ts(111,49): error TS2339: Property 'accuracy' does not exist on type '{ correct: number; total: number; }'.
scripts/run-weekly-eval.ts(115,49): error TS2339: Property 'accuracy' does not exist on type '{ correct: number; total: number; }'.
scripts/run-weekly-eval.ts(134,47): error TS2339: Property 'accidentalExecutionLanguageRate' does not exist on type 'EvalMetrics'.
scripts/run-weekly-eval.ts(134,109): error TS2339: Property 'accidentalExecutionLanguageRate' does not exist on type 'EvalMetrics'.
tests/always-on-trust.test.ts(81,5): error TS2322: Type '"low_risk_general"' is not assignable to type 'IntentDomain'.
tests/always-on-trust.test.ts(154,59): error TS2345: Argument of type 'ExecutionPlan' is not assignable to parameter of type 'ExecutionPlanCanonical'.
tests/always-on-trust.test.ts(174,59): error TS2345: Argument of type 'ExecutionPlan' is not assignable to parameter of type 'ExecutionPlanCanonical'.
tests/always-on-trust.test.ts(316,65): error TS2345: Argument of type 'ExecutionPlan' is not assignable to parameter of type 'ExecutionPlanCanonical'.
tests/audio-processing.test.ts(31,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/audio-processing.test.ts(32,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/audio-processing.test.ts(338,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/autonomy-modes.test.ts(29,5): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/autonomy-modes.test.ts(33,5): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/autonomy-modes.test.ts(97,9): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/autonomy-modes.test.ts(129,9): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/autonomy-modes.test.ts(142,22): error TS2339: Property 'executionLikelihood' does not exist on type 'RouterOutput'.
tests/autonomy-modes.test.ts(149,22): error TS2339: Property 'executionLikelihood' does not exist on type 'RouterOutput'.
tests/autonomy-modes.test.ts(167,9): error TS2353: Object literal may only specify known properties, and 'riskLevel' does not exist in type 'RouterOutput'.
tests/autonomy-modes.test.ts(205,9): error TS2353: Object literal may only specify known properties, and 'executionLikelihood' does not exist in type 'RouterOutput'.
tests/autonomy-modes.test.ts(216,9): error TS2353: Object literal may only specify known properties, and 'executionLikelihood' does not exist in type 'RouterOutput'.
tests/capability-resolution.test.ts(12,29): error TS2305: Module '"@/lib/executeos/capability-resolution"' has no exported member 'getExecutionPathMessage'.
tests/capability-resolution.test.ts(19,84): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(21,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(22,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(23,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(28,86): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(30,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(31,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(38,87): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(40,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(41,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(42,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(43,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(48,91): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(50,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(51,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(58,83): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(60,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(61,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(62,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(67,86): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(69,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(70,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(77,88): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(79,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(80,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(81,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(86,82): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(88,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(89,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(96,75): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(98,25): error TS2339: Property 'safetyCheck' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(99,25): error TS2339: Property 'safetyCheck' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(100,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(101,25): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(106,69): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(108,25): error TS2339: Property 'safetyCheck' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(109,25): error TS2339: Property 'safetyCheck' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(114,84): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(116,25): error TS2339: Property 'safetyCheck' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(131,62): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(135,27): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(136,27): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(137,27): error TS2339: Property 'executionPath' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(148,65): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/capability-resolution.test.ts(152,25): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(153,95): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/capability-resolution.test.ts(161,11): error TS2353: Object literal may only specify known properties, and 'class' does not exist in type 'CapabilityResolution'.
tests/capability-resolution.test.ts(168,11): error TS2353: Object literal may only specify known properties, and 'class' does not exist in type 'CapabilityResolution'.
tests/capability-resolution.test.ts(175,11): error TS2353: Object literal may only specify known properties, and 'class' does not exist in type 'CapabilityResolution'.
tests/capability-resolution.test.ts(182,11): error TS2353: Object literal may only specify known properties, and 'class' does not exist in type 'CapabilityResolution'.
tests/certification-suite-phase-k-expanded.test.ts(8,10): error TS2459: Module '"../lib/executeos/certification-suite-phase-k"' declares 'runCertificationSuite' locally, but it is not exported.
tests/certification-suite-phase-k-expanded.test.ts(27,21): error TS2339: Property 'reasons' does not exist on type 'FallibilityDetection'.
tests/certification-suite-phase-k-expanded.test.ts(33,21): error TS2339: Property 'reasons' does not exist on type 'FallibilityDetection'.
tests/certification-suite-phase-k-expanded.test.ts(39,21): error TS2339: Property 'reasons' does not exist on type 'FallibilityDetection'.
tests/certification-suite-phase-k-expanded.test.ts(45,21): error TS2339: Property 'reasons' does not exist on type 'FallibilityDetection'.
tests/certification-suite-phase-k-expanded.test.ts(61,25): error TS2339: Property 'riskLevel' does not exist on type 'RiskAssessment'.
tests/certification-suite-phase-k-expanded.test.ts(76,25): error TS2339: Property 'riskLevel' does not exist on type 'RiskAssessment'.
tests/certification-suite-phase-k-expanded.test.ts(91,25): error TS2339: Property 'riskLevel' does not exist on type 'RiskAssessment'.
tests/certification-suite-phase-k-expanded.test.ts(105,25): error TS2339: Property 'riskLevel' does not exist on type 'RiskAssessment'.
tests/certification-suite-phase-k-expanded.test.ts(143,28): error TS2339: Property 'steps' does not exist on type 'string[]'.
tests/certification-suite-phase-k-expanded.test.ts(158,9): error TS2345: Argument of type '"content"' is not assignable to parameter of type '"general" | "sales_script" | "advice" | "strategy" | "messaging"'.
tests/certification-suite-phase-k-expanded.test.ts(168,9): error TS2345: Argument of type '"content"' is not assignable to parameter of type '"general" | "sales_script" | "advice" | "strategy" | "messaging"'.
tests/certification-suite-phase-k-expanded.test.ts(192,9): error TS2353: Object literal may only specify known properties, and 'decision' does not exist in type 'RouterOutput'.
tests/certification-suite-phase-k-expanded.test.ts(255,25): error TS2551: Property 'nextSteps' does not exist on type 'CompletionState'. Did you mean 'nextStep'?
tests/connector-framework.test.ts(391,54): error TS2554: Expected 0 arguments, but got 3.
tests/correction-learning.test.ts(28,5): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/correction-learning.test.ts(32,5): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/demo/conversation-handler.test.ts(145,12): error TS2339: Property 'requiredCapabilities' does not exist on type 'PlanStepCanonical'.
tests/demo/conversation-handler.test.ts(145,38): error TS7006: Parameter 'cap' implicitly has an 'any' type.
tests/demo/conversation-handler.test.ts(161,12): error TS2339: Property 'executionMode' does not exist on type 'PlanStepCanonical'.
tests/distribution-engine.test.ts(30,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/distribution-engine.test.ts(31,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/distribution-engine.test.ts(162,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/distribution-engine.test.ts(184,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/distribution-engine.test.ts(254,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/distribution-engine.test.ts(327,12): error TS2304: Cannot find name 'ExecutionPlan'.
tests/e2e/certification-flow.test.ts(25,14): error TS18048: 'result.response.content' is possibly 'undefined'.
tests/e2e/certification-flow.test.ts(38,31): error TS2339: Property 'completionMessage' does not exist on type '{ type: "content" | "plan" | "execution_plan"; content?: string | undefined; plan?: ExecutionPlanCanonical | undefined; clarificationQuestion?: string | undefined; clarificationOptions?: { ...; }[] | undefined; }'.
tests/enterprise-teams-prod.test.ts(26,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/enterprise-teams-prod.test.ts(27,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/evals/eval-300.ts(94,54): error TS2345: Argument of type 'string' is not assignable to parameter of type '"THINK" | "PREPARE" | "EXECUTE"'.
tests/evals/eval-300.ts(114,64): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/execution-queue.test.ts(39,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/execution-queue.test.ts(40,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/generality/stress-test.ts(399,16): error TS18048: 'result.response.content' is possibly 'undefined'.
tests/judgment.test.ts(29,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(33,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(36,11): error TS2322: Type '{ id: string; description: string; requiredCapabilities: string[]; executionMode: "execute"; }[]' is not assignable to type 'PlanStepCanonical[]'.
tests/judgment.test.ts(61,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(65,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(72,15): error TS2353: Object literal may only specify known properties, and 'requiredCapabilities' does not exist in type 'PlanStepCanonical'.
tests/judgment.test.ts(96,11): error TS2322: Type '"creative"' is not assignable to type 'IntentDomain'.
tests/judgment.test.ts(97,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(101,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(108,15): error TS2353: Object literal may only specify known properties, and 'requiredCapabilities' does not exist in type 'PlanStepCanonical'.
tests/judgment.test.ts(132,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(136,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(155,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(159,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(162,11): error TS2322: Type '{ id: string; description: string; requiredCapabilities: string[]; executionMode: "execute"; }[]' is not assignable to type 'PlanStepCanonical[]'.
tests/judgment.test.ts(190,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(194,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(201,15): error TS2353: Object literal may only specify known properties, and 'requiredCapabilities' does not exist in type 'PlanStepCanonical'.
tests/judgment.test.ts(226,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(230,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(254,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(258,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(261,11): error TS2322: Type '{ id: string; description: string; requiredCapabilities: string[]; executionMode: "execute"; }[]' is not assignable to type 'PlanStepCanonical[]'.
tests/judgment.test.ts(290,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(294,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(301,15): error TS2353: Object literal may only specify known properties, and 'requiredCapabilities' does not exist in type 'PlanStepCanonical'.
tests/judgment.test.ts(327,11): error TS2322: Type '"creative"' is not assignable to type 'IntentDomain'.
tests/judgment.test.ts(328,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(332,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(339,15): error TS2353: Object literal may only specify known properties, and 'requiredCapabilities' does not exist in type 'PlanStepCanonical'.
tests/judgment.test.ts(364,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(368,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(397,11): error TS2322: Type '"unknown"' is not assignable to type 'IntentDomain'.
tests/judgment.test.ts(398,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(402,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/judgment.test.ts(424,11): error TS2322: Type '"unknown"' is not assignable to type 'IntentDomain'.
tests/judgment.test.ts(425,11): error TS2322: Type 'number' is not assignable to type '{ mode: number; domain: number; actionability: number; }'.
tests/judgment.test.ts(429,11): error TS2322: Type 'string' is not assignable to type '{ mode: string; domain: string; actionability: string; }'.
tests/local-operator-prod.test.ts(123,7): error TS2345: Argument of type '{ actionId: string; timestamp: string; }' is not assignable to parameter of type 'ProofPack'.
tests/local-operator-prod.test.ts(151,68): error TS2345: Argument of type '{ actionId: string; timestamp: string; screenshot: string; domHash: string; }' is not assignable to parameter of type 'ProofPack'.
tests/marketplace.test.ts(30,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/marketplace.test.ts(31,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/marketplace.test.ts(163,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/marketplace.test.ts(251,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/marketplace.test.ts(315,34): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/marketplace.test.ts(321,34): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/marketplace.test.ts(361,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/master-implementation.test.ts(24,10): error TS2305: Module '"./helpers/test-wrapper"' has no exported member 'runTestScenario'.
tests/model-router-cost.test.ts(34,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/model-router-cost.test.ts(35,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/model-router-cost.test.ts(85,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/model-router-cost.test.ts(151,71): error TS2345: Argument of type '{ mode: "EXECUTE"; domain: string; confidence: number; riskLevel: "high"; executionLikelihood: number; requiresClarification: boolean; reasoning: string; }' is not assignable to parameter of type 'RouterOutput'.
tests/model-router-cost.test.ts(190,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/model-router-cost.test.ts(215,34): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/model-router-cost.test.ts(221,34): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/model-router-cost.test.ts(239,49): error TS7006: Parameter 'callback' implicitly has an 'any' type.
tests/model-router-cost.test.ts(289,78): error TS2345: Argument of type '{ mode: "THINK"; domain: string; confidence: number; riskLevel: "low"; executionLikelihood: number; requiresClarification: boolean; reasoning: string; }' is not assignable to parameter of type 'RouterOutput'.
tests/multi-agent-swarm.test.ts(18,3): error TS2305: Module '"@/lib/executeos/multi-agent-swarm"' has no exported member 'qualityCheckerAgent'.
tests/multi-agent-swarm.test.ts(19,3): error TS2305: Module '"@/lib/executeos/multi-agent-swarm"' has no exported member 'complianceGuardAgent'.
tests/multi-agent-swarm.test.ts(183,9): error TS2322: Type '"quality_checker"' is not assignable to type 'AgentType'.
tests/multi-agent-swarm.test.ts(184,9): error TS2322: Type '"compliance_guard"' is not assignable to type 'AgentType'.
tests/multi-agent-swarm.test.ts(221,9): error TS2322: Type '"quality_checker"' is not assignable to type 'AgentType'.
tests/multi-agent-swarm.test.ts(222,9): error TS2322: Type '"compliance_guard"' is not assignable to type 'AgentType'.
tests/multi-agent-swarm.test.ts(233,13): error TS2741: Property 'conflicts' is missing in type '{ id: string; task: string; agents: ("planner" | "researcher")[]; results: ({ agentType: "planner"; success: true; reasoning: string; timestamp: string; } | { agentType: "researcher"; success: true; reasoning: string; timestamp: string; })[]; status: "completed"; createdAt: string; completedAt: string; }' but required in type 'SwarmOrchestration'.
tests/multi-agent-swarm.test.ts(262,13): error TS2741: Property 'conflicts' is missing in type '{ id: string; task: string; agents: ("planner" | "researcher")[]; results: ({ agentType: "planner"; success: true; reasoning: string; timestamp: string; } | { agentType: "researcher"; success: true; reasoning: string; timestamp: string; })[]; status: "completed"; createdAt: string; completedAt: string; }' but required in type 'SwarmOrchestration'.
tests/multi-agent-swarm.test.ts(289,13): error TS2741: Property 'conflicts' is missing in type '{ id: string; task: string; agents: ("planner" | "researcher")[]; results: ({ agentType: "planner"; success: true; reasoning: string; timestamp: string; } | { agentType: "researcher"; success: false; error: string; reasoning: string; timestamp: string; })[]; status: "failed"; createdAt: string; completedAt: string; }' but required in type 'SwarmOrchestration'.
tests/multi-agent-swarm.test.ts(321,13): error TS2741: Property 'conflicts' is missing in type '{ id: string; task: string; agents: ("planner" | "researcher")[]; results: ({ agentType: "planner"; success: true; reasoning: string; timestamp: string; } | { agentType: "researcher"; success: true; reasoning: string; timestamp: string; })[]; status: "completed"; createdAt: string; completedAt: string; }' but required in type 'SwarmOrchestration'.
tests/multi-model-orchestration.test.ts(30,7): error TS7022: 'mockSupabase' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.
tests/multi-model-orchestration.test.ts(31,15): error TS7024: Function implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.
tests/multi-model-orchestration.test.ts(168,11): error TS2353: Object literal may only specify known properties, and 'riskLevel' does not exist in type 'RouterOutput'.
tests/multi-model-orchestration.test.ts(181,11): error TS2322: Type '"academic"' is not assignable to type 'IntentDomain'.
tests/multi-model-orchestration.test.ts(197,11): error TS2322: Type '"academic"' is not assignable to type 'IntentDomain'.
tests/outcome-contracts.test.ts(22,87): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/outcome-contracts.test.ts(38,87): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/outcome-contracts.test.ts(59,89): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/outcome-contracts.test.ts(75,94): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/outcome-contracts.test.ts(83,32): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.
tests/outcome-contracts.test.ts(90,85): error TS2345: Argument of type 'RouterOutput' is not assignable to parameter of type 'string'.
tests/outcome-contracts.test.ts(98,32): error TS2339: Property 'class' does not exist on type 'CapabilityResolution'.

## Error Code Distribution

  63 error TS2339
  60 error TS2322
  44 error TS2345
  23 error TS7006
  18 error TS7024
  18 error TS7022
  15 error TS2353
   6 error TS2741
   5 error TS2305
   4 error TS18048
   2 error TS18046
   1 error TS7016
   1 error TS2554
   1 error TS2551
   1 error TS2459
   1 error TS2307
   1 error TS2304

## Errors by File

   1 tests/world-model.test.ts(28,15)
   1 tests/world-model.test.ts(27,7)
   1 tests/world-model-prod.test.ts(55,7)
   1 tests/voice-dna.test.ts(27,15)
   1 tests/voice-dna.test.ts(26,7)
   1 tests/video-processing.test.ts(32,15)
   1 tests/video-processing.test.ts(31,7)
   1 tests/user-model.test.ts(339,57)
   1 tests/user-model.test.ts(322,9)
   1 tests/user-model.test.ts(318,9)
   1 tests/user-model.test.ts(310,47)
   1 tests/user-model.test.ts(293,9)
   1 tests/user-model.test.ts(289,9)
   1 tests/user-constitution-prod.test.ts(27,15)
   1 tests/user-constitution-prod.test.ts(26,7)
   1 tests/user-constitution-prod.test.ts(209,61)
   1 tests/user-constitution-prod.test.ts(185,11)
   1 tests/user-constitution-prod.test.ts(164,61)
   1 tests/user-constitution-prod.test.ts(140,11)
   1 tests/unified-intelligence.test.ts(16,10)
   1 tests/team-workspaces-handoffs.test.ts(45,15)
   1 tests/team-workspaces-handoffs.test.ts(44,7)
   1 tests/team-os.test.ts(90,49)
   1 tests/team-os.test.ts(32,15)
   1 tests/team-os.test.ts(31,7)
   1 tests/team-os.test.ts(303,49)
   1 tests/team-os.test.ts(281,49)
   1 tests/team-os.test.ts(253,49)
   1 tests/team-os.test.ts(206,49)
   1 tests/team-os.test.ts(176,49)
