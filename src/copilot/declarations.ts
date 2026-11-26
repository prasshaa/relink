import { z } from "zod";
import { TOOL_NAMES, toolDescriptions, toolSchemas, type ToolName } from "../tools/schema.js";

type JsonSchema = {
  type?: string;
  description?: string;
  enum?: string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

/** Gemini function parameters derived from the Zod tool schemas. */
export function geminiParameters(name: ToolName): JsonSchema {
  return zodToJson(toolSchemas[name]).json;
}

export function geminiFunctionDeclarations() {
  return TOOL_NAMES.map((name) => ({
    name,
    description: toolDescriptions[name],
    parameters: geminiParameters(name),
  }));
}

function zodToJson(schema: z.ZodTypeAny): { json: JsonSchema; required: boolean } {
  if (schema instanceof z.ZodOptional) {
    const inner = zodToJson(schema.unwrap());
    if (schema.description && !inner.json.description) inner.json.description = schema.description;
    return { json: inner.json, required: false };
  }
  if (schema instanceof z.ZodDefault) {
    const inner = zodToJson(schema.removeDefault());
    if (schema.description && !inner.json.description) inner.json.description = schema.description;
    return { json: inner.json, required: false };
  }
  const description = schema.description;
  if (schema instanceof z.ZodString) {
    return { json: withDescription({ type: "string" }, description), required: true };
  }
  if (schema instanceof z.ZodNumber) {
    return { json: withDescription({ type: "number" }, description), required: true };
  }
  if (schema instanceof z.ZodBoolean) {
    return { json: withDescription({ type: "boolean" }, description), required: true };
  }
  if (schema instanceof z.ZodEnum) {
    return { json: withDescription({ type: "string", enum: [...schema.options] }, description), required: true };
  }
  if (schema instanceof z.ZodObject) {
    const properties: Record<string, JsonSchema> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(schema.shape)) {
      const converted = zodToJson(value as z.ZodTypeAny);
      properties[key] = converted.json;
      if (converted.required) required.push(key);
    }
    const json: JsonSchema = { type: "object", properties };
    if (required.length > 0) json.required = required;
    if (description) json.description = description;
    return { json, required: true };
  }
  throw new Error(`Unsupported Zod type for Gemini declarations: ${schema.constructor.name}`);
}

function withDescription(json: JsonSchema, description?: string): JsonSchema {
  if (description) json.description = description;
  return json;
}
