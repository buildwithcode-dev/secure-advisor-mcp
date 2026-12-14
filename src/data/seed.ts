import type { Client } from "./types.js";

/**
 * Synthetic demo data. Every name, number and identifier here is fictional.
 */
export const seedClients: Client[] = [
  {
    clientId: "cl_1001",
    tenantId: "tenant_northwind",
    advisorId: "adv_01",
    fullName: "Avery Collins",
    email: "avery.collins@example.com",
    phone: "+1-555-0101",
    ssn: "900-12-3456",
    dateOfBirth: "1978-04-12",
    riskProfile: "moderate",
    notes: "Planning to fund college for two children by 2030.",
    accounts: [
      {
        accountId: "ac_1",
        accountNumber: "NW-44120987",
        type: "brokerage",
        holdings: [
          { symbol: "VTI", assetClass: "equity", marketValue: 182_500 },
          { symbol: "BND", assetClass: "fixed_income", marketValue: 96_000 },
          { symbol: "CASH", assetClass: "cash", marketValue: 12_300 },
        ],
      },
      {
        accountId: "ac_2",
        accountNumber: "NW-44120988",
        type: "roth_ira",
        holdings: [{ symbol: "VXUS", assetClass: "equity", marketValue: 64_250 }],
      },
    ],
  },
  {
    clientId: "cl_1002",
    tenantId: "tenant_northwind",
    advisorId: "adv_02",
    fullName: "Jordan Reyes",
    email: "jordan.reyes@example.com",
    phone: "+1-555-0102",
    ssn: "900-98-7654",
    dateOfBirth: "1965-11-30",
    riskProfile: "conservative",
    notes: "Retiring in 2027; wants predictable monthly income.",
    accounts: [
      {
        accountId: "ac_3",
        accountNumber: "NW-55031122",
        type: "ira",
        holdings: [
          { symbol: "BND", assetClass: "fixed_income", marketValue: 410_000 },
          { symbol: "SCHD", assetClass: "equity", marketValue: 150_000 },
        ],
      },
    ],
  },
  {
    clientId: "cl_2001",
    tenantId: "tenant_bluepeak",
    advisorId: "adv_10",
    fullName: "Morgan Patel",
    email: "morgan.patel@example.com",
    phone: "+1-555-0201",
    ssn: "900-55-1212",
    dateOfBirth: "1990-02-08",
    riskProfile: "growth",
    notes: "Equity compensation from employer; concentrated position risk.",
    accounts: [
      {
        accountId: "ac_4",
        accountNumber: "BP-77001234",
        type: "brokerage",
        holdings: [
          { symbol: "QQQ", assetClass: "equity", marketValue: 220_000 },
          { symbol: "REIT", assetClass: "alternative", marketValue: 40_000 },
        ],
      },
    ],
  },
];
