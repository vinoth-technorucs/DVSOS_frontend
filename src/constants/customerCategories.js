export const CUSTOMER_CATEGORIES = {
  SPECIAL: 'SPECIAL',
  NORMAL: 'NORMAL',
  PROBLEMATIC: 'PROBLEMATIC',
};

export const CUSTOMER_CATEGORY_META = {
  SPECIAL: {
    code: 'SPECIAL',
    label: 'Priority',
    color: '#B45309',
    bg: '#FEF3C7',
    border: '#FCD34D',
    description: 'Priority customer eligible for special discount',
  },
  NORMAL: {
    code: 'NORMAL',
    label: 'Regular',
    color: '#475569',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    description: 'Standard customer pricing',
  },
  PROBLEMATIC: {
    code: 'PROBLEMATIC',
    label: 'Watchlist',
    color: '#B91C1C',
    bg: '#FEE2E2',
    border: '#FCA5A5',
    description: 'Watchlist account — pricing and discounts managed by Admin',
  },
};

export const CUSTOMER_CATEGORY_OPTIONS = [
  { value: 'SPECIAL', label: 'Priority' },
  { value: 'NORMAL', label: 'Regular' },
  { value: 'PROBLEMATIC', label: 'Watchlist' },
];

export const DISCOUNT_TYPE_OPTIONS = [
  { value: 'NONE', label: 'No Discount' },
  { value: 'PERCENTAGE', label: 'Percentage (%)' },
  { value: 'FIXED', label: 'Fixed Amount (₹)' },
];

export const getCustomerCategoryMeta = (code) => {
  const normalized = String(code || '').trim().toUpperCase();
  return CUSTOMER_CATEGORY_META[normalized] || CUSTOMER_CATEGORY_META.NORMAL;
};

export const formatDiscountLabel = (discountType, discountValue, maxDiscountAmount = null) => {
  const type = String(discountType || 'NONE').toUpperCase();
  const value = Number(discountValue || 0);
  if (type === 'NONE' || value <= 0) return 'No discount';
  if (type === 'PERCENTAGE') {
    const cap = maxDiscountAmount !== null && maxDiscountAmount !== undefined ? ` (max ₹${Number(maxDiscountAmount).toFixed(2)})` : '';
    return `${value}% off${cap}`;
  }
  return `₹${value.toFixed(2)} off`;
};
