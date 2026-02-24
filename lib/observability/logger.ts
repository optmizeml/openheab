// Structured logging with correlation IDs
import { createServiceClient } from '@/lib/supabase/service'

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0
    const v = c === 'x' ? r : (r & 0x3 | 0x8)
    return v.toString(16)
  })
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogContext {
  userId?: string
  integration?: string
  actionType?: string
  resourceId?: string
  [key: string]: any
}

export class Logger {
  private correlationId: string
  private userId?: string

  constructor(correlationId?: string, userId?: string) {
    this.correlationId = correlationId || generateUUID()
    this.userId = userId
  }

  createChild(context?: LogContext): Logger {
    const child = new Logger(this.correlationId, this.userId || context?.userId)
    return child
  }

  async log(
    level: LogLevel,
    message: string,
    context: LogContext = {}
  ): Promise<void> {
    // Remove PII from context
    const sanitizedContext = this.sanitizeContext(context)

    // Console log for local development
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[${level.toUpperCase()}] [${this.correlationId}] ${message}`, sanitizedContext)
    }

    // Store in database
    try {
      const supabase = createServiceClient()
      await supabase.from('logs').insert({
        correlation_id: this.correlationId,
        level,
        message: this.sanitizeMessage(message),
        context: sanitizedContext,
        user_id: this.userId || context.userId || null,
        integration: context.integration || null,
      })
    } catch (error) {
      // Don't fail if logging fails
      console.error('Failed to write log to database:', error)
    }
  }

  debug(message: string, context?: LogContext): Promise<void> {
    return this.log('debug', message, context)
  }

  info(message: string, context?: LogContext): Promise<void> {
    return this.log('info', message, context)
  }

  warn(message: string, context?: LogContext): Promise<void> {
    return this.log('warn', message, context)
  }

  error(message: string, context?: LogContext): Promise<void> {
    return this.log('error', message, context)
  }

  getCorrelationId(): string {
    return this.correlationId
  }

  private sanitizeContext(context: LogContext): LogContext {
    const sanitized = { ...context }
    // Remove email addresses, tokens, etc.
    if (sanitized.email) delete sanitized.email
    if (sanitized.access_token) delete sanitized.access_token
    if (sanitized.refresh_token) delete sanitized.refresh_token
    if (sanitized.password) delete sanitized.password
    if (sanitized.body_text) {
      // Truncate long message bodies
      sanitized.body_text = sanitized.body_text.substring(0, 500)
    }
    return sanitized
  }

  private sanitizeMessage(message: string): string {
    // Remove email addresses and tokens from messages
    return message
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]')
      .replace(/[A-Za-z0-9_-]{20,}/g, (match) => {
        // Heuristic to detect tokens (long alphanumeric strings)
        if (match.length > 50) return '[TOKEN]'
        return match
      })
  }
}

// Helper to create logger from request
export function createLogger(request?: Request, userId?: string): Logger {
  const correlationId = request?.headers.get('x-correlation-id') || undefined
  return new Logger(correlationId, userId)
}
