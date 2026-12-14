export function formatFcfa(amount: number) {
  return `${new Intl.NumberFormat("fr-FR").format(Math.round(amount))} F`;
}

export function lineTotal(lines: Array<{ priceFcfa: number; quantity: number }>) {
  return lines.reduce((sum, line) => sum + line.priceFcfa * line.quantity, 0);
}

export function subscriptionPrice() {
  const beta = Number(process.env.CLIENTPLUS_PRICE_BETA_FCFA ?? "25000");
  const monthly = Number(process.env.CLIENTPLUS_PRICE_MONTHLY_FCFA ?? "29900");
  return {
    beta: Number.isFinite(beta) ? beta : 25000,
    monthly: Number.isFinite(monthly) ? monthly : 29900,
  };
}
