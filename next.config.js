/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  webpack: (config, { isServer }) => {
    // Exclude playwright and related packages from client bundle
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        'playwright': false,
        'playwright-core': false,
        'chromium-bidi': false,
        'electron': false,
        '@anthropic-ai/sdk': false, // Optional package, exclude from build
      }
      // Ignore playwright modules in client bundle
      config.externals = config.externals || []
      config.externals.push({
        'playwright': 'commonjs playwright',
        'playwright-core': 'commonjs playwright-core',
        '@anthropic-ai/sdk': 'commonjs @anthropic-ai/sdk',
      })
    } else {
      // On server, make @anthropic-ai/sdk optional
      config.resolve.alias = config.resolve.alias || {}
      // Don't fail build if package not installed
      config.externals = config.externals || []
      if (Array.isArray(config.externals)) {
        config.externals.push('@anthropic-ai/sdk')
      } else {
        config.externals['@anthropic-ai/sdk'] = 'commonjs @anthropic-ai/sdk'
      }
    }
    return config
  },
}

// Wrap with Sentry if DSN is configured
if (process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN) {
  const { withSentryConfig } = require('@sentry/nextjs')
  module.exports = withSentryConfig(nextConfig, {
    // For all available options, see:
    // https://github.com/getsentry/sentry-webpack-plugin#options
    
    // Suppresses source map uploading logs during build
    silent: true,
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    
    // Only upload source maps in production
    widenClientFileUpload: true,
    hideSourceMaps: true,
    disableLogger: true,
    automaticVercelMonitors: true,
  })
} else {
  module.exports = nextConfig
}
