# PHASE F — TASTE & ORIGINALITY ENGINE

## Overview

The Taste & Originality Engine ensures outputs surpass "correct" and aim for "excellent". It generates multiple options, selects the best, applies user style preferences, and can make outputs more opinionated and creative.

**Key Principle**: Surpass "correct" — aim for excellent.

## Features

### Contrastive Ideation
- Generates multiple distinct variations of content
- Scores each option on originality, quality, opinionatedness, and style match
- Selects the best option based on weighted scores
- Default: 3 options generated

### Opinionated Outputs
- Makes content less generic and more opinionated
- Replaces hedging language with stronger statements
- Adds opinionated phrases when appropriate
- Can be required via `requireOpinionated` config

### Style Priors
- Learns user preferences per domain
- Stores examples of preferred style
- Applies style preferences to generated content
- Strength-based weighting (0.0 - 1.0)

### Creative Risk Mode
- Opt-in mode for more creative outputs
- Removes generic phrases
- Encourages original language and metaphors
- Higher temperature for generation

## Scoring System

### Originality Score
- Detects generic patterns (penalty)
- Rewards unique phrases and creative language
- Range: 0.0 - 1.0

### Quality Score
- Length check (optimal: 50-2000 chars)
- Structure check (paragraphs, lists)
- Clarity check (sentence length)
- Range: 0.0 - 1.0

### Opinionated Score
- Detects opinionated language (reward)
- Detects hedging language (penalty)
- Range: 0.0 - 1.0

### Style Match Score
- Matches content against user style priors
- Weighted by prior strength
- Range: 0.0 - 1.0

### Combined Score
```typescript
combinedScore = 
  originalityScore * originalityWeight +
  qualityScore * qualityWeight +
  opinionatedScore * opinionatedWeight +
  styleMatchScore * styleWeight
```

## Default Weights

- Quality: 0.4 (highest priority)
- Originality: 0.3
- Opinionated: 0.2
- Style: 0.1

## User Configuration

### Taste Config Options
- `useContrastiveIdeation`: Generate multiple options and pick best
- `requireOpinionated`: Make outputs more opinionated
- `applyStylePriors`: Apply learned style preferences
- `creativeRiskMode`: Enable creative risk mode
- Custom weights for each scoring dimension

## Style Priors

### Creating Style Priors
Users can create style priors by providing:
- Domain (e.g., "sales", "technical", "creative")
- Preference description
- Example texts that match the style
- Strength (0.0 - 1.0)

### Example
```typescript
createStylePrior(
  userId,
  "sales",
  "Concise and direct",
  ["Get straight to the point", "No fluff"],
  0.8
)
```

## Integration Points

1. **THINK Mode**: Enhances content generation with taste
2. **Style Learning**: Learns from user feedback and examples
3. **Content Selection**: Uses contrastive ideation when enabled

## Example Scenarios

### Contrastive Ideation
**Input**: "Write a sales email"
**Process**: 
1. Generate 3 distinct variations
2. Score each on originality, quality, opinionatedness, style
3. Select best option
**Output**: Highest-scoring variation

### Opinionated Output
**Before**: "Maybe you should consider this approach."
**After**: "You should use this approach."

### Style Prior Application
**Prior**: "Concise and direct" (strength: 0.8)
**Content**: Automatically adjusted to be more concise and direct

### Creative Risk Mode
**Before**: "It is important to note that..."
**After**: Removed generic phrase, replaced with creative alternative

## Future Enhancements

- Semantic similarity for style matching
- Learning from user corrections
- A/B testing different variations
- Style transfer between domains
- Collaborative style priors (team styles)
