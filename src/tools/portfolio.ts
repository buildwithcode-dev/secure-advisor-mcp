import type { Client, Holding } from "../data/types.js";

export interface PortfolioSummary {
  clientId: string;
  totalMarketValue: number;
  accountCount: number;
  allocation: Record<Holding["assetClass"], { value: number; percent: number }>;
}

const ASSET_CLASSES: Holding["assetClass"][] = ["equity", "fixed_income", "cash", "alternative"];

/** Round to 2 decimals without float drift showing up in the output. */
const round2 = (n: number) => Math.round(n * 100) / 100;

export function summarizePortfolio(client: Client): PortfolioSummary {
  const totals = Object.fromEntries(ASSET_CLASSES.map((c) => [c, 0])) as Record<
    Holding["assetClass"],
    number
  >;

  for (const account of client.accounts) {
    for (const h of account.holdings) totals[h.assetClass] += h.marketValue;
  }

  const total = ASSET_CLASSES.reduce((sum, c) => sum + totals[c], 0);
  const allocation = Object.fromEntries(
    ASSET_CLASSES.map((c) => [
      c,
      { value: totals[c], percent: total === 0 ? 0 : round2((totals[c] / total) * 100) },
    ]),
  ) as PortfolioSummary["allocation"];

  return {
    clientId: client.clientId,
    totalMarketValue: total,
    accountCount: client.accounts.length,
    allocation,
  };
}
