import axiosInstance from './axiosInstance';
import { ENDPOINTS } from './endpoints';

export const customerPricingApi = {
  getCategoryRules: async () => axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.CATEGORY_RULES),

  updateCategoryRule: async (categoryCode, data) => (
    axiosInstance.put(ENDPOINTS.CUSTOMER_PRICING.UPDATE_CATEGORY_RULE(categoryCode), data)
  ),

  getCustomerDiscounts: async (params) => axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.CUSTOMER_DISCOUNTS, { params }),

  getCustomerPricingProfile: async (customerId) => (
    axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.CUSTOMER_PROFILE(customerId))
  ),

  createCustomerDiscount: async (data) => axiosInstance.post(ENDPOINTS.CUSTOMER_PRICING.CUSTOMER_DISCOUNTS, data),

  updateCustomerDiscount: async (id, data) => (
    axiosInstance.put(ENDPOINTS.CUSTOMER_PRICING.CUSTOMER_DISCOUNT_BY_ID(id), data)
  ),

  deleteCustomerDiscount: async (id) => (
    axiosInstance.delete(ENDPOINTS.CUSTOMER_PRICING.CUSTOMER_DISCOUNT_BY_ID(id))
  ),

  assignCustomerCategory: async (customerId, data) => (
    axiosInstance.patch(ENDPOINTS.CUSTOMER_PRICING.ASSIGN_CATEGORY(customerId), data)
  ),

  getTaxSettings: async (params) => axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.TAX_SETTINGS, { params }),

  updateTaxSettings: async (data) => axiosInstance.put(ENDPOINTS.CUSTOMER_PRICING.TAX_SETTINGS, data),

  previewPricing: async (data) => axiosInstance.post(ENDPOINTS.CUSTOMER_PRICING.PREVIEW, data),

  getFinancialSummary: async (params) => axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.FINANCIAL_SUMMARY, { params }),

  getInvoices: async (params) => axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.INVOICES, { params }),

  getInvoiceBreakdown: async (jobCardId) => axiosInstance.get(ENDPOINTS.CUSTOMER_PRICING.INVOICE_BREAKDOWN(jobCardId)),
};
