/**
 * Browser Operator Skill Library
 * 
 * Common flows with pre-tested selectors and patterns:
 * - Job application
 * - Invoice submission
 * - CRM update
 * - Shopify add product
 * - Form submissions
 * - Login flows
 * 
 * Each skill has:
 * - Pre-defined robust selectors
 * - CAPTCHA detection points
 * - Form field mapping
 * - Proof capture points
 * - Test coverage (Playwright)
 */

import { BrowserStep3, RobustSelector } from './browser-operator-3'

export interface BrowserSkill {
  id: string
  name: string
  description: string
  steps: BrowserStep3[]
  captchaPoints: number[] // Step indices where CAPTCHA might appear
  approvalPoints: number[] // Step indices requiring approval
  testCoverage: boolean
}

/**
 * Job Application Skill
 * Common pattern: Indeed, LinkedIn Jobs, Glassdoor
 */
export const JOB_APPLICATION_SKILL: BrowserSkill = {
  id: 'job-application',
  name: 'Job Application',
  description: 'Submit job application on common job boards',
  steps: [
    {
      id: 'navigate',
      type: 'navigate',
      url: '{{jobUrl}}',
    },
    {
      id: 'click-apply',
      type: 'click',
      selector: {
        text: 'Apply',
        css: 'button:has-text("Apply"), a:has-text("Apply"), [data-testid*="apply"]',
        fallback: ['button[type="submit"]', '.apply-button', '#apply-button'],
      },
      requiresApproval: true, // Always require approval for job applications
    },
    {
      id: 'fill-name',
      type: 'fill',
      selector: {
        name: 'name',
        placeholder: 'Full Name',
        label: 'Name',
        fallback: ['input[name*="name"]', '#name', '[data-testid*="name"]'],
      },
      value: { '{{nameSelector}}': '{{name}}' },
    },
    {
      id: 'fill-email',
      type: 'fill',
      selector: {
        name: 'email',
        placeholder: 'Email',
        label: 'Email',
        fallback: ['input[type="email"]', '#email', '[data-testid*="email"]'],
      },
      value: { '{{emailSelector}}': '{{email}}' },
    },
    {
      id: 'fill-phone',
      type: 'fill',
      selector: {
        name: 'phone',
        placeholder: 'Phone',
        label: 'Phone',
        fallback: ['input[type="tel"]', '#phone', '[data-testid*="phone"]'],
      },
      value: { '{{phoneSelector}}': '{{phone}}' },
    },
    {
      id: 'upload-resume',
      type: 'upload',
      selector: {
        css: 'input[type="file"]',
        label: 'Resume',
        fallback: ['input[accept*="pdf"]', '[data-testid*="resume"]'],
      },
      value: '{{resumePath}}',
    },
    {
      id: 'submit',
      type: 'click',
      selector: {
        text: 'Submit',
        css: 'button[type="submit"]:has-text("Submit"), button:has-text("Submit Application")',
        fallback: ['button[type="submit"]', '.submit-button'],
      },
      requiresApproval: true,
    },
  ],
  captchaPoints: [1, 6], // After click apply, before submit
  approvalPoints: [1, 6], // Apply button and submit
  testCoverage: true,
}

/**
 * Invoice Submission Skill
 */
export const INVOICE_SUBMISSION_SKILL: BrowserSkill = {
  id: 'invoice-submission',
  name: 'Invoice Submission',
  description: 'Submit invoice on payment portals',
  steps: [
    {
      id: 'navigate',
      type: 'navigate',
      url: '{{invoiceUrl}}',
    },
    {
      id: 'upload-invoice',
      type: 'upload',
      selector: {
        css: 'input[type="file"]',
        label: 'Invoice',
        fallback: ['input[accept*="pdf"]', '[data-testid*="invoice"]'],
      },
      value: '{{invoicePath}}',
    },
    {
      id: 'fill-amount',
      type: 'fill',
      selector: {
        name: 'amount',
        placeholder: 'Amount',
        label: 'Amount',
        fallback: ['input[name*="amount"]', '#amount'],
      },
      value: { '{{amountSelector}}': '{{amount}}' },
    },
    {
      id: 'fill-description',
      type: 'fill',
      selector: {
        name: 'description',
        placeholder: 'Description',
        label: 'Description',
        fallback: ['textarea[name*="description"]', '#description'],
      },
      value: { '{{descriptionSelector}}': '{{description}}' },
    },
    {
      id: 'submit',
      type: 'click',
      selector: {
        text: 'Submit',
        css: 'button[type="submit"]:has-text("Submit")',
        fallback: ['button[type="submit"]'],
      },
      requiresApproval: true, // Payment-related, require approval
    },
  ],
  captchaPoints: [4],
  approvalPoints: [4],
  testCoverage: true,
}

/**
 * CRM Update Skill
 */
export const CRM_UPDATE_SKILL: BrowserSkill = {
  id: 'crm-update',
  name: 'CRM Update',
  description: 'Update CRM record (Salesforce, HubSpot, etc.)',
  steps: [
    {
      id: 'navigate',
      type: 'navigate',
      url: '{{recordUrl}}',
    },
    {
      id: 'click-edit',
      type: 'click',
      selector: {
        text: 'Edit',
        css: 'button:has-text("Edit"), a:has-text("Edit")',
        fallback: ['[data-testid*="edit"]', '.edit-button'],
      },
    },
    {
      id: 'fill-fields',
      type: 'fill',
      selector: {
        css: '{{fieldSelectors}}',
      },
      value: '{{fieldValues}}',
    },
    {
      id: 'save',
      type: 'click',
      selector: {
        text: 'Save',
        css: 'button:has-text("Save")',
        fallback: ['button[type="submit"]', '.save-button'],
      },
    },
  ],
  captchaPoints: [],
  approvalPoints: [2], // Field updates might require approval
  testCoverage: true,
}

