import type { PrismaClient } from "@prisma/client";
import type { Plan } from "../plan/planSchemas";

export interface CreateRunResult {
  taskRunId: string;
  stepIds: string[];
}

/**
 * Create TaskRun and Step rows from a Plan. Steps are created with status "pending".
 */
export async function createTaskRunAndSteps(
  prisma: PrismaClient,
  taskId: string,
  plan: Plan
): Promise<CreateRunResult> {
  const taskRun = await prisma.taskRun.create({
    data: {
      taskId,
      result: null,
    },
  });

  const stepIds: string[] = [];
  for (let i = 0; i < plan.steps.length; i++) {
    const sp = plan.steps[i]!;
    const step = await prisma.step.create({
      data: {
        taskId,
        runId: taskRun.id,
        orderIndex: i,
        type: sp.type,
        toolUsed: "google",
        status: "pending",
        inputParams: sp.input as object,
      },
    });
    stepIds.push(step.id);
  }

  return { taskRunId: taskRun.id, stepIds };
}
