import { useEffect, useState } from 'react';
import {
  Box, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, FormControl, FormControlLabel, Grid, IconButton, InputLabel, MenuItem,
  Select, Switch, Tab, Tabs, TextField, Tooltip, Typography, Autocomplete, CircularProgress
} from '@mui/material';
import { Plus, Edit, Trash2, Save, Percent, Settings2, Users } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/shared/PageHeader';
import DataTable from '../../components/common/DataTable';
import Button from '../../components/common/Button';
import SearchBar from '../../components/common/SearchBar';
import ConfirmDeleteDialog from '../../components/common/ConfirmDeleteDialog';
import CustomerCategoryBadge from '../../components/common/CustomerCategoryBadge';
import Loader from '../../components/common/Loader';
import { customerPricingApi } from '../../api/customerPricingApi';
import { customerApi } from '../../api/customerApi';
import { toastSuccess, toastError } from '../../notifications/toast';
import {
  CUSTOMER_CATEGORY_OPTIONS,
  DISCOUNT_TYPE_OPTIONS,
  formatDiscountLabel,
  getCustomerCategoryMeta
} from '../../constants/customerCategories';

function CategoryRuleCard({ rule, onSave, isSaving }) {
  const meta = getCustomerCategoryMeta(rule.categoryCode);
  const [form, setForm] = useState({
    displayName: rule.displayName || meta.label,
    discountType: rule.discountType || 'NONE',
    discountValue: String(rule.discountValue ?? 0),
    maxDiscountAmount: rule.maxDiscountAmount !== null && rule.maxDiscountAmount !== undefined ? String(rule.maxDiscountAmount) : '',
    priceMultiplier: String(rule.priceMultiplier ?? 1),
    description: rule.description || '',
    isActive: Boolean(rule.isActive),
  });

  useEffect(() => {
    setForm({
      displayName: rule.displayName || meta.label,
      discountType: rule.discountType || 'NONE',
      discountValue: String(rule.discountValue ?? 0),
      maxDiscountAmount: rule.maxDiscountAmount !== null && rule.maxDiscountAmount !== undefined ? String(rule.maxDiscountAmount) : '',
      priceMultiplier: String(rule.priceMultiplier ?? 1),
      description: rule.description || '',
      isActive: Boolean(rule.isActive),
    });
  }, [rule, meta.label]);

  const handleSubmit = () => {
    onSave(rule.categoryCode, {
      displayName: form.displayName.trim(),
      discountType: form.discountType,
      discountValue: form.discountType === 'NONE' ? 0 : Number(form.discountValue || 0),
      maxDiscountAmount: form.discountType === 'PERCENTAGE' && form.maxDiscountAmount !== '' ? Number(form.maxDiscountAmount) : null,
      priceMultiplier: Number(form.priceMultiplier || 1),
      description: form.description.trim() || null,
      isActive: form.isActive,
    });
  };

  return (
    <Card sx={{ borderRadius: 2, border: '1px solid', borderColor: meta.border, height: '100%' }}>
      <Box sx={{ px: 2.5, py: 2, bgcolor: meta.bg, borderBottom: '1px solid', borderColor: meta.border, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <CustomerCategoryBadge category={rule.categoryCode} label={form.displayName} size="medium" />
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={form.isActive}
              onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
            />
          }
          label={<Typography variant="caption" fontWeight={700}>{form.isActive ? 'Active' : 'Inactive'}</Typography>}
          sx={{ m: 0 }}
        />
      </Box>
      <CardContent sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <TextField
          label="Display Label"
          size="small"
          fullWidth
          value={form.displayName}
          onChange={(e) => setForm((prev) => ({ ...prev, displayName: e.target.value }))}
        />
        <TextField
          label="Price Multiplier (x)"
          type="number"
          size="small"
          fullWidth
          value={form.priceMultiplier}
          onChange={(e) => setForm((prev) => ({ ...prev, priceMultiplier: e.target.value }))}
          inputProps={{ min: 0.1, max: 10, step: 0.1 }}
          helperText="1.0 = Normal, 2.0 = Doubled, 3.0 = Tripled"
        />
        <FormControl size="small" fullWidth>
          <InputLabel>Discount Type</InputLabel>
          <Select
            label="Discount Type"
            value={form.discountType}
            onChange={(e) => setForm((prev) => ({ ...prev, discountType: e.target.value }))}
          >
            {DISCOUNT_TYPE_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
            ))}
          </Select>
        </FormControl>
        {form.discountType !== 'NONE' && (
          <Grid container spacing={1.5}>
            <Grid item xs={form.discountType === 'PERCENTAGE' ? 6 : 12}>
              <TextField
                label={form.discountType === 'PERCENTAGE' ? 'Discount (%)' : 'Discount (₹)'}
                type="number"
                size="small"
                fullWidth
                value={form.discountValue}
                onChange={(e) => setForm((prev) => ({ ...prev, discountValue: e.target.value }))}
                inputProps={{ min: 0, max: form.discountType === 'PERCENTAGE' ? 100 : undefined, step: 0.01 }}
              />
            </Grid>
            {form.discountType === 'PERCENTAGE' && (
              <Grid item xs={6}>
                <TextField
                  label="Max Cap (₹)"
                  type="number"
                  size="small"
                  fullWidth
                  placeholder="Optional"
                  value={form.maxDiscountAmount}
                  onChange={(e) => setForm((prev) => ({ ...prev, maxDiscountAmount: e.target.value }))}
                  inputProps={{ min: 0, step: 0.01 }}
                />
              </Grid>
            )}
          </Grid>
        )}
        <TextField
          label="Description / Policy Note"
          size="small"
          fullWidth
          multiline
          rows={2}
          value={form.description}
          onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
        />
        <Box sx={{ bgcolor: '#F8FAFC', borderRadius: 1.5, p: 1.25, border: '1px solid #E2E8F0' }}>
          <Typography variant="caption" color="text.secondary" display="block">
            Example on ₹1,000 service:
          </Typography>
          <Typography variant="body2" fontWeight={700} color="#0F172A">
            {(() => {
              const adjusted = 1000 * (Number(form.priceMultiplier) || 1);
              let disc = 0;
              if (form.discountType === 'PERCENTAGE') {
                disc = (adjusted * (Number(form.discountValue) || 0)) / 100;
                if (form.maxDiscountAmount !== '') disc = Math.min(disc, Number(form.maxDiscountAmount) || 0);
              } else if (form.discountType === 'FIXED') {
                disc = Number(form.discountValue) || 0;
              }
              disc = Math.min(adjusted, Math.max(0, disc));
              return `₹${adjusted.toFixed(2)} - ₹${disc.toFixed(2)} = ₹${(adjusted - disc).toFixed(2)} before tax`;
            })()}
          </Typography>
        </Box>
        <Button
          variant="primary"
          leftIcon={Save}
          onClick={handleSubmit}
          isLoading={isSaving}
          sx={{ mt: 'auto' }}
        >
          Save {form.displayName} Rule
        </Button>
      </CardContent>
    </Card>
  );
}

