import { useState } from 'react';
import {
  Box, Card, CardContent, Chip, Dialog, DialogContent, DialogTitle, Divider,
  FormControl, Grid, IconButton, InputLabel, MenuItem, Select, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Tooltip, Typography
} from '@mui/material';
import { IndianRupee, Percent, Receipt, Wallet, Clock, Eye, X, TrendingUp } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/shared/PageHeader';
import DataTable from '../../components/common/DataTable';
import KpiCard from '../../components/common/KpiCard';
import SearchBar from '../../components/common/SearchBar';
import Loader from '../../components/common/Loader';
import CustomerCategoryBadge from '../../components/common/CustomerCategoryBadge';
import StatusBadge from '../../components/common/StatusBadge';
import { customerPricingApi } from '../../api/customerPricingApi';
import { CUSTOMER_CATEGORY_OPTIONS, getCustomerCategoryMeta } from '../../constants/customerCategories';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

function InvoiceBreakdownDialog({ open, jobCardId, onClose }) {
  const { data: res, isLoading } = useQuery({
    queryKey: ['invoice-breakdown', jobCardId],
    queryFn: () => customerPricingApi.getInvoiceBreakdown(jobCardId),
    enabled: Boolean(open && jobCardId),
  });

  const detail = res?.data;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box>
          <Typography variant="h6" fontWeight={800}>
            Invoice Breakdown {detail ? `· ${detail.jobCardNo}` : ''}
          </Typography>
          {detail && (
            <Typography variant="caption" color="text.secondary">
              {detail.location?.locationName || '-'} · Created {formatDateTime(detail.createdAt)}
            </Typography>
          )}
        </Box>
        <IconButton size="small" onClick={onClose}>
          <X size={18} />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ p: 3 }}>
        {isLoading || !detail ? (
          <Loader text="Loading invoice breakdown..." />
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Box sx={{ p: 2, bgcolor: '#F8FAFC', borderRadius: 2, border: '1px solid #E2E8F0' }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>CUSTOMER</Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                    <Typography variant="subtitle2" fontWeight={800}>{detail.customer?.fullName}</Typography>
                    <CustomerCategoryBadge category={detail.customer?.customerCategory} label={detail.customer?.customerCategoryLabel} />
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {detail.customer?.mobileNo} {detail.customer?.emailId ? `· ${detail.customer.emailId}` : ''}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <Box sx={{ p: 2, bgcolor: '#F8FAFC', borderRadius: 2, border: '1px solid #E2E8F0' }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>VEHICLE & STATUS</Typography>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ mt: 0.5 }}>
                    {detail.vehicle?.registrationNo} · {detail.vehicle?.makeModel}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, mt: 0.75, alignItems: 'center' }}>
                    <StatusBadge status={detail.statusCode} />
                    <Chip size="small" variant="outlined" label={`Source: ${detail.summary?.appliedPricingSource || 'CATEGORY_RULE'}`} />
                  </Box>
                </Box>
              </Grid>
            </Grid>

            <Box sx={{ border: '1px solid #E2E8F0', borderRadius: 2, overflow: 'hidden' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#F1F5F9' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Service</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>Qty</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>Base Price</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>Multiplier</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>Unit Price</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>Line Total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(detail.items || []).map((item) => (
                    <TableRow key={item.id} sx={{ opacity: item.isExcludedFromBill ? 0.55 : 1 }}>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {item.serviceName}
                          {item.isAdditional && <Chip size="small" label="Additional" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />}
                          {item.isExcludedFromBill && <Chip size="small" color="error" label="Rejected" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{item.quantity}</TableCell>
                      <TableCell align="right">{formatCurrency(item.basePrice)}</TableCell>
                      <TableCell align="right">{item.multiplierApplied}x</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>{formatCurrency(item.unitPrice)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        {item.isExcludedFromBill ? `(-${formatCurrency(item.lineTotal)})` : formatCurrency(item.lineTotal)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>

            <Box sx={{ p: 2.5, bgcolor: '#F8FAFC', borderRadius: 2, border: '1px solid #E2E8F0', maxWidth: 420, ml: 'auto', width: '100%' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2" color="text.secondary">Base Subtotal (1.0x)</Typography>
                <Typography variant="body2" fontWeight={600}>{formatCurrency(detail.summary?.baseSubtotal)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  Adjusted Subtotal ({detail.summary?.priceMultiplier}x)
                </Typography>
                <Typography variant="body2" fontWeight={700}>{formatCurrency(detail.summary?.serviceSubtotal)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  Discount {detail.summary?.discountType !== 'NONE' && detail.summary?.discountValue > 0
                    ? `(${detail.summary.discountType === 'PERCENTAGE' ? `${detail.summary.discountValue}%` : `₹${detail.summary.discountValue}`})`
                    : ''}
                </Typography>
                <Typography variant="body2" fontWeight={700} color="success.main">
                  -{formatCurrency(detail.summary?.discountAmount)}
                </Typography>
              </Box>
              {detail.summary?.discountReason && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1, textAlign: 'right' }}>
                  {detail.summary.discountReason}
                </Typography>
              )}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2" color="text.secondary">Taxable Amount</Typography>
                <Typography variant="body2" fontWeight={600}>{formatCurrency(detail.summary?.taxableAmount)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2" color="text.secondary">Tax ({detail.summary?.taxRate}%)</Typography>
                <Typography variant="body2" fontWeight={700}>{formatCurrency(detail.summary?.taxAmount)}</Typography>
              </Box>
              <Divider sx={{ my: 1.5 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle1" fontWeight={800}>Grand Total</Typography>
                <Typography variant="h6" fontWeight={900} color="primary.main">
                  {formatCurrency(detail.summary?.finalAmount)}
                </Typography>
              </Box>
              {detail.paymentDoneAt && (
                <Typography variant="caption" color="success.main" fontWeight={700} display="block" sx={{ mt: 1, textAlign: 'right' }}>
                  Paid {formatCurrency(detail.paidAmount ?? detail.summary?.finalAmount)} via {detail.paymentMode || 'N/A'} on {formatDateTime(detail.paymentDoneAt)}
                </Typography>
              )}
            </Box>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function FinancialSummaryPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedJobCardId, setSelectedJobCardId] = useState(null);

  const filters = {
    category: category || undefined,
    status: status || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };

  const { data: summaryRes, isLoading: summaryLoading } = useQuery({
    queryKey: ['admin-financial-summary', filters],
    queryFn: () => customerPricingApi.getFinancialSummary(filters),
  });

  const { data: invoicesRes, isLoading: invoicesLoading } = useQuery({
    queryKey: ['admin-invoices', filters, search, page, limit],
    queryFn: () => customerPricingApi.getInvoices({
      ...filters,
      search: search || undefined,
      page,
      limit,
    }),
  });

  const totals = summaryRes?.data?.totals || {};
  const categoryBreakdown = summaryRes?.data?.categoryBreakdown || [];
  const invoices = invoicesRes?.data || [];

  const kpis = [
    { label: 'Gross Subtotal', value: formatCurrency(totals.grossSubtotal || 0), icon: Receipt, theme: 'navy' },
    { label: 'Total Discounts', value: formatCurrency(totals.totalDiscounts || 0), icon: Percent, theme: 'teal' },
    { label: 'Total Tax', value: formatCurrency(totals.totalTax || 0), icon: TrendingUp, theme: 'sky' },
    { label: 'Net Revenue', value: formatCurrency(totals.netRevenue || 0), icon: IndianRupee, theme: 'darkTeal' },
    { label: 'Collected', value: formatCurrency(totals.collectedAmount || 0), icon: Wallet, theme: 'teal' },
    { label: 'Pending', value: formatCurrency(totals.pendingAmount || 0), icon: Clock, theme: 'sky' },
  ];

  const columns = [
    {
      header: 'Job Card #',
      render: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={700}>{row.jobCardNo}</Typography>
          <Typography variant="caption" color="text.secondary">{formatDateTime(row.createdAt)}</Typography>
        </Box>
      ),
    },
    {
      header: 'Customer',
      render: (row) => (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
          <Typography variant="body2" fontWeight={700}>{row.customer?.fullName || '-'}</Typography>
          <CustomerCategoryBadge category={row.customer?.customerCategory} label={row.customer?.customerCategoryLabel} />
        </Box>
      ),
    },
    {
      header: 'Vehicle',
      render: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{row.vehicle?.registrationNo || '-'}</Typography>
          <Typography variant="caption" color="text.secondary">{row.vehicle?.makeModel || '-'}</Typography>
        </Box>
      ),
    },
    {
      header: 'Subtotal',
      render: (row) => <Typography variant="body2" fontWeight={600}>{formatCurrency(row.serviceSubtotal)}</Typography>,
    },
    {
      header: 'Multiplier',
      render: (row) => (
        <Chip size="small" label={`${row.priceMultiplier || 1}x`} color={(row.priceMultiplier || 1) > 1 ? 'error' : 'default'} variant="outlined" />
      ),
    },
    {
      header: 'Discount',
      render: (row) => (
        <Typography variant="body2" fontWeight={600} color={row.discountAmount > 0 ? 'success.main' : 'text.secondary'}>
          {row.discountAmount > 0 ? `-${formatCurrency(row.discountAmount)}` : '₹0.00'}
        </Typography>
      ),
    },
    {
      header: 'Tax',
      render: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{formatCurrency(row.taxAmount)}</Typography>
          <Typography variant="caption" color="text.secondary">{row.taxRate}%</Typography>
        </Box>
      ),
    },
    {
      header: 'Grand Total',
      render: (row) => <Typography variant="body2" fontWeight={800} color="primary.main">{formatCurrency(row.finalAmount)}</Typography>,
    },
    {
      header: 'Status',
      render: (row) => <StatusBadge status={row.statusCode} />,
    },
    {
      header: 'Breakdown',
      render: (row) => (
        <Tooltip title="View Itemized Breakdown">
          <IconButton size="small" color="primary" onClick={() => setSelectedJobCardId(row.id)}>
            <Eye size={16} />
          </IconButton>
        </Tooltip>
      ),
    },
  ];

  return (
    <Box sx={{ p: { xs: 2, md: '19px' }, bgcolor: '#F0F4FF', minHeight: '100%' }}>
      <PageHeader
        title="Financial Summary & Invoices"
        breadcrumbs={[{ label: 'Admin' }, { label: 'Financial Summary' }]}
      />

      <Card sx={{ mb: 3, p: 2.5, borderRadius: 0 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={3}>
            <SearchBar
              placeholder="Search job card, customer, vehicle..."
              value={search}
              onChange={(val) => { setSearch(val); setPage(1); }}
            />
          </Grid>
          <Grid item xs={6} md={2.25}>
            <FormControl size="small" fullWidth>
              <InputLabel>Customer Category</InputLabel>
              <Select label="Customer Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
                <MenuItem value="">All Categories</MenuItem>
                {CUSTOMER_CATEGORY_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} md={2.25}>
            <FormControl size="small" fullWidth>
              <InputLabel>Payment Status</InputLabel>
              <Select label="Payment Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="PAID">Paid</MenuItem>
                <MenuItem value="UNPAID">Unpaid</MenuItem>
                <MenuItem value="PAYMENT_PENDING">Payment Pending</MenuItem>
                <MenuItem value="PAYMENT_DONE">Payment Done</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} md={2.25}>
            <TextField
              type="date"
              size="small"
              fullWidth
              label="From"
              InputLabelProps={{ shrink: true }}
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            />
          </Grid>
          <Grid item xs={6} md={2.25}>
            <TextField
              type="date"
              size="small"
              fullWidth
              label="To"
              InputLabelProps={{ shrink: true }}
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            />
          </Grid>
        </Grid>
      </Card>

      {summaryLoading ? (
        <Loader text="Calculating financial summary..." />
      ) : (
        <>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {kpis.map((kpi, idx) => (
              <Grid item xs={12} sm={6} md={4} lg={2} key={idx}>
                <KpiCard label={kpi.label} value={kpi.value} icon={kpi.icon} theme={kpi.theme} />
              </Grid>
            ))}
          </Grid>

          <Grid container spacing={2} sx={{ mb: 3 }}>
            {categoryBreakdown.map((item) => {
              const meta = getCustomerCategoryMeta(item.categoryCode);
              return (
                <Grid item xs={12} md={4} key={item.categoryCode}>
                  <Card sx={{ borderRadius: 0, border: '1px solid', borderColor: meta.border }}>
                    <CardContent sx={{ p: 2.5 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                        <CustomerCategoryBadge category={item.categoryCode} label={item.displayName} size="medium" />
                        <Typography variant="caption" fontWeight={700} color="text.secondary">
                          {item.invoiceCount} job cards
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="body2" color="text.secondary">Net Revenue</Typography>
                        <Typography variant="body2" fontWeight={800}>{formatCurrency(item.netRevenue)}</Typography>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="body2" color="text.secondary">Discounts</Typography>
                        <Typography variant="body2" fontWeight={700} color="success.main">{formatCurrency(item.totalDiscounts)}</Typography>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary">Tax</Typography>
                        <Typography variant="body2" fontWeight={600}>{formatCurrency(item.totalTax)}</Typography>
                      </Box>
                    </CardContent>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        </>
      )}

      <Card sx={{ borderRadius: 0 }}>
        <DataTable
          columns={columns}
          data={invoices}
          isLoading={invoicesLoading}
          emptyMessage="No invoices found for the selected filters"
          serverSide={true}
          totalCount={invoicesRes?.meta?.total || 0}
          page={page - 1}
          rowsPerPage={limit}
          onPageChange={(newPage) => setPage(newPage + 1)}
          onRowsPerPageChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
        />
      </Card>

      <InvoiceBreakdownDialog
        open={Boolean(selectedJobCardId)}
        jobCardId={selectedJobCardId}
        onClose={() => setSelectedJobCardId(null)}
      />
    </Box>
  );
}
