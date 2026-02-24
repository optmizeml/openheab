'use client'

import { useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Home,
  Activity,
  Settings,
  Menu,
  X,
  LogOut,
  User,
  Zap,
  ZapOff,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface AppShellProps {
  children: React.ReactNode
  autopilotEnabled?: boolean
  lastRunTime?: Date | null
  onRunClick?: () => void
  isRunning?: boolean
}

export function AppShell({
  children,
  autopilotEnabled = false,
  lastRunTime,
  onRunClick,
  isRunning = false,
}: AppShellProps) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/auth/login')
  }

  const formatLastRun = () => {
    if (!lastRunTime) return 'Never'
    const now = new Date()
    const diff = now.getTime() - new Date(lastRunTime).getTime()
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes}m ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}h ago`
    return `${Math.floor(hours / 24)}d ago`
  }

  const navItems = [
    { href: '/home', label: 'Home', icon: Home },
    { href: '/activity', label: 'Activity', icon: Activity },
    { href: '/settings', label: 'Settings', icon: Settings },
  ]

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-50 border-b bg-background">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <h1 className="text-lg font-semibold">Autopilot</h1>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={autopilotEnabled ? 'success' : 'secondary'}
              className="gap-1.5"
            >
              {autopilotEnabled ? (
                <>
                  <Zap className="h-3 w-3" />
                  ON
                </>
              ) : (
                <>
                  <ZapOff className="h-3 w-3" />
                  OFF
                </>
              )}
            </Badge>
          </div>
        </div>
      </header>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={cn(
          'lg:hidden fixed top-14 left-0 z-40 h-[calc(100vh-3.5rem)] w-64 bg-background border-r transform transition-transform duration-200',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
            return (
              <Button
                key={item.href}
                variant={isActive ? 'secondary' : 'ghost'}
                className="w-full justify-start"
                onClick={() => {
                  router.push(item.href)
                  setSidebarOpen(false)
                }}
              >
                <Icon className="mr-2 h-4 w-4" />
                {item.label}
              </Button>
            )
          })}
          <Separator className="my-2" />
          <Button
            variant="ghost"
            className="w-full justify-start text-destructive"
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </nav>
      </aside>

      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:pt-16 lg:border-r lg:bg-background">
          <nav className="flex-1 p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href
              return (
                <Button
                  key={item.href}
                  variant={isActive ? 'secondary' : 'ghost'}
                  className="w-full justify-start"
                  onClick={() => router.push(item.href)}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {item.label}
                </Button>
              )
            })}
            <Separator className="my-2" />
            <Button
              variant="ghost"
              className="w-full justify-start text-destructive"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 lg:pl-64">
          {/* Desktop Header */}
          <header className="hidden lg:flex sticky top-0 z-40 h-16 border-b bg-background">
            <div className="flex items-center justify-between w-full px-6">
              <div className="flex items-center gap-4">
                <h1 className="text-xl font-semibold">Autopilot</h1>
                <Separator orientation="vertical" className="h-6" />
                <div className="flex items-center gap-3">
                  <Badge
                    variant={autopilotEnabled ? 'success' : 'secondary'}
                    className="gap-1.5"
                  >
                    {autopilotEnabled ? (
                      <>
                        <Zap className="h-3 w-3" />
                        ON
                      </>
                    ) : (
                      <>
                        <ZapOff className="h-3 w-3" />
                        OFF
                      </>
                    )}
                  </Badge>
                  {lastRunTime && (
                    <span className="text-sm text-muted-foreground">
                      Last run: {formatLastRun()}
                    </span>
                  )}
                </div>
              </div>
              {onRunClick && (
                <Button
                  onClick={onRunClick}
                  disabled={isRunning}
                  size="sm"
                >
                  {isRunning ? 'Running...' : 'Run Now'}
                </Button>
              )}
            </div>
          </header>

          {/* Page Content */}
          <div className="container max-w-7xl mx-auto px-4 py-6 lg:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
