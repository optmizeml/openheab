'use client'

import { useEffect } from 'react'

export function PWARegistration() {
  useEffect(() => {
    // Register service worker
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('/sw.js')
          .then((registration) => {
            console.log('Service Worker registered:', registration.scope)
            
            // Check for updates
            registration.addEventListener('updatefound', () => {
              const newWorker = registration.installing
              if (newWorker) {
                newWorker.addEventListener('statechange', () => {
                  if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    // New service worker available, prompt user to update
                    if (confirm('A new version is available. Reload to update?')) {
                      window.location.reload()
                    }
                  }
                })
              }
            })
          })
          .catch((error) => {
            console.warn('Service Worker registration failed:', error)
          })
      })
    }

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
      // Don't request immediately, wait for user interaction
      // This will be triggered by user action (e.g., clicking a button)
    }
  }, [])

  return null
}
