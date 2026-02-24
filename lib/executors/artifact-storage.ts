/**
 * Artifact Storage
 * Manages generated artifacts (files, documents, code) for deliverables
 */

import * as fs from 'fs/promises'
import * as path from 'path'

export class ArtifactStorage {
  private static baseDir = path.join(process.cwd(), 'public', 'generated')

  /**
   * Ensure project directory exists
   */
  static async ensureProjectDir(projectId: string): Promise<string> {
    const projectDir = path.join(this.baseDir, projectId)
    await fs.mkdir(projectDir, { recursive: true })
    return projectDir
  }

  /**
   * Save an artifact file
   */
  static async saveArtifact(
    projectId: string,
    filename: string,
    content: string | Buffer
  ): Promise<string> {
    const projectDir = await this.ensureProjectDir(projectId)
    const filePath = path.join(projectDir, filename)
    
    // Ensure directory exists
    const dir = path.dirname(filePath)
    await fs.mkdir(dir, { recursive: true })
    
    // Write file
    if (typeof content === 'string') {
      await fs.writeFile(filePath, content, 'utf-8')
    } else {
      await fs.writeFile(filePath, content)
    }
    
    // Return public URL
    return `/generated/${projectId}/${filename}`
  }

  /**
   * Save multiple artifacts
   */
  static async saveArtifacts(
    projectId: string,
    files: Record<string, string | Buffer>
  ): Promise<Record<string, string>> {
    const urls: Record<string, string> = {}
    
    for (const [filename, content] of Object.entries(files)) {
      const url = await this.saveArtifact(projectId, filename, content)
      urls[filename] = url
    }
    
    return urls
  }

  /**
   * Get artifact URL
   */
  static getArtifactUrl(projectId: string, filename: string): string {
    return `/generated/${projectId}/${filename}`
  }

  /**
   * List artifacts for a project
   */
  static async listArtifacts(projectId: string): Promise<string[]> {
    try {
      const projectDir = path.join(this.baseDir, projectId)
      const files = await fs.readdir(projectDir, { recursive: true })
      return files.filter(f => !f.endsWith('.zip') || f.endsWith('.zip')) // Include all files
    } catch (error) {
      return []
    }
  }
}
