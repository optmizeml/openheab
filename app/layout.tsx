import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { ErrorBoundary } from '@/components/error-boundary'
import { PWARegistration } from '@/components/pwa-registration'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'OpenHeab — Stability, on autopilot',
  description: 'OpenHeab quietly keeps your business from breaking. Billing, inbox, support, dev checks — handled in the background.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'OpenHeab',
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: 'website',
    siteName: 'OpenHeab',
    title: 'OpenHeab — Stability, on autopilot',
    description: 'OpenHeab quietly keeps your business from breaking. Billing, inbox, support, dev checks — handled in the background.',
  },
  twitter: {
    card: 'summary',
    title: 'OpenHeab',
    description: 'OpenHeab quietly keeps your business from breaking. Stability, on autopilot.',
  },
}

export const viewport: Viewport = {
  themeColor: '#0B0F14',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="OpenHeab" />
      </head>
      <body className={inter.className}>
        <ErrorBoundary>
          {children}
          <PWARegistration />
        </ErrorBoundary>
      </body>
    </html>
  )
}
