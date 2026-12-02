export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'ZWL', 'CAD', 'AUD'];

export function getCurrencyDigits(currency) {
  if (!SUPPORTED_CURRENCIES.includes(currency)) {
    throw new Error(`Unsupported currency: ${currency}`);
  }
  return new Intl.NumberFormat('en', { style: 'currency', currency })
    .resolvedOptions().maximumFractionDigits;
}

export function parseAmountToMinorUnits(value, currency) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter an amount greater than zero.');
  }
  const multiplier = 10 ** getCurrencyDigits(currency);
  const minorUnits = Math.round(amount * multiplier);
  if (!Number.isSafeInteger(minorUnits)) {
    throw new Error('The amount is too large to store safely.');
  }
  if (Math.abs(amount - (minorUnits / multiplier)) > 1e-9) {
    throw new Error(`This currency supports at most ${Math.log10(multiplier)} decimal places.`);
  }
  return minorUnits;
}

export function formatMinorUnits(amountMinor, currency, locale) {
  if (!Number.isSafeInteger(Number(amountMinor))) {
    throw new Error('The saved amount is outside the safe numeric range.');
  }
  const amount = Number(amountMinor) / (10 ** getCurrencyDigits(currency));
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

export function formatDecimalAmount(amountMinor, currency) {
  if (!Number.isSafeInteger(Number(amountMinor))) {
    throw new Error('The saved amount is outside the safe numeric range.');
  }
  const digits = getCurrencyDigits(currency);
  return (Number(amountMinor) / (10 ** digits)).toFixed(digits);
}
