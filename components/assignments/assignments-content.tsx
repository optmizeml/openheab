'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Assignment } from '@/types/database'

interface AssignmentsContentProps {
  assignments: Assignment[]
}

export function AssignmentsContent({ assignments: initialAssignments }: AssignmentsContentProps) {
  const router = useRouter()
  const [assignments, setAssignments] = useState(initialAssignments)
  const [loading, setLoading] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [formData, setFormData] = useState({
    title: '',
    courseName: '',
    description: '',
    deadline: '',
  })

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const response = await fetch('/api/assignments/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      if (!response.ok) {
        throw new Error('Failed to upload assignment')
      }

      router.refresh()
      setShowUpload(false)
      setFormData({ title: '', courseName: '', description: '', deadline: '' })
    } catch (err) {
      alert(`Error: ${err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateOutline = async (assignmentId: string) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/assignments/${assignmentId}/generate-outline`, {
        method: 'POST',
      })

      if (!response.ok) throw new Error('Failed to generate outline')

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
          <h1 className="text-2xl font-bold">Assignments</h1>
          <div className="flex space-x-4">
            <a href="/dashboard" className="text-sm text-gray-600 hover:text-gray-900">
              Dashboard
            </a>
            <button
              onClick={() => setShowUpload(!showUpload)}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              + Upload Assignment
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {showUpload && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Upload Assignment</h2>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Course Name</label>
                <input
                  type="text"
                  value={formData.courseName}
                  onChange={(e) => setFormData({ ...formData, courseName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={5}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deadline *</label>
                <input
                  type="datetime-local"
                  required
                  value={formData.deadline}
                  onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div className="flex space-x-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  Upload
                </button>
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-4 py-2 bg-gray-200 text-gray-800 rounded hover:bg-gray-300"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="space-y-4">
          {assignments.map((assignment) => (
            <div key={assignment.id} className="bg-white rounded-lg shadow-md p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-xl font-semibold">{assignment.title}</h3>
                  {assignment.course_name && (
                    <p className="text-sm text-gray-600">Course: {assignment.course_name}</p>
                  )}
                  <p className="text-sm text-gray-600">
                    Deadline: {new Date(assignment.deadline).toLocaleString()}
                  </p>
                  <span className={`inline-block mt-2 px-2 py-1 text-xs rounded ${
                    assignment.status === 'submitted' ? 'bg-green-100 text-green-800' :
                    assignment.status === 'drafting' ? 'bg-blue-100 text-blue-800' :
                    assignment.status === 'planning' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {assignment.status}
                  </span>
                </div>
              </div>

              {assignment.description && (
                <p className="text-sm text-gray-700 mb-4">{assignment.description}</p>
              )}

              {assignment.outline && (
                <div className="bg-gray-50 rounded p-4 mb-4">
                  <h4 className="font-medium mb-2">Outline:</h4>
                  <pre className="text-sm whitespace-pre-wrap">{assignment.outline}</pre>
                </div>
              )}

              {assignment.sections && assignment.sections.length > 0 && (
                <div className="mb-4">
                  <h4 className="font-medium mb-2">Sections:</h4>
                  {assignment.sections.map((section, i) => (
                    <div key={i} className="bg-gray-50 rounded p-4 mb-2">
                      <h5 className="font-medium mb-2">{section.title}</h5>
                      <p className="text-sm whitespace-pre-wrap">{section.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex space-x-2">
                {!assignment.outline && (
                  <button
                    onClick={() => handleGenerateOutline(assignment.id)}
                    disabled={loading}
                    className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50"
                  >
                    Generate Outline
                  </button>
                )}
              </div>
            </div>
          ))}

          {assignments.length === 0 && (
            <div className="bg-white rounded-lg shadow-md p-6 text-center">
              <p className="text-gray-600">No assignments yet. Upload one to get started.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
