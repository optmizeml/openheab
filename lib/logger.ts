/**
 * Structured Server Logging (Phase 12)
 * Consistent fields: requestId, userId, goalId, route. No PII in logs by default.
 */

type LogLevel = 'info' | 'warn' | 'error' | 'debug'

interface LogContext {
  requestId?: string
  userId?: string
  goalId?: string
  responsibilityId?: string
  route?: string
  /** Avoid logging raw email, tokens, body content */
  [key: string]: any
}

class Logger {
  private formatMessage(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = new Date().toISOString()
    const contextStr = context
      ? JSON.stringify({
          ...context,
          level,
          timestamp,
        })
      : JSON.stringify({ level, timestamp })

    return `[${timestamp}] [${level.toUpperCase()}] ${message} ${contextStr}`
  }

  info(message: string, context?: LogContext) {
    console.log(this.formatMessage('info', message, context))
  }

  warn(message: string, context?: LogContext) {
    console.warn(this.formatMessage('warn', message, context))
  }

  error(message: string, error?: Error | unknown, context?: LogContext) {
    const errorContext = {
      ...context,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    }
    console.error(this.formatMessage('error', message, errorContext))
  }

  debug(message: string, context?: LogContext) {
    if (process.env.NODE_ENV === 'development') {
      console.debug(this.formatMessage('debug', message, context))
    }
  }
}

export const logger = new Logger()

/**
 * Generate a request ID for tracking
 */
export function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
}

/**
 * Extract context from request
 */
export function getRequestContext(request: Request): LogContext {
  const url = new URL(request.url)
  return {
    route: url.pathname,
    method: request.method,
  }
}
