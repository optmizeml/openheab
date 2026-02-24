/**
 * Repository-Level Reasoning
 * 
 * PHASE D: Coding & Technical Dominance
 * 
 * Ingest entire codebases
 * Build dependency graphs
 * Refactor across files
 * Explain architecture
 */

import { getOpenAIClient } from '@/lib/openai'
import { processLongContext } from './ultra-long-context'

export interface RepositoryAnalysisRequest {
  files: Array<{ path: string; content: string }>
  focus?: 'architecture' | 'dependencies' | 'refactoring' | 'documentation'
}

export interface DependencyGraph {
  nodes: Array<{ id: string; type: 'file' | 'module' | 'function'; path: string }>
  edges: Array<{ from: string; to: string; type: 'imports' | 'calls' | 'extends' }>
}

export interface RepositoryAnalysis {
  architecture: {
    overview: string
    components: Array<{ name: string; description: string; files: string[] }>
    patterns: string[]
  }
  dependencyGraph: DependencyGraph
  refactoringSuggestions?: Array<{ file: string; suggestion: string; risk: 'low' | 'medium' | 'high' }>
  documentation?: {
    summary: string
    apiDocs: Array<{ name: string; description: string; signature?: string }>
  }
}

/**
 * Analyze entire codebase
 */
export async function analyzeRepository(
  request: RepositoryAnalysisRequest
): Promise<RepositoryAnalysis> {
  const openai = getOpenAIClient()
  
  // Combine all files into single context
  const combinedContent = request.files
    .map(f => `// ${f.path}\n${f.content}`)
    .join('\n\n')
  
  // Use ultra-long context processing if needed
  const totalTokens = Math.ceil(combinedContent.length / 4)
  let processedContent: string
  
  if (totalTokens > 100000) {
    // Use hierarchical summarization
    const longContext = await processLongContext({
      content: combinedContent,
      summarizationDepth: 'deep',
      crossReference: true,
    })
    processedContent = longContext.hierarchicalSummary.detailed
  } else {
    processedContent = combinedContent
  }
  
  // Build analysis prompt based on focus
  let analysisPrompt = `Analyze this codebase and provide:
1. Architecture overview
2. Component breakdown
3. Design patterns used
4. Dependency relationships`
  
  if (request.focus === 'dependencies') {
    analysisPrompt += `\n\nFocus on dependency analysis. Build a dependency graph.`
  } else if (request.focus === 'refactoring') {
    analysisPrompt += `\n\nFocus on refactoring opportunities. Identify code smells and improvement areas.`
  } else if (request.focus === 'documentation') {
    analysisPrompt += `\n\nFocus on documentation. Generate API docs and explanations.`
  }
  
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a codebase analysis engine. Analyze codebases and provide structured insights.',
        },
        {
          role: 'user',
          content: `${analysisPrompt}\n\nCodebase:\n\n${processedContent.substring(0, 100000)}`, // Limit to 100k chars
        },
      ],
      temperature: 0.3,
      max_tokens: 3000,
      response_format: { type: 'json_object' },
    })
    
    const content = response.choices[0]?.message?.content || '{}'
    const analysis = JSON.parse(content)
    
    // Build dependency graph from files
    const dependencyGraph = buildDependencyGraph(request.files)
    
    return {
      architecture: {
        overview: analysis.architecture?.overview || 'Codebase analysis completed',
        components: analysis.architecture?.components || [],
        patterns: analysis.patterns || [],
      },
      dependencyGraph,
      refactoringSuggestions: analysis.refactoringSuggestions,
      documentation: analysis.documentation,
    }
  } catch (error) {
    console.error('Repository analysis failed:', error)
    
    // Fallback: basic analysis
    const dependencyGraph = buildDependencyGraph(request.files)
    
    return {
      architecture: {
        overview: `Analyzed ${request.files.length} files`,
        components: request.files.map(f => ({
          name: f.path.split('/').pop() || f.path,
          description: `File: ${f.path}`,
          files: [f.path],
        })),
        patterns: [],
      },
      dependencyGraph,
    }
  }
}

/**
 * Build dependency graph from files
 */
function buildDependencyGraph(
  files: Array<{ path: string; content: string }>
): DependencyGraph {
  const nodes = files.map(f => ({
    id: f.path,
    type: 'file' as const,
    path: f.path,
  }))
  
  const edges: DependencyGraph['edges'] = []
  
  // Extract imports/dependencies (heuristic)
  for (const file of files) {
    const importMatches = file.content.match(/(?:import|require|from)\s+['"](.+?)['"]/g)
    if (importMatches) {
      for (const match of importMatches) {
        const imported = match.replace(/(?:import|require|from)\s+['"]/, '').replace(/['"]/, '')
        // Try to find matching file
        const targetFile = files.find(f => 
          f.path.includes(imported) || imported.includes(f.path.split('/').pop() || '')
        )
        
        if (targetFile) {
          edges.push({
            from: file.path,
            to: targetFile.path,
            type: 'imports',
          })
        }
      }
    }
  }
  
  return { nodes, edges }
}

/**
 * Refactor across files
 */
export async function refactorRepository(
  files: Array<{ path: string; content: string }>,
  refactoringGoal: string
): Promise<Array<{ path: string; originalContent: string; refactoredContent: string; changes: string[] }>> {
  const openai = getOpenAIClient()
  
  const refactoredFiles: Array<{
    path: string
    originalContent: string
    refactoredContent: string
    changes: string[]
  }> = []
  
  // Refactor each file
  for (const file of files) {
    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a code refactoring engine. Refactor code according to the goal while maintaining functionality.`,
          },
          {
            role: 'user',
            content: `Refactoring goal: ${refactoringGoal}\n\nFile: ${file.path}\n\nCode:\n${file.content}\n\nProvide refactored code and list of changes.`,
          },
        ],
        temperature: 0.3,
        max_tokens: 4000,
      })
      
      const content = response.choices[0]?.message?.content || ''
      
      // Extract refactored code and changes (heuristic)
      const codeMatch = content.match(/```[\w]*\n([\s\S]*?)\n```/)
      const refactoredContent = codeMatch ? codeMatch[1] : content
      
      const changes: string[] = []
      const changeMatches = content.match(/(?:Change|Refactor)[:\s]+(.+?)(?=\n|$)/gi)
      if (changeMatches) {
        changes.push(...changeMatches.map(m => m.replace(/^(?:Change|Refactor)[:\s]+/i, '').trim()))
      }
      
      refactoredFiles.push({
        path: file.path,
        originalContent: file.content,
        refactoredContent,
        changes: changes.length > 0 ? changes : ['Code refactored'],
      })
    } catch (error) {
      console.warn(`Failed to refactor ${file.path}:`, error)
      refactoredFiles.push({
        path: file.path,
        originalContent: file.content,
        refactoredContent: file.content, // No changes on error
        changes: [],
      })
    }
  }
  
  return refactoredFiles
}
