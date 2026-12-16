export const roundCurrency = (value) => Number((Number(value) || 0).toFixed(2));

export const parseOptionalBillingNumber = (value) => {
  if (value === '' || value === null || value === undefined) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

export const computeBillingTotals = ({
  itemsSubtotal = 0,
  discountAmount = 0,
  taxRate = 0,
  manualSubtotal = '',
  manualTaxAmount = '',
  manualFinalAmount = '',
}) => {
  const customSubtotal = parseOptionalBillingNumber(manualSubtotal);
  const serviceSubtotal = roundCurrency(customSubtotal !== null ? customSubtotal : Math.max(0, Number(itemsSubtotal) || 0));

  const parsedDiscount = parseOptionalBillingNumber(discountAmount);
  const effectiveDiscount = roundCurrency(parsedDiscount !== null ? parsedDiscount : 0);

  const parsedRate = parseOptionalBillingNumber(taxRate);
  const effectiveTaxRate = roundCurrency(parsedRate !== null ? parsedRate : 0);

  const taxableAmount = Math.max(0, roundCurrency(serviceSubtotal - effectiveDiscount));

  const customTax = parseOptionalBillingNumber(manualTaxAmount);
  const taxAmount = roundCurrency(customTax !== null ? customTax : (taxableAmount * effectiveTaxRate) / 100);

  const customFinal = parseOptionalBillingNumber(manualFinalAmount);
  const finalAmount = roundCurrency(customFinal !== null ? customFinal : taxableAmount + taxAmount);

  return {
    serviceSubtotal,
    discountAmount: effectiveDiscount,
    taxRate: effectiveTaxRate,
    taxAmount,
    finalAmount,
    hasSubtotalOverride: customSubtotal !== null,
    hasTaxOverride: customTax !== null,
    hasFinalOverride: customFinal !== null,
  };
};

export const buildBillingPayload = (billingState, totals) => ({
  ...(totals.hasSubtotalOverride ? { serviceSubtotal: totals.serviceSubtotal } : {}),
  discountAmount: totals.discountAmount,
  taxRate: totals.taxRate,
  ...(totals.hasTaxOverride ? { taxAmount: totals.taxAmount } : {}),
  ...(totals.hasFinalOverride ? { finalAmount: totals.finalAmount } : {}),
});
