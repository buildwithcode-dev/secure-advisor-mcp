import type { CallerContext } from "../auth/context.js";
import type { Client } from "../data/types.js";

/** Keep only the last `visible` characters, e.g. "***-**-3456". */
export function maskTail(value: string, visible = 4): string {
  const keep = value.slice(-visible);
  return value.slice(0, -visible).replace(/[A-Za-z0-9]/g, "*") + keep;
}

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "***";
  return `${local.charAt(0)}***@${domain}`;
}

/**
 * Field-level masking. Callers without `pii:read` never see raw SSN, birth
 * date, phone, email or full account numbers; the data leaving the server is
 * already safe to place in an LLM context window.
 */
export function maskClient(client: Client, caller: CallerContext): Client {
  if (caller.scopes.has("pii:read")) return client;

  return {
    ...client,
    ssn: maskTail(client.ssn),
    dateOfBirth: `${client.dateOfBirth.slice(0, 4)}-**-**`,
    email: maskEmail(client.email),
    phone: maskTail(client.phone),
    accounts: client.accounts.map((a) => ({ ...a, accountNumber: maskTail(a.accountNumber) })),
  };
}
