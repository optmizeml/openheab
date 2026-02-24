/**
 * Test environment detection.
 * Use to gate network side effects or debug code in unit tests only.
 */

export function isTest(): boolean {
  return process.env.NODE_ENV === 'test'
}
