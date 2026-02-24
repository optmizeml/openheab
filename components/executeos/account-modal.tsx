'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Settings } from 'lucide-react'
import { AccountPageContent } from './account-page'

interface AccountModalProps {
  user: any
  plan: any
  subscription: any
  usage: any
}

export function AccountModal({ user, plan, subscription, usage }: AccountModalProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0"
        onClick={() => setOpen(true)}
      >
        <Settings className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Account & Settings</DialogTitle>
            <DialogDescription>
              Manage your account, billing, and integrations
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <AccountPageContent
              user={user}
              plan={plan}
              subscription={subscription}
              usage={usage}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
