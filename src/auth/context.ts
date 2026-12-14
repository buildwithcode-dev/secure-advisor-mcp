import { createHash, timingSafeEqual } from "node:crypto";
import type { TenantId } from "../data/types.js";

export type Role = "advisor" | "compliance" | "assistant";

export type Scope = "clients:read" | "portfolio:read" | "pii:read";

export interface CallerContext {
  principalId: string;
  tenantId: TenantId;
  role: Role;
  /** When set, the caller only sees clients assigned to this advisor. */
  advisorId?: string;
  scopes: ReadonlySet<Scope>;
}

export interface KeyRecord {
  /** SHA-256 hex digest of the API key; plaintext keys are never stored. */
  keyHash: string;
  principalId: string;
  tenantId: TenantId;
  role: Role;
  advisorId?: string;
  scopes: Scope[];
}

export class AuthError extends Error {
  constructor(message = "invalid or missing API key") {
    super(message);
    this.name = "AuthError";
  }
}

export class ForbiddenError extends Error {
  constructor(scope: Scope) {
    super(`missing required scope: ${scope}`);
    this.name = "ForbiddenError";
  }
}

export const hashKey = (key: string): string =>
  createHash("sha256").update(key, "utf8").digest("hex");

export function resolveCaller(apiKey: string | undefined, keys: readonly KeyRecord[]): CallerContext {
  if (!apiKey) throw new AuthError();
  const presented = Buffer.from(hashKey(apiKey), "hex");

  for (const record of keys) {
    const stored = Buffer.from(record.keyHash, "hex");
    if (stored.length === presented.length && timingSafeEqual(stored, presented)) {
      return {
        principalId: record.principalId,
        tenantId: record.tenantId,
        role: record.role,
        advisorId: record.advisorId,
        scopes: new Set(record.scopes),
      };
    }
  }
  throw new AuthError();
}

export function requireScope(caller: CallerContext, scope: Scope): void {
  if (!caller.scopes.has(scope)) throw new ForbiddenError(scope);
}