const EMPTY_OVERRIDE_FORM = {
  customerId: null,
  customerObj: null,
  customerCategory: 'NORMAL',
  discountType: 'NONE',
  discountValue: '0',
  maxDiscountAmount: '',
  priceMultiplier: '',
  reason: '',
  isActive: true,
};

export default function CustomerPricingPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [savingCode, setSavingCode] = useState(null);

  const [overrideDialogOpen, setOverrideDialogOpen] = useState(false);
  const [editingOverride, setEditingOverride] = useState(null);
  const [overrideForm, setOverrideForm] = useState(EMPTY_OVERRIDE_FORM);
  const [customerSearch, setCustomerSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [taxRateInput, setTaxRateInput] = useState('');

  const { data: rulesRes, isLoading: rulesLoading } = useQuery({
    queryKey: ['customer-category-rules'],
    queryFn: customerPricingApi.getCategoryRules,
  });

  const { data: discountsRes, isLoading: discountsLoading } = useQuery({
    queryKey: ['customer-discounts', page, limit, search, categoryFilter],
    queryFn: () => customerPricingApi.getCustomerDiscounts({
      page,
      limit,
      search: search || undefined,
      category: categoryFilter || undefined,
    }),
  });

  const { data: taxRes, isLoading: taxLoading } = useQuery({
    queryKey: ['tax-settings'],
    queryFn: () => customerPricingApi.getTaxSettings(),
  });

  const { data: customersLookupRes, isFetching: customersLoading } = useQuery({
    queryKey: ['customers-lookup', customerSearch],
    queryFn: () => customerApi.getCustomers({ page: 1, limit: 25, search: customerSearch }),
    enabled: overrideDialogOpen && !editingOverride,
  });

  useEffect(() => {
    const rate = taxRes?.data?.taxRate;
    if (rate !== undefined && rate !== null) {
      setTaxRateInput(String(rate));
    }
  }, [taxRes]);

  const updateRuleMutation = useMutation({
    mutationFn: ({ categoryCode, payload }) => customerPricingApi.updateCategoryRule(categoryCode, payload),
    onMutate: ({ categoryCode }) => setSavingCode(categoryCode),
    onSuccess: () => {
      toastSuccess('Category rule updated successfully');
      queryClient.invalidateQueries({ queryKey: ['customer-category-rules'] });
    },
    onError: (err) => toastError(err?.response?.data?.message || err?.message || 'Failed to update rule'),
    onSettled: () => setSavingCode(null),
  });

  const saveOverrideMutation = useMutation({
    mutationFn: ({ id, payload }) => (
      id ? customerPricingApi.updateCustomerDiscount(id, payload) : customerPricingApi.createCustomerDiscount(payload)
    ),
    onSuccess: (_, vars) => {
      toastSuccess(vars.id ? 'Customer discount updated' : 'Customer discount created');
      setOverrideDialogOpen(false);
      setEditingOverride(null);
      setOverrideForm(EMPTY_OVERRIDE_FORM);
      queryClient.invalidateQueries({ queryKey: ['customer-discounts'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err) => toastError(err?.response?.data?.message || err?.message || 'Failed to save discount'),
  });

  const deleteOverrideMutation = useMutation({
    mutationFn: (id) => customerPricingApi.deleteCustomerDiscount(id),
    onSuccess: () => {
      toastSuccess('Customer discount deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['customer-discounts'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err) => toastError(err?.response?.data?.message || err?.message || 'Failed to delete discount'),
  });

  const updateTaxMutation = useMutation({
    mutationFn: (taxRate) => customerPricingApi.updateTaxSettings({ taxRate }),
    onSuccess: () => {
      toastSuccess('Global tax rate updated successfully');
      queryClient.invalidateQueries({ queryKey: ['tax-settings'] });
    },
    onError: (err) => toastError(err?.response?.data?.message || err?.message || 'Failed to update tax rate'),
  });

  const openCreateOverride = () => {
    setEditingOverride(null);
    setOverrideForm(EMPTY_OVERRIDE_FORM);
    setCustomerSearch('');
    setOverrideDialogOpen(true);
  };

  const openEditOverride = (row) => {
    setEditingOverride(row);
    setOverrideForm({
      customerId: row.customerId,
      customerObj: row.customer,
      customerCategory: row.customer?.customerCategory || 'NORMAL',
      discountType: row.discountType || 'NONE',
      discountValue: String(row.discountValue ?? 0),
      maxDiscountAmount: row.maxDiscountAmount !== null && row.maxDiscountAmount !== undefined ? String(row.maxDiscountAmount) : '',
      priceMultiplier: row.priceMultiplier !== null && row.priceMultiplier !== undefined ? String(row.priceMultiplier) : '',
      reason: row.reason || '',
      isActive: Boolean(row.isActive),
    });
    setOverrideDialogOpen(true);
  };

  const handleSaveOverride = () => {
    if (!editingOverride && !overrideForm.customerId) {
      toastError('Please select a customer');
      return;
    }

    const payload = {
      ...(editingOverride ? {} : { customerId: Number(overrideForm.customerId) }),
      customerCategory: overrideForm.customerCategory,
      discountType: overrideForm.discountType,
      discountValue: overrideForm.discountType === 'NONE' ? 0 : Number(overrideForm.discountValue || 0),
      maxDiscountAmount: overrideForm.discountType === 'PERCENTAGE' && overrideForm.maxDiscountAmount !== '' ? Number(overrideForm.maxDiscountAmount) : null,
      priceMultiplier: overrideForm.priceMultiplier !== '' ? Number(overrideForm.priceMultiplier) : null,
      reason: overrideForm.reason.trim() || null,
      isActive: overrideForm.isActive,
    };

    saveOverrideMutation.mutate({ id: editingOverride?.id || null, payload });
  };

  const rules = rulesRes?.data || [];
  const discounts = discountsRes?.data || [];
  const customerOptions = customersLookupRes?.data || [];

  const columns = [
    {
      header: 'Customer',
      render: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={700}>{row.customer?.fullName || '-'}</Typography>
          <Typography variant="caption" color="text.secondary">{row.customer?.mobileNo || '-'}</Typography>
        </Box>
      ),
    },
    {
      header: 'Category',
      render: (row) => (
        <CustomerCategoryBadge category={row.customer?.customerCategory} label={row.customer?.customerCategoryLabel} />
      ),
    },
    {
      header: 'Discount Rule',
      render: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {formatDiscountLabel(row.discountType, row.discountValue, row.maxDiscountAmount)}
        </Typography>
      ),
    },
    {
      header: 'Price Multiplier',
      render: (row) => (
        row.priceMultiplier !== null && row.priceMultiplier !== undefined
          ? <Chip size="small" label={`${row.priceMultiplier}x`} color={row.priceMultiplier > 1 ? 'error' : 'default'} variant="outlined" />
          : <Typography variant="caption" color="text.secondary">Inherits Category</Typography>
      ),
    },
    {
      header: 'Reason',
      render: (row) => <Typography variant="body2" color="text.secondary">{row.reason || '-'}</Typography>,
    },
    {
      header: 'Status',
      render: (row) => (
        <Chip
          size="small"
          label={row.isActive ? 'Active' : 'Inactive'}
          color={row.isActive ? 'success' : 'default'}
          variant="outlined"
        />
      ),
    },
    {
      header: 'Actions',
      render: (row) => (
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <Tooltip title="Edit Override">
            <IconButton size="small" color="primary" onClick={() => openEditOverride(row)}>
              <Edit size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete Override">
            <IconButton size="small" color="error" onClick={() => setDeleteTarget(row)}>
              <Trash2 size={16} />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <Box sx={{ p: { xs: 2, md: '19px' } }}>
      <PageHeader
        title="Pricing, Categories & Discounts"
        breadcrumbs={[{ label: 'Admin' }, { label: 'Pricing & Discounts' }]}
        actions={
          tab === 1 ? (
            <Button variant="primary" leftIcon={Plus} onClick={openCreateOverride}>
              Add Customer Discount
            </Button>
          ) : null
        }
      />

      <Card sx={{ mb: 3, borderRadius: 0 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Tab icon={<Percent size={16} />} iconPosition="start" label="Category Rules" />
          <Tab icon={<Users size={16} />} iconPosition="start" label="Customer Overrides" />
          <Tab icon={<Settings2 size={16} />} iconPosition="start" label="Tax Settings" />
        </Tabs>

        <Box sx={{ p: 3 }}>
          {tab === 0 && (
            rulesLoading ? <Loader text="Loading category rules..." /> : (
              <Grid container spacing={3}>
                {rules.map((rule) => (
                  <Grid item xs={12} md={4} key={rule.categoryCode}>
                    <CategoryRuleCard
                      rule={rule}
                      onSave={(categoryCode, payload) => updateRuleMutation.mutate({ categoryCode, payload })}
                      isSaving={savingCode === rule.categoryCode}
                    />
                  </Grid>
                ))}
              </Grid>
            )
          )}

          {tab === 1 && (
            <Box>
              <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
                <Box sx={{ width: { xs: '100%', md: 320 } }}>
                  <SearchBar
                    placeholder="Search customer name, code, mobile..."
                    value={search}
                    onChange={(val) => { setSearch(val); setPage(1); }}
                  />
                </Box>
                <FormControl size="small" sx={{ minWidth: 180 }}>
                  <InputLabel>Category</InputLabel>
                  <Select
                    label="Category"
                    value={categoryFilter}
                    onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
                  >
                    <MenuItem value="">All Categories</MenuItem>
                    {CUSTOMER_CATEGORY_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
              <DataTable
                columns={columns}
                data={discounts}
                isLoading={discountsLoading}
                emptyMessage="No customer-specific discount overrides configured"
                serverSide={true}
                totalCount={discountsRes?.meta?.total || 0}
                page={page - 1}
                rowsPerPage={limit}
                onPageChange={(newPage) => setPage(newPage + 1)}
                onRowsPerPageChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
              />
            </Box>
          )}

          {tab === 2 && (
            taxLoading ? <Loader text="Loading tax settings..." /> : (
              <Box sx={{ maxWidth: 500 }}>
                <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1 }}>
                  Global Default Tax / GST Rate
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  This rate is automatically applied and locked on all new and open job cards for Advisors and Supervisors.
                </Typography>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <TextField
                    label="Tax Rate (%)"
                    type="number"
                    size="small"
                    value={taxRateInput}
                    onChange={(e) => setTaxRateInput(e.target.value)}
                    inputProps={{ min: 0, max: 100, step: 0.01 }}
                    sx={{ width: 200 }}
                  />
                  <Button
                    variant="primary"
                    leftIcon={Save}
                    isLoading={updateTaxMutation.isPending}
                    onClick={() => updateTaxMutation.mutate(Number(taxRateInput || 0))}
                  >
                    Save Tax Rate
                  </Button>
                </Box>
                <Divider sx={{ my: 3 }} />
                <Typography variant="caption" color="text.secondary" display="block">
                  Preview on ₹1,000 taxable amount:
                </Typography>
                <Typography variant="body1" fontWeight={700}>
                  Tax: ₹{((1000 * (Number(taxRateInput) || 0)) / 100).toFixed(2)} · Total: ₹{(1000 + (1000 * (Number(taxRateInput) || 0)) / 100).toFixed(2)}
                </Typography>
              </Box>
            )
          )}
        </Box>
      </Card>

      <Dialog open={overrideDialogOpen} onClose={() => setOverrideDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editingOverride ? 'Edit Customer Discount Override' : 'Add Customer Discount Override'}
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.25, pt: '16px !important' }}>
          {!editingOverride ? (
            <Autocomplete
              options={customerOptions}
              loading={customersLoading}
              getOptionLabel={(opt) => `${opt.fullName} (${opt.mobileNo || ''})`}
              value={overrideForm.customerObj}
              onInputChange={(_, val) => setCustomerSearch(val)}
              onChange={(_, val) => setOverrideForm((prev) => ({
                ...prev,
                customerId: val?.id || null,
                customerObj: val || null,
                customerCategory: val?.customerCategory || 'NORMAL',
              }))}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Select Customer"
                  size="small"
                  required
                  InputProps={{
                    ...params.InputProps,
                    endAdornment: (
                      <>
                        {customersLoading ? <CircularProgress color="inherit" size={16} /> : null}
                        {params.InputProps.endAdornment}
                      </>
                    ),
                  }}
                />
              )}
            />
          ) : (
            <Box sx={{ p: 1.5, bgcolor: '#F8FAFC', borderRadius: 1.5, border: '1px solid #E2E8F0' }}>
              <Typography variant="subtitle2" fontWeight={700}>{editingOverride.customer?.fullName}</Typography>
              <Typography variant="caption" color="text.secondary">{editingOverride.customer?.mobileNo}</Typography>
            </Box>
          )}

          <FormControl size="small" fullWidth>
            <InputLabel>Customer Category</InputLabel>
            <Select
              label="Customer Category"
              value={overrideForm.customerCategory}
              onChange={(e) => setOverrideForm((prev) => ({ ...prev, customerCategory: e.target.value }))}
            >
              {CUSTOMER_CATEGORY_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth>
            <InputLabel>Discount Type</InputLabel>
            <Select
              label="Discount Type"
              value={overrideForm.discountType}
              onChange={(e) => setOverrideForm((prev) => ({ ...prev, discountType: e.target.value }))}
            >
              {DISCOUNT_TYPE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
              ))}
            </Select>
          </FormControl>

          {overrideForm.discountType !== 'NONE' && (
            <Grid container spacing={2}>
              <Grid item xs={overrideForm.discountType === 'PERCENTAGE' ? 6 : 12}>
                <TextField
                  label={overrideForm.discountType === 'PERCENTAGE' ? 'Discount (%)' : 'Discount (₹)'}
                  type="number"
                  size="small"
                  fullWidth
                  value={overrideForm.discountValue}
                  onChange={(e) => setOverrideForm((prev) => ({ ...prev, discountValue: e.target.value }))}
                  inputProps={{ min: 0, max: overrideForm.discountType === 'PERCENTAGE' ? 100 : undefined, step: 0.01 }}
                />
              </Grid>
              {overrideForm.discountType === 'PERCENTAGE' && (
                <Grid item xs={6}>
                  <TextField
                    label="Max Cap (₹)"
                    type="number"
                    size="small"
                    fullWidth
                    placeholder="Optional"
                    value={overrideForm.maxDiscountAmount}
                    onChange={(e) => setOverrideForm((prev) => ({ ...prev, maxDiscountAmount: e.target.value }))}
                    inputProps={{ min: 0, step: 0.01 }}
                  />
                </Grid>
              )}
            </Grid>
          )}

          <TextField
            label="Custom Price Multiplier (optional)"
            type="number"
            size="small"
            fullWidth
            placeholder="Leave empty to inherit category rule"
            value={overrideForm.priceMultiplier}
            onChange={(e) => setOverrideForm((prev) => ({ ...prev, priceMultiplier: e.target.value }))}
            inputProps={{ min: 0.1, max: 10, step: 0.1 }}
            helperText="E.g. 2.0 doubles service prices, 3.0 triples them"
          />

          <TextField
            label="Reason / Notes"
            size="small"
            fullWidth
            value={overrideForm.reason}
            onChange={(e) => setOverrideForm((prev) => ({ ...prev, reason: e.target.value }))}
          />

          <FormControlLabel
            control={
              <Switch
                checked={overrideForm.isActive}
                onChange={(e) => setOverrideForm((prev) => ({ ...prev, isActive: e.target.checked }))}
              />
            }
            label="Active"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="secondary" onClick={() => setOverrideDialogOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={handleSaveOverride} isLoading={saveOverrideMutation.isPending}>
            {editingOverride ? 'Save Changes' : 'Create Override'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer Discount"
        message={`Delete the custom discount override for ${deleteTarget?.customer?.fullName || 'this customer'}? They will revert to their category default rule.`}
        isLoading={deleteOverrideMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteOverrideMutation.mutate(deleteTarget.id)}
      />
    </Box>
  );
}
