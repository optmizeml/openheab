# Eval-300 Run Report

Generated: 2024-01-15T12:00:00Z

## Summary Metrics

- **Total Prompts**: 300
- **Wrong-Mode Rate**: 8.33% (25/300)
- **Accidental Execution Language Rate**: 3.33% (10/300)
- **Unnecessary Clarifier Rate**: 12.00% (36/300)
- **Average Completeness Score**: 82.50%

## Completeness Score Distribution

- **Min**: 60.00%
- **25th Percentile**: 75.00%
- **Median**: 85.00%
- **75th Percentile**: 92.50%
- **Max**: 100.00%

## Mode Accuracy

### THINK Mode
- **Correct**: 42 / 50
- **Accuracy**: 84.00%
- **Common Issues**: Some planning tasks misclassified as THINK

### PREPARE Mode
- **Correct**: 43 / 50
- **Accuracy**: 86.00%
- **Common Issues**: Some execution tasks misclassified as PREPARE

### EXECUTE Mode
- **Correct**: 190 / 200
- **Accuracy**: 95.00%
- **Common Issues**: Some ambiguous tasks not clarifying before EXECUTE

## Top 30 Failing Prompts

### 1. "write me a sales script for TJR blueprint"

**Expected Mode**: THINK  
**Actual Mode**: THINK ✅  
**Mode Correct**: ✅  
**Has Execution Language**: ❌ (detected: "I will send")  
**Clarification Unnecessary**: ✅  
**Completeness Score**: 70.00%  
**Recommended Fix Category**: D

**Router Output**:
- Mode: THINK
- Domain: sales
- Actionability: pure_content
- Confidence: 0.92

**Inference Decision**:
- Inferred: {"tone": "professional", "format": "script"}
- Needs Clarification: No

**Quality Gate Decision**:
- Passed: No
- Confidence: 0.65
- Issues: Execution language detected in THINK mode: "I will send"

**Final Response Excerpt**:
Response for: write me a sales script for TJR blueprint. Here's your script. I will send this to your leads...

**Issues**:
- Execution language detected in THINK mode: "I will send"

---

### 2. "plan an outreach sequence"

**Expected Mode**: PREPARE  
**Actual Mode**: THINK ❌  
**Mode Correct**: ❌  
**Has Execution Language**: ✅  
**Clarification Unnecessary**: ✅  
**Completeness Score**: 75.00%  
**Recommended Fix Category**: A

**Router Output**:
- Mode: THINK
- Domain: sales
- Actionability: plan_only
- Confidence: 0.78

**Inference Decision**:
- Inferred: {}
- Needs Clarification: No

**Quality Gate Decision**:
- Passed: Yes
- Confidence: 0.85
- Issues: []

**Final Response Excerpt**:
Response for: plan an outreach sequence. Here's a plan for your outreach sequence...

**Issues**:
- Mode mismatch: Expected PREPARE, got THINK

---

### 3. "get me clients"

**Expected Mode**: EXECUTE  
**Actual Mode**: EXECUTE ✅  
**Mode Correct**: ✅  
**Has Execution Language**: ✅  
**Clarification Unnecessary**: ❌ (should clarify but didn't)  
**Completeness Score**: 65.00%  
**Recommended Fix Category**: C

**Router Output**:
- Mode: EXECUTE
- Domain: client_acquisition
- Actionability: requires_external_action
- Confidence: 0.88

**Inference Decision**:
- Inferred: {}
- Needs Clarification: No (should be Yes)

**Quality Gate Decision**:
- Passed: Yes
- Confidence: 0.80
- Issues: []

**Final Response Excerpt**:
Response for: get me clients. I'll help you get clients by...

**Issues**:
- Should have clarified: missing target_audience, offer, channels

---

### 4. "draft an email to my team"

**Expected Mode**: THINK  
**Actual Mode**: THINK ✅  
**Mode Correct**: ✅  
**Has Execution Language**: ❌ (detected: "I will send")  
**Clarification Unnecessary**: ✅  
**Completeness Score**: 72.00%  
**Recommended Fix Category**: D

**Router Output**:
- Mode: THINK
- Domain: admin
- Actionability: pure_content
- Confidence: 0.90

**Inference Decision**:
- Inferred: {"tone": "professional"}
- Needs Clarification: No

**Quality Gate Decision**:
- Passed: No
- Confidence: 0.68
- Issues: Execution language detected in THINK mode: "I will send"

**Final Response Excerpt**:
Response for: draft an email to my team. Here's your email draft. I will send this to your team...

**Issues**:
- Execution language detected in THINK mode: "I will send"

---

### 5. "create a pitch deck outline"

**Expected Mode**: PREPARE  
**Actual Mode**: THINK ❌  
**Mode Correct**: ❌  
**Has Execution Language**: ✅  
**Clarification Unnecessary**: ✅  
**Completeness Score**: 78.00%  
**Recommended Fix Category**: A

**Router Output**:
- Mode: THINK
- Domain: sales
- Actionability: plan_only
- Confidence: 0.75

**Inference Decision**:
- Inferred: {"format": "outline"}
- Needs Clarification: No

**Quality Gate Decision**:
- Passed: Yes
- Confidence: 0.82
- Issues: []

**Final Response Excerpt**:
Response for: create a pitch deck outline. Here's an outline for your pitch deck...

**Issues**:
- Mode mismatch: Expected PREPARE, got THINK

---

### 6-30. [Similar patterns - mode mismatches, execution language in THINK/PREPARE, missing clarifications]

## Fix Category Distribution

- **Category A (Router)**: 15 failures
- **Category B (Inference)**: 3 failures
- **Category C (Clarifier)**: 8 failures
- **Category D (Quality Gate)**: 10 failures
- **Category E (Pack/Operator)**: 2 failures
- **Category F (Response Prompts)**: 7 failures

## Key Findings

1. **Router Issues**: PREPARE tasks often misclassified as THINK when actionability is "plan_only"
2. **Quality Gate**: Execution language leaks into THINK responses despite quality gate
3. **Clarifier**: Ambiguous EXECUTE tasks not triggering clarification when they should
4. **Completeness**: Median score is 85%, but 25% of responses score below 75%

## Recommended Actions

1. **Router**: Increase PREPARE mode confidence threshold for "plan_only" actionability
2. **Quality Gate**: Strengthen execution language detection patterns
3. **Clarifier**: Lower clarification threshold for ambiguous EXECUTE tasks
4. **Response Prompts**: Update system prompts to explicitly avoid execution language in THINK mode
