/**
 * Google AI (Gemini) Client
 * 
 * PHASE A1 — MULTI-MODEL ORCHESTRATION
 */

import { GoogleGenerativeAI } from '@google/generative-ai'

let googleClient: GoogleGenerativeAI | null = null

export function getGoogleAIClient(): GoogleGenerativeAI {
  if (googleClient) {
    return googleClient
  }

  const apiKey = process.env.GOOGLE_AI_API_KEY
  if (!apiKey) {
    throw new Error('GOOGLE_AI_API_KEY environment variable is required')
  }

  googleClient = new GoogleGenerativeAI(apiKey)

  return googleClient
}

export function isGoogleAIAvailable(): boolean {
  return !!process.env.GOOGLE_AI_API_KEY
}
