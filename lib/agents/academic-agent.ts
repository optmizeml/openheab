import { BaseAgent } from './base'
import type { Assignment } from '@/types/database'

export class AcademicAgent extends BaseAgent {
  getName(): string {
    return 'AcademicAgent'
  }

  async extractRubric(assignmentDescription: string): Promise<Record<string, any>> {
    const systemPrompt = `Extract assignment rubric and requirements from description.
Identify: deadlines, grading criteria, required sections, format requirements, word count, etc.`

    const userPrompt = `Extract rubric and requirements from this assignment:\n\n${assignmentDescription}\n\nReturn as JSON object.`

    const response = await this.generateResponse(systemPrompt, userPrompt)
    
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      return jsonMatch ? JSON.parse(jsonMatch[0]) : {}
    } catch (error) {
      console.error('Failed to parse rubric:', error)
      return {}
    }
  }

  async generateExecutionPlan(assignment: Assignment): Promise<Record<string, any>> {
    const systemPrompt = `Create a detailed execution plan for a university assignment.
Break it into phases with deadlines leading up to the final deadline.
Include research, outline, drafting, review, and submission phases.`

    const userPrompt = `Create execution plan for assignment:

Title: ${assignment.title}
Course: ${assignment.course_name || 'N/A'}
Deadline: ${assignment.deadline}
Description: ${assignment.description || '(no description)'}
Rubric: ${JSON.stringify(assignment.rubric, null, 2)}

Generate a phased plan with deadlines for each phase.`

    const response = await this.generateResponse(systemPrompt, userPrompt)

    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      const plan = jsonMatch ? JSON.parse(jsonMatch[0]) : { phases: [] }
      
      await this.supabase
        .from('assignments')
        .update({ execution_plan: plan, status: 'planning' })
        .eq('id', assignment.id)

      await this.logAction(
        'execution_plan_created',
        `Created execution plan for assignment: ${assignment.title}`,
        { assignmentId: assignment.id },
        { plan },
        'assignment',
        assignment.id
      )

      return plan
    } catch (error) {
      console.error('Failed to parse execution plan:', error)
      return { phases: [] }
    }
  }

  async generateOutline(assignment: Assignment): Promise<string> {
    const systemPrompt = `Create a detailed outline for an academic assignment.
Include main sections, subsections, and key points for each.
Follow the rubric requirements exactly.`

    const userPrompt = `Create outline for assignment:

Title: ${assignment.title}
Course: ${assignment.course_name || 'N/A'}
Rubric: ${JSON.stringify(assignment.rubric, null, 2)}
Description: ${assignment.description || '(no description)'}

Generate a structured outline with sections and subsections.`

    const outline = await this.generateResponse(systemPrompt, userPrompt)

    await this.supabase
      .from('assignments')
      .update({ outline, status: 'drafting' })
      .eq('id', assignment.id)

    await this.logAction(
      'outline_generated',
      `Generated outline for assignment: ${assignment.title}`,
      { assignmentId: assignment.id },
      { outline },
      'assignment',
      assignment.id
    )

    return outline
  }

  async draftSection(assignment: Assignment, sectionTitle: string): Promise<string> {
    const systemPrompt = `Draft a section of an academic assignment.
Be thorough, well-researched, and follow academic writing standards.
Match the user's communication style.`

    const userPrompt = `Draft the section "${sectionTitle}" for assignment:

Title: ${assignment.title}
Outline: ${assignment.outline || '(no outline)'}
Rubric: ${JSON.stringify(assignment.rubric, null, 2)}

Draft this section with appropriate detail and academic rigor.`

    const content = await this.generateResponse(systemPrompt, userPrompt)

    // Update assignment sections
    const currentSections = assignment.sections || []
    const sectionIndex = currentSections.findIndex(s => s.title === sectionTitle)
    
    const updatedSection = {
      title: sectionTitle,
      content,
      order: sectionIndex >= 0 ? currentSections[sectionIndex].order : currentSections.length,
    }

    const updatedSections = sectionIndex >= 0
      ? currentSections.map((s, i) => i === sectionIndex ? updatedSection : s)
      : [...currentSections, updatedSection]

    await this.supabase
      .from('assignments')
      .update({ sections: updatedSections })
      .eq('id', assignment.id)

    await this.logAction(
      'section_drafted',
      `Drafted section "${sectionTitle}" for assignment: ${assignment.title}`,
      { assignmentId: assignment.id, sectionTitle },
      { content },
      'assignment',
      assignment.id
    )

    return content
  }
}
