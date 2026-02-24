# PHASE D — USER CONSTITUTION ENGINE (HARD RULES)

## Overview

The User Constitution Engine allows users to define absolute rules that override system behavior. These rules are hard constraints that cannot be violated, even by planners, operators, or inference systems.

**Key Principle**: Rules override everything — planners, operators, inference.

## Rule Types

### Execution Rules
- Control what actions can be executed
- Example: "Never send emails without approval"
- Example: "Never execute high-risk actions"

### Content Rules
- Control content generation
- Example: "Never oversimplify technical topics"
- Example: "Always include code examples"

### Tone Rules
- Control tone and style
- Example: "Never sound salesy"
- Example: "Always be concise"

### Safety Rules
- Control safety-related behavior
- Example: "Never execute without confirmation"
- Example: "Always check for high-risk actions"

## Rule Priority Levels

1. **Critical**: Violations trigger immediate rollback
2. **High**: Violations trigger correction
3. **Medium**: Violations trigger warning
4. **Low**: Violations logged but not blocked

## Rule Storage

- Stored per user with versioning
- Rules can be enabled/disabled
- Trigger count tracked for analytics
- Last triggered timestamp recorded

## Enforcement

### Plan Enforcement
- Checks execution plans before execution
- Critical violations trigger rollback
- Plan is rejected if rules violated

### Content Enforcement
- Checks generated content
- Violations trigger content regeneration or correction
- Apology message added if violation detected

### Violation Detection

#### Execution Violations
- Email sending without approval
- High-risk actions
- Unauthorized execution modes

#### Content Violations
- Salesy language detection
- Oversimplification detection
- Pattern matching for custom rules

#### Tone Violations
- Salesy patterns: "limited time", "act now", "special offer"
- Oversimplification patterns: "it's easy", "just", "simply"

## Rule Creation

Users can create rules by:
1. Explicit rule statements: "Never send emails without approval"
2. Natural language: "Rule: Don't sound salesy"
3. Constitution commands: "Constitution: Always be concise"

Rules are automatically categorized and prioritized based on keywords.

## Violation Handling

### Critical Violations
- Immediate rollback
- Apology message
- Action blocked

### Non-Critical Violations
- Warning message
- Content correction attempted
- Action may proceed with correction

## Integration Points

1. **Before Execution Plans**: Rules checked before plan execution
2. **After Content Generation**: Rules checked after content generation
3. **Rule Definition**: Rules can be created from user messages

## Example Scenarios

### Email Rule Violation
**Rule**: "Never send emails without approval"
**Plan**: Contains email.send action
**Result**: Plan rejected, rollback triggered, apology: "I apologize. I violated your rule: 'Never send emails without approval'. I've rolled back this action."

### Salesy Tone Violation
**Rule**: "Never sound salesy"
**Content**: "Limited time offer! Act now!"
**Result**: Content flagged, regeneration triggered, apology added

### Oversimplification Violation
**Rule**: "Never oversimplify technical topics"
**Content**: "It's easy, just do this..."
**Result**: Content flagged, more detailed version generated

## Rules Override Hierarchy

1. **User Rules** (highest priority)
2. Judgment Engine
3. Confidence Control
4. Default Behavior

## Future Enhancements

- Rule templates for common patterns
- Rule suggestions based on user corrections
- Rule conflict detection
- Rule effectiveness analytics
- Rule sharing between users
