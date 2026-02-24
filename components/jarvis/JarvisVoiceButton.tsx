'use client'

/**
 * V13.9 — Optional voice input (mobile only). Web Speech API. No external deps.
 * Listening… on start; fills input on result; silent disable on error.
 */

import { useState, useEffect, useRef } from 'react'

// Web Speech API types (not in all TS libs)
type SpeechRecognitionLike = new () => { abort(): void; start(): void; onresult: ((e: SpeechResultEvent) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; continuous: boolean; interimResults: boolean; lang: string }
interface SpeechResultEvent {
  results: Array<{ [i: number]: { transcript?: string } }>
}

interface JarvisVoiceButtonProps {
  onResult: (text: string) => void
  disabled?: boolean
}

export function JarvisVoiceButton({ onResult, disabled }: JarvisVoiceButtonProps) {
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const recognitionRef = useRef<{ abort(): void } | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const SpeechRecognitionAPI =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionLike }).webkitSpeechRecognition
    if (SpeechRecognitionAPI) setSupported(true)
    return () => {
      if (recognitionRef.current) recognitionRef.current.abort()
    }
  }, [])

  const start = () => {
    if (!supported || disabled) return
    const SpeechRecognitionAPI =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionLike }).webkitSpeechRecognition
    if (!SpeechRecognitionAPI) return
    try {
      const rec = new SpeechRecognitionAPI()
      rec.continuous = false
      rec.interimResults = false
      rec.lang = 'en-US'
      rec.onresult = (e: SpeechResultEvent) => {
        const t = e.results[0]?.[0]?.transcript
        if (t) onResult(t)
        setListening(false)
      }
      rec.onerror = () => setListening(false)
      rec.onend = () => setListening(false)
      recognitionRef.current = rec
      rec.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }

  const stop = () => {
    try {
      recognitionRef.current?.abort()
    } catch {
      // ignore
    }
    setListening(false)
  }

  if (!supported) return null

  return (
    <div className="md:hidden flex items-center">
      {listening ? (
        <button
          type="button"
          onClick={stop}
          className="min-h-[44px] min-w-[44px] rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium touch-manipulation"
          aria-label="Stop listening"
        >
          Listening…
        </button>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={disabled}
          className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-50 touch-manipulation flex items-center justify-center"
          aria-label="Voice input"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v3m0 0V8a5 5 0 0110 0v6z" />
          </svg>
        </button>
      )}
    </div>
  )
}
