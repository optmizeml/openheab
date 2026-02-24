/**
 * File Download Button Component
 * 
 * PHASE 1C: UI component for downloading generated files
 */

'use client'

import { Button } from '@/components/ui/button'
import { Download } from 'lucide-react'

interface FileDownloadButtonProps {
  downloadUrl: string
  fileName: string
  fileHash?: string
  label?: string
}

export function FileDownloadButton({ 
  downloadUrl, 
  fileName, 
  fileHash,
  label = 'Download File' 
}: FileDownloadButtonProps) {
  const handleDownload = () => {
    // Create a temporary anchor element to trigger download
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = fileName
    link.target = '_blank'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <Button
      onClick={handleDownload}
      variant="outline"
      className="flex items-center gap-2"
    >
      <Download className="h-4 w-4" />
      {label}
      {fileHash && (
        <span className="text-xs text-slate-500 ml-2">
          (SHA256: {fileHash.substring(0, 8)}...)
        </span>
      )}
    </Button>
  )
}
