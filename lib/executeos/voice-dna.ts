/**
 * Style & Voice DNA
 * 
 * PHASE 6 — STYLE & VOICE DNA
 * 
 * Implement Writing DNA:
 * - Ingest user writing samples
 * - Infer tone, length, formality, rhythm
 * - Enforce voice consistently
 * 
 * Support:
 * - Personal voice
 * - Company brand voice
 * - Style lock ("always write like this")
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface VoiceProfile {
  id: string
  userId: string
  name: string
  type: 'personal' | 'brand' | 'custom'
  tone: 'formal' | 'casual' | 'professional' | 'friendly' | 'authoritative' | 'conversational'
  formality: number // 0-1 scale (0 = very casual, 1 = very formal)
  averageLength: 'short' | 'medium' | 'long'
  rhythm: 'fast' | 'moderate' | 'deliberate'
  sentenceStructure: 'simple' | 'moderate' | 'complex'
  vocabulary: 'simple' | 'moderate' | 'sophisticated'
  punctuation: 'minimal' | 'standard' | 'liberal'
  useOfEmojis: 'none' | 'rare' | 'occasional' | 'frequent'
  useOfContractions: 'never' | 'rare' | 'sometimes' | 'always'
  activeVoice: number // 0-1 scale (0 = mostly passive, 1 = mostly active)
  examples: string[]
  createdAt: string
  updatedAt: string
}

export interface WritingSample {
  id: string
  userId: string
  voiceProfileId?: string
  content: string
  source?: string // e.g., "email", "blog_post", "social_media"
  createdAt: string
}

export interface VoiceAnalysis {
  tone: string
  formality: number
  averageLength: 'short' | 'medium' | 'long'
  rhythm: 'fast' | 'moderate' | 'deliberate'
  sentenceStructure: 'simple' | 'moderate' | 'complex'
  vocabulary: 'simple' | 'moderate' | 'sophisticated'
  punctuation: 'minimal' | 'standard' | 'liberal'
  useOfEmojis: 'none' | 'rare' | 'occasional' | 'frequent'
  useOfContractions: 'never' | 'rare' | 'sometimes' | 'always'
  activeVoice: number
  confidence: number
  reasoning: string
}

/**
 * Analyze writing sample to extract voice DNA
 */
