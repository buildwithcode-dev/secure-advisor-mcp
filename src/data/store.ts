import type { Client, TenantId } from "./types.js";

export class NotFoundError extends Error {
  constructor(resource: string, id: string) {
    super(`${resource} not found: ${id}`);
    this.name = "NotFoundError";
  }
}

/**
 * Read-only client repository. Every query requires a tenant id, so a caller
 * can never read across tenants by mistake: there is no unscoped accessor.
 */
export class ClientStore {
  private readonly byTenant = new Map<TenantId, Map<string, Client>>();

  constructor(clients: readonly Client[]) {
    for (const client of clients) {
      let bucket = this.byTenant.get(client.tenantId);
      if (!bucket) {
        bucket = new Map();
        this.byTenant.set(client.tenantId, bucket);
      }
      bucket.set(client.clientId, structuredClone(client));
    }
  }

  list(tenantId: TenantId, filter: { advisorId?: string } = {}): Client[] {
    const bucket = this.byTenant.get(tenantId);
    if (!bucket) return [];
    return [...bucket.values()]
      .filter((c) => !filter.advisorId || c.advisorId === filter.advisorId)
      .map((c) => structuredClone(c));
  }

  get(tenantId: TenantId, clientId: string): Client {
    const client = this.byTenant.get(tenantId)?.get(clientId);
    // Same error for "wrong tenant" and "does not exist", so ids from other
    // tenants cannot be probed.
    if (!client) throw new NotFoundError("client", clientId);
    return structuredClone(client);
  }

  search(tenantId: TenantId, query: string, advisorId?: string): Client[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return this.list(tenantId, { advisorId }).filter(
      (c) => c.fullName.toLowerCase().includes(q) || c.notes.toLowerCase().includes(q),
    );
  }
}
