import { readFileSync } from "node:fs";
import { z } from "zod";
import type { KeyRecord } from "./context.js";

const keyRecordSchema = z
  .object({
    keyHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "keyHash must be a lowercase SHA-256 hex digest"),
    principalId: z.string().min(1),
    tenantId: z.string().min(1),
    role: z.enum(["advisor", "compliance", "assistant"]),
    advisorId: z.string().min(1).optional(),
    scopes: z.array(z.enum(["clients:read", "portfolio:read", "pii:read"])).min(1),
  })
  .strict()
  // Without an advisorId an advisor would not be pinned to a book of business
  // and would see every client in the tenant.
  .refine((r) => r.role !== "advisor" || r.advisorId !== undefined, {
    message: "advisor keys must set advisorId",
    path: ["advisorId"],
  });

const registrySchema = z.array(keyRecordSchema).min(1, "key registry is empty");

export class KeyRegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyRegistryError";
  }
}

/** Validate a parsed key registry. Plaintext keys are never accepted, only hashes. */
export function parseKeyRegistry(data: unknown): KeyRecord[] {
  const result = registrySchema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? ` at ${issue.path.join(".")}` : "";
    throw new KeyRegistryError(`invalid key registry${where}: ${issue?.message ?? "unknown error"}`);
  }

  const seen = new Set<string>();
  for (const record of result.data) {
    if (seen.has(record.keyHash)) {
      throw new KeyRegistryError(`duplicate keyHash for principal ${record.principalId}`);
    }
    seen.add(record.keyHash);
  }
  return result.data;
}

export function loadKeyRegistry(path: string): KeyRecord[] {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    throw new KeyRegistryError(`cannot read key registry ${path}: ${(err as Error).message}`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new KeyRegistryError(`key registry ${path} is not valid JSON`);
  }
  return parseKeyRegistry(data);
}
