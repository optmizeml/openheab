/**
 * V11 — FAQ Section
 */

'use client'

import { useState } from 'react'

interface FAQItem {
  question: string
  answer: string
}

const FAQ_ITEMS: FAQItem[] = [
  {
    question: 'Does it need my passwords?',
    answer: 'No. OpenHeab never sees passwords and never types into password fields.',
  },
  {
    question: 'What if something changes on a website?',
    answer: 'It stops and asks. If a page layout changes, OpenHeab detects it and requests an update.',
  },
  {
    question: 'Can I undo?',
    answer: 'Safe actions first; confirmations where required. OpenHeab asks before making changes.',
  },
  {
    question: 'Is it only for teams?',
    answer: 'No, solo-first. No onboarding calls. Connect one system and start.',
  },
]

export function LandingFAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <section className="bg-slate-50 py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-12 text-center">
          Questions
        </h2>
        <div className="space-y-4 max-w-2xl mx-auto">
          {FAQ_ITEMS.map((item, index) => (
            <div key={index} className="bg-white rounded-lg border border-slate-200">
              <button
                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                className="w-full px-6 py-4 text-left flex items-center justify-between"
              >
                <span className="font-medium text-slate-900">{item.question}</span>
                <span className="text-slate-400">{openIndex === index ? '−' : '+'}</span>
              </button>
              {openIndex === index && (
                <div className="px-6 pb-4">
                  <p className="text-slate-600">{item.answer}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
