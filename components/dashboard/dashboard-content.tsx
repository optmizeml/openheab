'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { SyncControls } from './sync-controls'
import type { User } from '@supabase/supabase-js'
import type { IdentityProfile, DailyPlan, AgentAction, Message, Task } from '@/types/database'

interface DashboardContentProps {
  user: User
  profile: IdentityProfile
  dailyPlan: DailyPlan | null
  recentActions: AgentAction[]
  pendingMessages: Message[]
  pendingTasks: Task[]
}

export function DashboardContent({
  user,
  profile,
  dailyPlan,
  recentActions,
  pendingMessages,
  pendingTasks,
}: DashboardContentProps) {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/auth/login')
  }

  const handleApproveMessage = async (messageId: string) => {
    setLoading(true)
    try {
      const { data: message } = await supabase
        .from('messages')
        .select('draft_reply')
        .eq('id', messageId)
        .single()

      if (message?.draft_reply) {
        const response = await fetch('/api/gmail/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messageId,
            reply: message.draft_reply,
          }),
        })

        if (!response.ok) {
          const error = await response.json()
          throw new Error(error.error || 'Failed to send email')
        }

        router.refresh()
      }
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleRejectMessage = async (messageId: string) => {
    setLoading(true)
    try {
      await supabase
        .from('messages')
        .update({ status: 'read', draft_reply: null })
        .eq('id', messageId)
      
      router.refresh()
    } catch (err) {
      alert(`Error: ${err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleApproveTask = async (taskId: string) => {
    setLoading(true)
    try {
      await supabase
        .from('tasks')
        .update({ requires_approval: false, approved_at: new Date().toISOString() })
        .eq('id', taskId)
      
      router.refresh()
    } catch (err) {
      alert(`Error: ${err}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold">Digital Self OS</h1>
          <div className="flex items-center space-x-4">
            <a href="/assignments" className="text-sm text-gray-600 hover:text-gray-900">
              Assignments
            </a>
            <a href="/actions" className="text-sm text-gray-600 hover:text-gray-900">
              Actions
            </a>
            <a href="/settings" className="text-sm text-gray-600 hover:text-gray-900">
              Settings
            </a>
            <span className="text-sm text-gray-600">{user.email}</span>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-semibold mb-2">What your Digital Self did today</h2>
          <p className="text-gray-600">Here's what happened while you were away</p>
        </div>

        <SyncControls />

        {/* Daily Plan */}
        {dailyPlan && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h3 className="text-xl font-semibold mb-4">Today's Plan</h3>
            <div className="space-y-4">
              <div>
                <h4 className="font-medium text-gray-700 mb-2">Tasks ({dailyPlan.tasks.length})</h4>
                <ul className="list-disc list-inside space-y-1">
                  {dailyPlan.tasks.map((task: any) => (
                    <li key={task.id} className="text-sm">
                      {task.title} ({task.priority})
                    </li>
                  ))}
                </ul>
              </div>
              {dailyPlan.dropped_items && dailyPlan.dropped_items.length > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
                  <h4 className="font-medium text-yellow-800 mb-2">Dropped Items</h4>
                  <ul className="list-disc list-inside space-y-1">
                    {dailyPlan.dropped_items.map((item: any, i: number) => (
                      <li key={i} className="text-sm text-yellow-700">
                        {item.title}: {item.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Recent Actions */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h3 className="text-xl font-semibold mb-4">Recent Actions</h3>
          <div className="space-y-3">
            {recentActions.map((action) => (
              <div key={action.id} className="border-b pb-3 last:border-0">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium">{action.agent_name}: {action.action_type}</p>
                    <p className="text-sm text-gray-600 mt-1">{action.explanation}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      {new Date(action.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span className={`px-2 py-1 text-xs rounded ${
                    action.status === 'completed' ? 'bg-green-100 text-green-800' :
                    action.status === 'pending_approval' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {action.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pending Messages */}
        {pendingMessages.length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h3 className="text-xl font-semibold mb-4">Pending Messages ({pendingMessages.length})</h3>
            <div className="space-y-4">
              {pendingMessages.map((message) => (
                <div key={message.id} className="border rounded p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-medium">{message.subject || '(no subject)'}</p>
                      <p className="text-sm text-gray-600">From: {message.sender_name || message.sender_email}</p>
                      <p className="text-xs text-gray-400">Classification: {message.classification}</p>
                    </div>
                  </div>
                  {message.draft_reply && (
                    <div className="bg-gray-50 rounded p-3 mt-3 mb-3">
                      <p className="text-sm font-medium mb-2">Draft Reply:</p>
                      <p className="text-sm whitespace-pre-wrap">{message.draft_reply}</p>
                    </div>
                  )}
                  {message.draft_reply && (
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleApproveMessage(message.id)}
                        disabled={loading}
                        className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:opacity-50"
                      >
                        Send Reply
                      </button>
                      <button
                        onClick={() => handleRejectMessage(message.id)}
                        disabled={loading}
                        className="px-3 py-1 bg-gray-200 text-gray-800 text-sm rounded hover:bg-gray-300 disabled:opacity-50"
                      >
                        Edit/Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pending Tasks */}
        {pendingTasks.length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h3 className="text-xl font-semibold mb-4">Pending Tasks ({pendingTasks.length})</h3>
            <div className="space-y-4">
              {pendingTasks.map((task) => (
                <div key={task.id} className="border rounded p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-medium">{task.title}</p>
                      <p className="text-sm text-gray-600">{task.description}</p>
                      <p className="text-xs text-gray-400">Priority: {task.priority}</p>
                    </div>
                  </div>
                  {task.agent_output && (
                    <div className="bg-gray-50 rounded p-3 mt-3 mb-3">
                      <p className="text-sm font-medium mb-2">Draft Output:</p>
                      <p className="text-sm whitespace-pre-wrap">{task.agent_output}</p>
                    </div>
                  )}
                  {task.requires_approval && (
                    <button
                      onClick={() => handleApproveTask(task.id)}
                      disabled={loading}
                      className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
