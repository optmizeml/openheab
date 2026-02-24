import type { ToolDefAny } from "./types";

const registry = new Map<string, ToolDefAny>();

export function registerTool(tool: ToolDefAny): void {
  if (registry.has(tool.name)) {
    throw new Error(`Tool already registered: ${tool.name}`);
  }
  registry.set(tool.name, tool);
}

export function getTool(name: string): ToolDefAny | undefined {
  return registry.get(name);
}

export function listTools(): ToolDefAny[] {
  return Array.from(registry.values());
}

export function hasTool(name: string): boolean {
  return registry.has(name);
}
