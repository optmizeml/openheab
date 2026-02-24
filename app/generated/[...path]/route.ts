export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import * as fs from 'fs/promises'
import * as path from 'path'
import { createClient } from '@/lib/supabase/server'

/**
 * Serve generated artifacts
 * Security: Only serve files for authenticated users' projects
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const filePath = params.path.join('/')
    const [projectId, ...fileParts] = filePath.split('/')
    const filename = fileParts.join('/')

    if (!projectId || !filename) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
    }

    // Verify project belongs to user
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single()

    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Read file
    const fullPath = path.join(process.cwd(), 'public', 'generated', projectId, filename)
    
    try {
      const fileContent = await fs.readFile(fullPath)
      const stats = await fs.stat(fullPath)
      
      // Determine content type
      const ext = path.extname(filename).toLowerCase()
      const contentType = getContentType(ext)

      return new NextResponse(fileContent, {
        headers: {
          'Content-Type': contentType,
          'Content-Length': stats.size.toString(),
          'Content-Disposition': `attachment; filename="${path.basename(filename)}"`,
        },
      })
    } catch (error) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }
  } catch (error: any) {
    console.error('Error serving artifact:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to serve artifact' },
      { status: 500 }
    )
  }
}

function getContentType(ext: string): string {
  const types: Record<string, string> = {
    '.zip': 'application/zip',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.txt': 'text/plain',
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.ts': 'application/typescript',
    '.tsx': 'application/typescript',
    '.jsx': 'application/javascript',
  }
  return types[ext] || 'application/octet-stream'
}
