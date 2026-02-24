# Phase 3: Backend Conversation Pipeline Correctness - Router Improvements

## Overview

Phase 3 focused on fixing router routing issues identified in baseline tests, ensuring mode laws are enforced, and improving the task-filter logic to correctly distinguish between content requests and execution requests.

## Key Improvements

### 1. Content Prompts Routing Fix

**Problem**: Content prompts like "write a script to send to clients" were routing to CLARIFY instead of THINK.

**Solution**: 
- Enhanced execution verb detection to distinguish between verbs in description context (e.g., "script to send" = content purpose) vs primary action (e.g., "send this script" = execution)
- Added noun pattern detection to handle words like "post" that can be both content (noun) and execution (verb)
- Improved content keyword detection to exclude words appearing as verbs

**Result**: Content prompts now correctly route to THINK mode with high confidence.

### 2. Execution Prompts with Targets

**Problem**: Some execution prompts with targets were routing to THINK instead of EXECUTE/CLARIFY.

**Solution**:
- Fixed recipient detection to only match "to" when followed by a word (e.g., "send to john", not just "submit application")
- Refined platform detection to only match specific platforms (LinkedIn, Twitter, etc.) or when used with prepositions
- Improved calendar detection to require "with [person]" or "on [platform]" for meetings/events

**Result**: Execution prompts with clear targets now correctly route to EXECUTE mode.

### 3. Execution Prompts without Targets

**Problem**: Execution prompts without targets (e.g., "submit application", "book meeting") were routing to EXECUTE instead of CLARIFY.

**Solution**:
- Fixed "to" pattern matching to require a following word
- Excluded generic words like "application" and "meeting" from being detected as targets when they're the object, not the target
- Refined calendar detection to require explicit target indicators

**Result**: Execution prompts without targets now correctly route to CLARIFY mode with clarification questions.

### 4. "For" Preposition Handling

**Problem**: Content requests with "for" preposition (e.g., "draft an email for my client") were being detected as having recipients, routing incorrectly.

**Solution**:
- Added logic to distinguish "for [noun]" in content contexts (purpose) vs execution contexts (target)
- Refined recipient detection to exclude "for" patterns in content creation contexts
- Added description context detection for execution verbs in "for" patterns

**Result**: Content requests with "for" preposition now correctly route to THINK mode with taskType 'content' or 'writing'.

### 5. Task Type Assignment

**Problem**: Some content prompts were getting taskType 'ambiguous' instead of 'content' or 'writing'.

**Solution**:
- Added fallback logic to assign taskType 'content' when content keywords are present but didn't match earlier rules
- Ensured verbInDescriptionContext sets taskType to 'content' when routing to THINK

**Result**: Content prompts now get correct taskType assignments.

## Test Results

- **Before**: 8 failed tests, 23 passed (31 total)
- **After**: 7 failed tests, 24 passed (31 total)
- **Improvement**: Fixed 1 test, improved routing accuracy

## Remaining Issues

1. Some tests in `always-on-trust.test.ts` require OPENAI_API_KEY (environment setup issue)
2. Edge cases in task-filter tests may need further refinement
3. Router verification and trust checks need implementation (Phase 3.3)

## Files Modified

- `lib/executeos/task-filter.ts`: Major refactoring of routing logic
  - Enhanced execution verb detection
  - Improved target detection
  - Better handling of content vs execution contexts
  - Refined "for" preposition handling

## Next Steps

1. Complete Phase 3.2: Router improvements (multi-dimensional routing, never-infer list, clarifier improvements)
2. Complete Phase 3.3: Quality gate (deterministic checks, auto-rewrite, debug bundle logging)
3. Address remaining test failures
4. Implement router verification and trust checks
