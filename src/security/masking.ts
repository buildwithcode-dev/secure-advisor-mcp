import type { CallerContext } from "../auth/context.js";
import type { Client } from "../data/types.js";

const maskAlnum = (value: string) => value.replace(/[A-Za-z0-9]/g, "*");

/**
 * Keep only the last `visible` characters, e.g. "***-**-3456". Values that are
 * not longer than the visible tail are masked completely, so a short value is
 * never returned in full.
 */
export function maskTail(value: string, visible = 4): string {
  const tail = Math.max(0, Math.floor(visible));
  if (tail === 0 || value.length <= tail) return maskAlnum(value);
  return maskAlnum(value.slice(0, -tail)) + value.slice(-tail);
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
