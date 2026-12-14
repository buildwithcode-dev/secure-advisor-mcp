export type TenantId = string;

export type RiskProfile = "conservative" | "moderate" | "growth" | "aggressive";

export interface Holding {
  symbol: string;
  assetClass: "equity" | "fixed_income" | "cash" | "alternative";
  marketValue: number;
}

export interface Account {
  accountId: string;
  accountNumber: string;
  type: "brokerage" | "ira" | "roth_ira" | "401k" | "trust";
  holdings: Holding[];
}

export interface Client {
  clientId: string;
  tenantId: TenantId;
  advisorId: string;
  fullName: string;
  email: string;
  phone: string;
  ssn: string;
  dateOfBirth: string;
  riskProfile: RiskProfile;
  accounts: Account[];
  notes: string;
}