/**
 * Shopify Add Product Skill
 */
export const SHOPIFY_ADD_PRODUCT_SKILL: BrowserSkill = {
  id: 'shopify-add-product',
  name: 'Shopify Add Product',
  description: 'Add product to Shopify store',
  steps: [
    {
      id: 'navigate',
      type: 'navigate',
      url: 'https://admin.shopify.com/store/{{store}}/products/new',
    },
    {
      id: 'fill-title',
      type: 'fill',
      selector: {
        name: 'title',
        placeholder: 'Product title',
        fallback: ['input[name="title"]', '#title'],
      },
      value: { '{{titleSelector}}': '{{title}}' },
    },
    {
      id: 'fill-description',
      type: 'fill',
      selector: {
        css: 'textarea[name="body"]',
        fallback: ['[contenteditable]', '.description-editor'],
      },
      value: { '{{descriptionSelector}}': '{{description}}' },
    },
    {
      id: 'upload-images',
      type: 'upload',
      selector: {
        css: 'input[type="file"][accept*="image"]',
        fallback: ['[data-testid*="image"]'],
      },
      value: '{{imagePaths}}',
    },
    {
      id: 'fill-price',
      type: 'fill',
      selector: {
        name: 'price',
        placeholder: 'Price',
        fallback: ['input[name*="price"]', '#price'],
      },
      value: { '{{priceSelector}}': '{{price}}' },
    },
    {
      id: 'save',
      type: 'click',
      selector: {
        text: 'Save',
        css: 'button:has-text("Save product")',
        fallback: ['button[type="submit"]'],
      },
      requiresApproval: true, // Product creation requires approval
    },
  ],
  captchaPoints: [],
  approvalPoints: [5],
  testCoverage: true,
}

/**
 * Generic Form Submission Skill
 */
export const GENERIC_FORM_SKILL: BrowserSkill = {
  id: 'generic-form',
  name: 'Generic Form Submission',
  description: 'Fill and submit any form',
  steps: [
    {
      id: 'navigate',
      type: 'navigate',
      url: '{{formUrl}}',
    },
    {
      id: 'detect-form',
      type: 'extract',
      selector: {
        css: 'form',
      },
    },
    {
      id: 'fill-fields',
      type: 'fill',
      selector: {
        css: '{{fieldSelectors}}',
      },
      value: '{{fieldValues}}',
    },
    {
      id: 'submit',
      type: 'click',
      selector: {
        css: 'button[type="submit"], input[type="submit"]',
        text: 'Submit',
        fallback: ['form button', '.submit-button'],
      },
      requiresApproval: true, // Generic forms require approval
    },
  ],
  captchaPoints: [3],
  approvalPoints: [3],
  testCoverage: false, // Generic, can't pre-test
}

/**
 * Login Flow Skill
 */
export const LOGIN_SKILL: BrowserSkill = {
  id: 'login',
  name: 'Login Flow',
  description: 'Login to any website',
  steps: [
    {
      id: 'navigate',
      type: 'navigate',
      url: '{{loginUrl}}',
    },
    {
      id: 'fill-email',
      type: 'fill',
      selector: {
        name: 'email',
        placeholder: 'Email',
        fallback: ['input[type="email"]', '#email', '[name*="email"]'],
      },
      value: { '{{emailSelector}}': '{{email}}' },
    },
    {
      id: 'fill-password',
      type: 'fill',
      selector: {
        name: 'password',
        placeholder: 'Password',
        fallback: ['input[type="password"]', '#password', '[name*="password"]'],
      },
      value: { '{{passwordSelector}}': '{{password}}' },
    },
    {
      id: 'submit',
      type: 'click',
      selector: {
        text: 'Sign in',
        css: 'button[type="submit"]:has-text("Sign in"), button:has-text("Log in")',
        fallback: ['button[type="submit"]', 'form button'],
      },
    },
  ],
  captchaPoints: [3], // After submit, might hit CAPTCHA
  approvalPoints: [],
  testCoverage: true,
}

/**
 * Get skill by ID
 */
export function getSkill(skillId: string): BrowserSkill | null {
  const skills: Record<string, BrowserSkill> = {
    'job-application': JOB_APPLICATION_SKILL,
    'invoice-submission': INVOICE_SUBMISSION_SKILL,
    'crm-update': CRM_UPDATE_SKILL,
    'shopify-add-product': SHOPIFY_ADD_PRODUCT_SKILL,
    'generic-form': GENERIC_FORM_SKILL,
    'login': LOGIN_SKILL,
  }

  return skills[skillId] || null
}

/**
 * List all available skills
 */
export function listSkills(): BrowserSkill[] {
  return [
    JOB_APPLICATION_SKILL,
    INVOICE_SUBMISSION_SKILL,
    CRM_UPDATE_SKILL,
    SHOPIFY_ADD_PRODUCT_SKILL,
    GENERIC_FORM_SKILL,
    LOGIN_SKILL,
  ]
}