export async function analyzeWritingSample(
  content: string,
  userId: string
): Promise<VoiceAnalysis> {
  const openai = getOpenAIClient()

  const prompt = `Analyze this writing sample and extract the voice DNA characteristics.

Writing Sample:
${content}

Analyze and return JSON with:
{
  "tone": "formal" | "casual" | "professional" | "friendly" | "authoritative" | "conversational",
  "formality": 0.0-1.0 (0 = very casual, 1 = very formal),
  "averageLength": "short" | "medium" | "long" (based on sentence/paragraph length),
  "rhythm": "fast" | "moderate" | "deliberate" (pace of writing),
  "sentenceStructure": "simple" | "moderate" | "complex",
  "vocabulary": "simple" | "moderate" | "sophisticated",
  "punctuation": "minimal" | "standard" | "liberal",
  "useOfEmojis": "none" | "rare" | "occasional" | "frequent",
  "useOfContractions": "never" | "rare" | "sometimes" | "always",
  "activeVoice": 0.0-1.0 (0 = mostly passive, 1 = mostly active),
  "confidence": 0.0-1.0 (how confident you are in this analysis),
  "reasoning": "Brief explanation of the analysis"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a writing style analyst. Analyze writing samples to extract voice characteristics. Always output valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error('No content returned from analysis')
    }

    return JSON.parse(content) as VoiceAnalysis
  } catch (error) {
    console.warn('Failed to analyze writing sample:', error)
    // Return default analysis
    return {
      tone: 'professional',
      formality: 0.5,
      averageLength: 'medium',
      rhythm: 'moderate',
      sentenceStructure: 'moderate',
      vocabulary: 'moderate',
      punctuation: 'standard',
      useOfEmojis: 'none',
      useOfContractions: 'sometimes',
      activeVoice: 0.7,
      confidence: 0.3,
      reasoning: 'Default analysis due to error',
    }
  }
}

/**
 * Create or update voice profile from writing samples
 */
export async function createVoiceProfile(
  userId: string,
  name: string,
  type: 'personal' | 'brand' | 'custom',
  samples: string[]
): Promise<VoiceProfile> {
  const supabase = await createClient()

  // Analyze all samples
  const analyses: VoiceAnalysis[] = []
  for (const sample of samples) {
    const analysis = await analyzeWritingSample(sample, userId)
    analyses.push(analysis)
  }

  // Aggregate analyses (average for numeric, most common for categorical)
  const aggregated = aggregateAnalyses(analyses)

  const voiceProfile: VoiceProfile = {
    id: `voice_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    name,
    type,
    tone: aggregated.tone as any,
    formality: aggregated.formality,
    averageLength: aggregated.averageLength,
    rhythm: aggregated.rhythm,
    sentenceStructure: aggregated.sentenceStructure,
    vocabulary: aggregated.vocabulary,
    punctuation: aggregated.punctuation,
    useOfEmojis: aggregated.useOfEmojis,
    useOfContractions: aggregated.useOfContractions,
    activeVoice: aggregated.activeVoice,
    examples: samples.slice(0, 5), // Keep first 5 examples
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  try {
    await supabase.from('voice_profiles').insert({
      id: voiceProfile.id,
      user_id: userId,
      name,
      type,
      tone: voiceProfile.tone,
      formality: voiceProfile.formality,
      average_length: voiceProfile.averageLength,
      rhythm: voiceProfile.rhythm,
      sentence_structure: voiceProfile.sentenceStructure,
      vocabulary: voiceProfile.vocabulary,
      punctuation: voiceProfile.punctuation,
      use_of_emojis: voiceProfile.useOfEmojis,
      use_of_contractions: voiceProfile.useOfContractions,
      active_voice: voiceProfile.activeVoice,
      examples: voiceProfile.examples,
      created_at: voiceProfile.createdAt,
      updated_at: voiceProfile.updatedAt,
    })

    // Store writing samples
    for (const sample of samples) {
      await supabase.from('writing_samples').insert({
        id: `sample_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        user_id: userId,
        voice_profile_id: voiceProfile.id,
        content: sample,
        created_at: new Date().toISOString(),
      })
    }
  } catch (error) {
    console.warn('Failed to create voice profile:', error)
  }

  return voiceProfile
}

/**
 * Aggregate multiple analyses into a single profile
 */
function aggregateAnalyses(analyses: VoiceAnalysis[]): VoiceAnalysis {
  if (analyses.length === 0) {
    throw new Error('Cannot aggregate empty analyses')
  }

  if (analyses.length === 1) {
    return analyses[0]
  }

  // Average numeric values
  const formality = analyses.reduce((sum, a) => sum + a.formality, 0) / analyses.length
  const activeVoice = analyses.reduce((sum, a) => sum + a.activeVoice, 0) / analyses.length
  const confidence = analyses.reduce((sum, a) => sum + a.confidence, 0) / analyses.length

  // Most common categorical values
  const toneCounts = new Map<string, number>()
  const lengthCounts = new Map<string, number>()
  const rhythmCounts = new Map<string, number>()
  const structureCounts = new Map<string, number>()
  const vocabCounts = new Map<string, number>()
  const punctCounts = new Map<string, number>()
  const emojiCounts = new Map<string, number>()
  const contractionCounts = new Map<string, number>()

  for (const analysis of analyses) {
    toneCounts.set(analysis.tone, (toneCounts.get(analysis.tone) || 0) + 1)
    lengthCounts.set(analysis.averageLength, (lengthCounts.get(analysis.averageLength) || 0) + 1)
    rhythmCounts.set(analysis.rhythm, (rhythmCounts.get(analysis.rhythm) || 0) + 1)
    structureCounts.set(analysis.sentenceStructure, (structureCounts.get(analysis.sentenceStructure) || 0) + 1)
    vocabCounts.set(analysis.vocabulary, (vocabCounts.get(analysis.vocabulary) || 0) + 1)
    punctCounts.set(analysis.punctuation, (punctCounts.get(analysis.punctuation) || 0) + 1)
    emojiCounts.set(analysis.useOfEmojis, (emojiCounts.get(analysis.useOfEmojis) || 0) + 1)
    contractionCounts.set(analysis.useOfContractions, (contractionCounts.get(analysis.useOfContractions) || 0) + 1)
  }

  const getMostCommon = (map: Map<string, number>): string => {
    let maxCount = 0
    let mostCommon = ''
    for (const [key, count] of map.entries()) {
      if (count > maxCount) {
        maxCount = count
        mostCommon = key
      }
    }
    return mostCommon
  }

  return {
    tone: getMostCommon(toneCounts),
    formality,
    averageLength: getMostCommon(lengthCounts) as any,
    rhythm: getMostCommon(rhythmCounts) as any,
    sentenceStructure: getMostCommon(structureCounts) as any,
    vocabulary: getMostCommon(vocabCounts) as any,
    punctuation: getMostCommon(punctCounts) as any,
    useOfEmojis: getMostCommon(emojiCounts) as any,
    useOfContractions: getMostCommon(contractionCounts) as any,
    activeVoice,
    confidence,
    reasoning: `Aggregated from ${analyses.length} samples`,
  }
}

/**
 * Get active voice profile for user
 */
export async function getActiveVoiceProfile(
  userId: string,
  type?: 'personal' | 'brand' | 'custom'
): Promise<VoiceProfile | null> {
  const supabase = await createClient()

  try {
    let query = supabase
      .from('voice_profiles')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (type) {
      query = query.eq('type', type)
    }

    const { data } = await query.limit(1)

    if (!data || data.length === 0) {
      return null
    }

    const profile = data[0]
    return {
      id: profile.id,
      userId: profile.user_id,
      name: profile.name,
      type: profile.type,
      tone: profile.tone,
      formality: profile.formality,
      averageLength: profile.average_length,
      rhythm: profile.rhythm,
      sentenceStructure: profile.sentence_structure,
      vocabulary: profile.vocabulary,
      punctuation: profile.punctuation,
      useOfEmojis: profile.use_of_emojis,
      useOfContractions: profile.use_of_contractions,
      activeVoice: profile.active_voice,
      examples: profile.examples || [],
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
    }
  } catch (error) {
    console.warn('Failed to get voice profile:', error)
    return null
  }
}

/**
 * Apply voice profile to generated content
 */
export async function applyVoiceProfile(
  content: string,
  voiceProfile: VoiceProfile
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Rewrite this content to match the following voice profile:

Voice Profile:
- Tone: ${voiceProfile.tone}
- Formality: ${voiceProfile.formality} (0 = very casual, 1 = very formal)
- Average Length: ${voiceProfile.averageLength}
- Rhythm: ${voiceProfile.rhythm}
- Sentence Structure: ${voiceProfile.sentenceStructure}
- Vocabulary: ${voiceProfile.vocabulary}
- Punctuation: ${voiceProfile.punctuation}
- Use of Emojis: ${voiceProfile.useOfEmojis}
- Use of Contractions: ${voiceProfile.useOfContractions}
- Active Voice: ${voiceProfile.activeVoice} (0 = mostly passive, 1 = mostly active)

Examples of this voice:
${voiceProfile.examples.slice(0, 3).map((ex, i) => `${i + 1}. ${ex}`).join('\n')}

Original Content:
${content}

Rewrite the content to match this voice profile exactly. Maintain the meaning and information, but adapt the style, tone, and structure.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a writing style adapter. Rewrite content to match a specific voice profile while preserving meaning.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return response.choices[0]?.message?.content || content
  } catch (error) {
    console.warn('Failed to apply voice profile:', error)
    return content
  }
}

/**
 * Store writing sample for later analysis
 */
export async function storeWritingSample(
  userId: string,
  content: string,
  source?: string,
  voiceProfileId?: string
): Promise<WritingSample> {
  const supabase = await createClient()

  const sample: WritingSample = {
    id: `sample_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    voiceProfileId,
    content,
    source,
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('writing_samples').insert({
      id: sample.id,
      user_id: userId,
      voice_profile_id: voiceProfileId,
      content,
      source,
      created_at: sample.createdAt,
    })
  } catch (error) {
    console.warn('Failed to store writing sample:', error)
  }

  return sample
}

/**
 * Extract voice profile from message (if user says "always write like this")
 */
export async function extractVoiceFromMessage(
  message: string,
  userId: string
): Promise<{
  hasVoiceInstruction: boolean
  samples?: string[]
  voiceName?: string
}> {
  const lowerMessage = message.toLowerCase()
  const voiceKeywords = [
    'always write like this',
    'write like this',
    'use this style',
    'match this voice',
    'this is my voice',
    'this is my writing style',
  ]

  if (!voiceKeywords.some(kw => lowerMessage.includes(kw))) {
    return { hasVoiceInstruction: false }
  }

  // Extract the writing sample from the message
  // This is a simple extraction - in practice, might need more sophisticated parsing
  const openai = getOpenAIClient()

  const prompt = `Extract the writing sample and voice name from this message. The user wants to set a voice profile.

Message: "${message}"

Extract:
1. The writing sample(s) - the text they want to use as a style reference
2. The voice name (if mentioned, e.g., "my personal voice", "company brand voice")

Return JSON:
{
  "hasVoiceInstruction": true,
  "samples": ["sample 1", "sample 2"],
  "voiceName": "name or null"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a voice instruction extractor. Extract writing samples and voice names from user messages.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return { hasVoiceInstruction: false }
    }

    const parsed = JSON.parse(content)
    return {
      hasVoiceInstruction: parsed.hasVoiceInstruction === true,
      samples: parsed.samples || [],
      voiceName: parsed.voiceName || undefined,
    }
  } catch (error) {
    console.warn('Failed to extract voice from message:', error)
    return { hasVoiceInstruction: false }
  }
}
