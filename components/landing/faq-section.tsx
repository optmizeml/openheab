'use client'

/**
 * PART 7: FAQ Section
 * 
 * Only answer concerns:
 * - Will you cancel things without me?
 * - Can I review first?
 * - Can I undo actions?
 * - What accounts are supported?
 * 
 * No feature questions.
 */

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { trackClientEvent } from '@/lib/analytics/client'

interface FAQItem {
  question: string
  answer: string
}

const faqs: FAQItem[] = [
  {
    question: 'Will you cancel things without me?',
    answer: 'No. We always ask for your approval before canceling anything. You\'ll see exactly what we want to do and can approve or decline each action.',
  },
  {
    question: 'Can I review first?',
    answer: 'Yes. Every action requires your approval. You\'ll see what we detected, what we want to do, and proof of why it\'s safe before anything happens.',
  },
  {
    question: 'Can I undo actions?',
    answer: 'Yes. You can undo any action we take. We keep a record of everything and you can reverse changes anytime.',
  },
  {
    question: 'What accounts are supported?',
    answer: 'We support major billing accounts including credit cards, bank accounts, subscription services, and payment platforms. Connect your accounts securely and we\'ll start watching immediately.',
  },
]

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <div>
      <h2 className="text-3xl md:text-4xl font-bold text-slate-900 text-center mb-12">
        Common questions
      </h2>
      <div className="space-y-4">
        {faqs.map((faq, index) => (
          <div
            key={index}
            className="border border-slate-200 rounded-lg overflow-hidden"
          >
            <button
              onClick={() => {
                if (openIndex !== index) {
                  trackClientEvent('faq_opened')
                }
                setOpenIndex(openIndex === index ? null : index)
              }}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
            >
              <span className="font-semibold text-slate-900">{faq.question}</span>
              <ChevronDown
                className={`h-5 w-5 text-slate-500 transition-transform ${
                  openIndex === index ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openIndex === index && (
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200">
                <p className="text-slate-700">{faq.answer}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
