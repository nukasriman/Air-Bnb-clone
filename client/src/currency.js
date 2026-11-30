const currencyByCountry = {
  india: "INR",
  in: "INR",
  inr: "INR",

  "united states": "USD",
  usa: "USD",
  us: "USD",
  usd: "USD",

  "united kingdom": "GBP",
  uk: "GBP",
  gb: "GBP",
  gbp: "GBP",
};

export function getCurrencyCode(country) {
  const key = String(country || "").trim().toLowerCase();
  return currencyByCountry[key] || "USD";
}

export function formatCurrency(amount, countryOrCurrency) {
  const currency = getCurrencyCode(countryOrCurrency);
  const locale =
    currency === "INR"
      ? "en-IN"
      : currency === "GBP"
        ? "en-GB"
        : "en-US";

  const value = Number(amount);

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}