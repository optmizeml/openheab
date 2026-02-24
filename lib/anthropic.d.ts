/**
 * Type declaration for optional @anthropic-ai/sdk package
 * 
 * This allows the dynamic import to work without TypeScript errors
 * when the package is not installed.
 */

declare module '@anthropic-ai/sdk' {
  export default class Anthropic {
    constructor(options: { apiKey: string })
    messages: {
      create(options: any): Promise<any>
    }
  }
}
