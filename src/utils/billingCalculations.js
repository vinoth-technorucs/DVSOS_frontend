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

export const extractAuthoritativeBillingSummary = (jobCard) => {
  const billing = jobCard?.billing || {};
  const services = Array.isArray(jobCard?.services) ? jobCard.services : [];
  const computedSubtotal = services
    .filter((s) => {
      const status = String(s.serviceStatus?.statusCode || s.status || '').toUpperCase();
      const approvalStatus = String(s.approvalStatus?.statusCode || '').toUpperCase();
      return status !== 'REJECTED' && status !== 'CANCELLED' && approvalStatus !== 'REJECTED';
    })
    .reduce((sum, s) => sum + (Number(s.price || 0) * Number(s.quantity || 1)), 0);

  const rawSubtotal = billing.serviceSubtotal ?? jobCard?.serviceSubtotal;
  const serviceSubtotal = roundCurrency(
    rawSubtotal !== null && rawSubtotal !== undefined ? Number(rawSubtotal) : computedSubtotal
  );

  const discountAmount = roundCurrency(Number(billing.discountAmount ?? jobCard?.discountAmount ?? 0));
  const discountType = billing.discountType ?? jobCard?.discountType ?? 'NONE';
  const discountValue = Number(billing.discountValue ?? jobCard?.discountValue ?? 0);
  const discountReason = billing.discountReason ?? jobCard?.discountReason ?? null;

  const rawTaxRate = billing.taxRate ?? jobCard?.taxRate;
  const taxRate = roundCurrency(rawTaxRate !== null && rawTaxRate !== undefined ? Number(rawTaxRate) : 0);

  const taxableAmount = Math.max(0, roundCurrency(serviceSubtotal - discountAmount));
  const rawTaxAmount = billing.taxAmount ?? jobCard?.taxAmount;
  const taxAmount = roundCurrency(
    rawTaxAmount !== null && rawTaxAmount !== undefined
      ? Number(rawTaxAmount)
      : (taxableAmount * taxRate) / 100
  );

  const rawFinal = billing.finalAmount ?? jobCard?.finalAmount;
  const fallbackEstimate = Number(jobCard?.totalEstimate || 0);
  const finalAmount = roundCurrency(
    rawFinal !== null && rawFinal !== undefined
      ? Number(rawFinal)
      : (fallbackEstimate > 0 ? fallbackEstimate : taxableAmount + taxAmount)
  );

  return {
    serviceSubtotal,
    discountType,
    discountValue,
    discountAmount,
    discountReason,
    taxableAmount,
    taxRate,
    taxAmount,
    finalAmount,
  };
};

export const isAdminRole = (role, user) => {
  const normalizedRole = String(role || user?.role?.slug || user?.roleSlug || '').toLowerCase().replace(/[-_\s]/g, '');
  if (normalizedRole === 'admin' || normalizedRole === 'superadmin') return true;
  return Array.isArray(user?.modules) && user.modules.includes('admin');
};
