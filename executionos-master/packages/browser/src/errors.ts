export const NO_SESSION = "NO_SESSION";
export const CAPTCHA = "CAPTCHA";
export const LOGIN_REQUIRED = "LOGIN_REQUIRED";
export const RATE_LIMITED = "RATE_LIMITED";
export const SELECTOR_MISSING = "SELECTOR_MISSING";
export const NAVIGATION_FAILED = "NAVIGATION_FAILED";
export const UNKNOWN_LAYOUT = "UNKNOWN_LAYOUT";
export const UNKNOWN = "UNKNOWN";

export function throwWithCode(message: string, code: string): never {
  const e = new Error(message) as Error & { code?: string };
  e.code = code;
  throw e;
}
