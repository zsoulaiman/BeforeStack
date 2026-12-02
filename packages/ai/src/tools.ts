import { asSchema, tool as aiSdkTool, type Tool, type ToolExecuteFunction } from "ai";
import type { z } from "zod";
import type { ToolSideEffectClass } from "@presales/schemas";

export interface PresalesToolMeta {
  id: string;
  sideEffectClass: ToolSideEffectClass;
  version: string;
}

export interface PresalesToolDefinition<
  INPUT,
  OUTPUT,
  CONTEXT extends Record<string, unknown> = Record<string, unknown>,
> {
  description?: string;
  inputSchema: z.ZodType<INPUT>;
  execute: ToolExecuteFunction<INPUT, OUTPUT, CONTEXT>;
}

/**
 * Thin wrapper over the AI SDK's `tool()` that attaches our own governance metadata (stack §37).
 * `sideEffectClass` drives the approval policy — `READ`/`PROPOSE` tools execute automatically;
 * `WRITE`/`IRREVERSIBLE` tools are not wired into Diana in this increment (blueprint §16: those
 * actions get an explicit human approval UI first, added alongside proposals/partners).
 */
export function definePresalesTool<
  INPUT,
  OUTPUT,
  CONTEXT extends Record<string, unknown> = Record<string, unknown>,
>(
  meta: PresalesToolMeta,
  definition: PresalesToolDefinition<INPUT, OUTPUT, CONTEXT>,
): Tool<INPUT, OUTPUT, CONTEXT> {
  if (meta.sideEffectClass === "WRITE" || meta.sideEffectClass === "IRREVERSIBLE") {
    throw new Error(
      `Tool ${meta.id} declares side-effect class ${meta.sideEffectClass}, which requires an approval workflow not yet implemented — refusing to register it.`,
    );
  }

  const tool = {
    description: definition.description,
    inputSchema: asSchema(definition.inputSchema),
    execute: definition.execute,
  } as unknown as Tool<INPUT, OUTPUT, CONTEXT> & {
    execute: ToolExecuteFunction<INPUT, OUTPUT, CONTEXT>;
  };

  return aiSdkTool(tool) as Tool<INPUT, OUTPUT, CONTEXT>;
}

export type { Tool };
