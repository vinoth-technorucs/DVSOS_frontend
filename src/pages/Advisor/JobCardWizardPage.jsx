import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Card, CardContent, Chip, Divider, FormControlLabel, Grid, IconButton,
  Step, StepLabel, Stepper, Switch, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography
} from '@mui/material';
import {
  ArrowLeft, ArrowRight, Check, Lock, Minus, Plus, RotateCcw, Search, Trash2, Upload, X
} from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/shared/PageHeader';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import CustomerCategoryBadge from '../../components/common/CustomerCategoryBadge';
import ServiceItemAutocomplete from '../../components/common/ServiceItemAutocomplete';
import { advisorApi } from '../../api/advisorApi';
import { getCrmServiceItemsApi } from '../../api/jobCardApi';
import { customerPricingApi } from '../../api/customerPricingApi';
import useAuthStore from '../../store/useAuthStore';
import { isAdminRole } from '../../utils/billingCalculations';
import { formatCurrency } from '../../utils/formatters';
import { toastError, toastSuccess } from '../../notifications/toast';
import { ROUTES } from '../../config/routes';

const STEPS = [
  'Vehicle & Customer',
  'Line Items & Billing',
  'Photos',
];

const PHOTO_CATEGORIES = [
  { key: 'front', label: 'Front View' },
  { key: 'rear', label: 'Rear View' },
  { key: 'left', label: 'Left Side' },
  { key: 'right', label: 'Right Side' },
  { key: 'damage', label: 'Damage Photos' },
  { key: 'additional', label: 'Additional' },
];

const PHONE_REGEX = /^[0-9]{10}$/;

function SignatureCanvas({ onChange }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e) => {
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0F172A';
    drawingRef.current = true;
  };

  const draw = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    if (!hasStroke) setHasStroke(true);
  };

  const endDraw = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    canvasRef.current.toBlob((blob) => {
      if (blob) {
        onChange(new File([blob], 'customer_signature.png', { type: 'image/png' }));
      }
    }, 'image/png');
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    onChange(null);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="subtitle2" fontWeight={700}>
          Signature (Optional)
        </Typography>
        {hasStroke && (
          <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={clear}>
            Clear
          </Button>
        )}
      </Box>
      <Box
        sx={{
          border: '1px dashed #94A3B8',
          borderRadius: 2,
          bgcolor: '#FFFFFF',
          overflow: 'hidden',
          touchAction: 'none',
        }}
      >
        <canvas
          ref={canvasRef}
          width={640}
          height={180}
          style={{ width: '100%', height: 150, display: 'block', cursor: 'crosshair' }}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
      </Box>
      <Typography variant="caption" color="text.secondary">
        Optional on web. Draw with mouse or touch if the customer is present.
      </Typography>
    </Box>
  );
}

export default function JobCardWizardPage() {
  const { gateEntryId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { role, user } = useAuthStore();
  const isAdmin = isAdminRole(role, user);

  const [activeStep, setActiveStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [signatureFile, setSignatureFile] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [pricingPreview, setPricingPreview] = useState(null);

  const [stepOne, setStepOne] = useState({
    vehicleNumber: '',
    vehicleModel: '',
    odometerKm: '',
    ownerName: '',
    mobileNo: '',
    alternateMobileNo: '',
    comments: '',
  });

  const [selectedServices, setSelectedServices] = useState([]);
  const [includeTax, setIncludeTax] = useState(true);
  const [expectedDeliveryAt, setExpectedDeliveryAt] = useState('');
  const [adminDiscount, setAdminDiscount] = useState('');
  const [adminTaxRate, setAdminTaxRate] = useState('');

  const [photos, setPhotos] = useState({
    front: [],
    rear: [],
    left: [],
    right: [],
    damage: [],
    additional: [],
  });

  const initialEntry = location.state?.entry || null;

  const { data: detailRes, isLoading: entryLoading } = useQuery({
    queryKey: ['advisor-queue-detail', gateEntryId],
    queryFn: () => advisorApi.getQueueDetail(gateEntryId),
    enabled: Boolean(gateEntryId),
  });

  const entry = detailRes?.data?.entry || initialEntry;
  const customerId = entry?.customer?.id || null;

  const { data: servicesRes, isLoading: servicesLoading } = useQuery({
    queryKey: ['advisor-crm-service-items', customerId, gateEntryId],
    queryFn: () => getCrmServiceItemsApi({
      page: 1,
      limit: 1000,
      ...(customerId ? { customerId } : {}),
      ...(gateEntryId ? { gateEntryId } : {}),
    }),
    enabled: Boolean(entry),
    staleTime: 0,
  });

  const serviceCatalog = useMemo(() => {
    const list = servicesRes?.data?.serviceItems || [];
    return list.map((item) => ({
      id: item.id,
      serviceItemId: item.id,
      name: item.name,
      category: item.category || { name: 'General' },
      basePrice: Number(item.basePrice ?? item.defaultPrice ?? 0),
      catalogPrice: item.catalogPrice !== undefined ? Number(item.catalogPrice) : undefined,
      priceMultiplier: item.priceMultiplier !== undefined ? Number(item.priceMultiplier) : undefined,
      estimatedMinutes: item.estimatedMinutes || null,
    }));
  }, [servicesRes]);

  const pricingMetaFromList = servicesRes?.meta?.pricing || null;

  useEffect(() => {
    if (!entry) return;
    setStepOne((prev) => ({
      ...prev,
      vehicleNumber: entry.vehicle?.registrationNumber || prev.vehicleNumber,
      vehicleModel: entry.vehicle?.model || prev.vehicleModel,
      ownerName: entry.customer?.name || prev.ownerName,
      mobileNo: entry.customer?.mobileNo || prev.mobileNo,
      alternateMobileNo: entry.customer?.alternateMobileNo || prev.alternateMobileNo,
    }));
  }, [entry]);

  const servicesFingerprint = selectedServices
    .map((s) => `${s.serviceItemId}:${s.quantity}:${s.customPrice ?? ''}`)
    .join('|');

  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;

    const payload = {
      customerId: Number(customerId),
      includeTax,
      serviceItems: selectedServices.map((s) => ({
        serviceItemId: Number(s.serviceItemId || s.id),
        serviceName: s.name,
        quantity: Math.max(1, Number(s.quantity || 1)),
        ...(isAdmin && s.customPrice !== undefined ? { price: Number(s.customPrice) } : {}),
      })),
      ...(isAdmin && (adminDiscount !== '' || adminTaxRate !== '')
        ? {
          adminOverrides: {
            ...(adminDiscount !== '' ? { discountAmount: Number(adminDiscount) } : {}),
            ...(includeTax && adminTaxRate !== '' ? { taxRate: Number(adminTaxRate) } : {}),
          },
        }
        : {}),
    };

    customerPricingApi.previewPricing(payload)
      .then((res) => {
        if (cancelled) return;
        const data = res?.data;
        if (!data) return;
        setPricingPreview(data);

        if (!isAdmin && Array.isArray(data.services) && data.services.length > 0) {
          const priceMap = new Map(data.services.map((srv) => [Number(srv.serviceItemId), Number(srv.price)]));
          setSelectedServices((prev) => {
            let changed = false;
            const next = prev.map((item) => {
              const p = priceMap.get(Number(item.serviceItemId || item.id));
              if (p !== undefined && Number(item.unitPrice) !== p) {
                changed = true;
                return { ...item, unitPrice: p };
              }
              return item;
            });
            return changed ? next : prev;
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [customerId, includeTax, servicesFingerprint, isAdmin, adminDiscount, adminTaxRate]);

  const handleLookupVehicle = async () => {
    const reg = stepOne.vehicleNumber.trim();
    if (!reg) {
      toastError('Enter a vehicle number to lookup');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await advisorApi.lookupVehicle(reg);
      const data = res?.data;
      if (!data) {
        toastError('No previous vehicle record found');
        return;
      }
      setStepOne((prev) => ({
        ...prev,
        vehicleModel: data.model || prev.vehicleModel,
        ownerName: data.customer?.fullName || prev.ownerName,
        mobileNo: data.customer?.mobileNo || prev.mobileNo,
        alternateMobileNo: data.customer?.alternateMobileNo || prev.alternateMobileNo,
      }));
      toastSuccess('Vehicle details populated');
    } catch (err) {
      toastError(err?.message || 'Vehicle lookup failed');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleAddService = (catalogItem) => {
    setSelectedServices((prev) => {
      if (prev.some((s) => Number(s.serviceItemId) === Number(catalogItem.id))) return prev;
      return [
        ...prev,
        {
          serviceItemId: catalogItem.id,
          name: catalogItem.name,
          category: catalogItem.category?.name || 'General',
          unitPrice: Number(catalogItem.basePrice || 0),
          catalogPrice: catalogItem.catalogPrice,
          quantity: 1,
        },
      ];
    });
    setErrors((prev) => ({ ...prev, services: undefined }));
  };

  const handleToggleSelectAll = () => {
    if (selectedServices.length === serviceCatalog.length && serviceCatalog.length > 0) {
      setSelectedServices([]);
      return;
    }
    setSelectedServices(serviceCatalog.map((item) => ({
      serviceItemId: item.id,
      name: item.name,
      category: item.category?.name || 'General',
      unitPrice: Number(item.basePrice || 0),
      catalogPrice: item.catalogPrice,
      quantity: 1,
    })));
    setErrors((prev) => ({ ...prev, services: undefined }));
  };

  const handlePhotoUpload = (categoryKey, fileList) => {
    const incoming = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!incoming.length) return;
    setPhotos((prev) => ({
      ...prev,
      [categoryKey]: [
        ...prev[categoryKey],
        ...incoming.map((file) => ({
          id: `${categoryKey}-${Date.now()}-${Math.random()}`,
          file,
          previewUrl: URL.createObjectURL(file),
        })),
      ],
    }));
  };

  const handleRemovePhoto = (categoryKey, id) => {
    setPhotos((prev) => ({
      ...prev,
      [categoryKey]: prev[categoryKey].filter((p) => {
        if (p.id === id) URL.revokeObjectURL(p.previewUrl);
        return p.id !== id;
      }),
    }));
  };

  const validateStep = (stepIdx) => {
    const nextErrors = {};
    if (stepIdx === 0) {
      if (!stepOne.vehicleNumber.trim()) {
        nextErrors.vehicleNumber = 'Vehicle number is required';
      }
      if (!stepOne.vehicleModel.trim()) {
        nextErrors.vehicleModel = 'Vehicle model is required';
      }
      if (stepOne.odometerKm !== '' && (!/^\d+$/.test(stepOne.odometerKm) || Number(stepOne.odometerKm) < 0)) {
        nextErrors.odometerKm = 'Enter a valid kilometer reading';
      }
      if (!stepOne.ownerName.trim() || stepOne.ownerName.trim().length < 3) {
        nextErrors.ownerName = 'Owner name must be at least 3 characters';
      }
      if (!PHONE_REGEX.test(stepOne.mobileNo.trim())) {
        nextErrors.mobileNo = 'Enter a valid 10-digit mobile number';
      }
      if (stepOne.alternateMobileNo.trim() && !PHONE_REGEX.test(stepOne.alternateMobileNo.trim())) {
        nextErrors.alternateMobileNo = 'Enter a valid 10-digit alternate number';
      }
    } else if (stepIdx === 1) {
      if (selectedServices.length === 0) {
        nextErrors.services = 'Please add at least one line item';
      }
      if (!expectedDeliveryAt) {
        nextErrors.expectedDeliveryAt = 'Delivery date is required';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(activeStep)) return;
    setActiveStep((prev) => Math.min(STEPS.length - 1, prev + 1));
  };

  const handleSubmit = async () => {
    if (!validateStep(0)) {
      setActiveStep(0);
      return;
    }
    if (!validateStep(1)) {
      setActiveStep(1);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('gateEntryId', String(entry.gateEntryId || entry.id));
      formData.append('expectedDeliveryAt', new Date(expectedDeliveryAt).toISOString());
      if (stepOne.odometerKm !== '') {
        formData.append('odometerKm', String(Number(stepOne.odometerKm)));
      }
      formData.append('includeTax', String(includeTax));
      formData.append('vehicleInfo', JSON.stringify({
        registrationNo: stepOne.vehicleNumber.trim(),
        model: stepOne.vehicleModel.trim(),
        ...(stepOne.odometerKm !== '' ? { odometerKm: Number(stepOne.odometerKm) } : {}),
      }));
      formData.append('customerInfo', JSON.stringify({
        fullName: stepOne.ownerName.trim(),
        mobileNo: stepOne.mobileNo.trim(),
        ...(stepOne.alternateMobileNo.trim() ? { alternateMobileNo: stepOne.alternateMobileNo.trim() } : {}),
      }));
      formData.append('serviceItems', JSON.stringify(selectedServices.map((s) => ({
        serviceItemId: Number(s.serviceItemId),
        serviceName: s.name,
        quantity: Number(s.quantity || 1),
        ...(isAdmin && s.customPrice !== undefined ? { price: Number(s.customPrice) } : {}),
      }))));
      formData.append('billing', JSON.stringify({
        customerComplaint: stepOne.comments.trim() || null,
        includeTax,
        customer_approval: 'APPROVED',
        ...(isAdmin && adminDiscount !== '' ? { discountAmount: Number(adminDiscount) } : {}),
        ...(isAdmin && includeTax && adminTaxRate !== '' ? { taxRate: Number(adminTaxRate) } : {}),
      }));

      const photoCategories = [];
      Object.entries(photos).forEach(([cat, items]) => {
        items.forEach((p) => {
          formData.append('photos', p.file);
          photoCategories.push(cat.toUpperCase());
        });
      });

      if (signatureFile) {
        formData.append('photos', signatureFile);
        photoCategories.push('SIGNATURE');
      }

      if (photoCategories.length > 0) {
        formData.append('photoCategories', JSON.stringify(photoCategories));
      }

      await advisorApi.createFromGateEntry(formData);
      await queryClient.invalidateQueries({ queryKey: ['advisor-queue'] });
      await queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      toastSuccess('Job Card created successfully!');
      navigate(ROUTES.JOB_CARDS);
    } catch (err) {
      toastError(err?.message || 'Failed to create Job Card');
    } finally {
      setSubmitting(false);
    }
  };

  if (entryLoading && !entry) {
    return (
      <Box sx={{ p: 3 }}>
        <Loader text="Loading gate entry details..." />
      </Box>
    );
  }

  if (!entry) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Gate entry not found.</Alert>
        <Button sx={{ mt: 2 }} variant="secondary" onClick={() => navigate(ROUTES.CRM_DASHBOARD)}>
          Back to Advisor Dashboard
        </Button>
      </Box>
    );
  }

  const categoryCode = pricingPreview?.pricingMeta?.customerCategory || pricingMetaFromList?.customerCategory || entry.customer?.customerCategory;
  const categoryLabel = pricingPreview?.pricingMeta?.customerCategoryLabel || pricingMetaFromList?.customerCategoryLabel || entry.customer?.customerCategoryLabel;
  const configuredTaxRate = pricingPreview?.defaultTaxRate ?? pricingMetaFromList?.defaultTaxRate ?? entry.location?.taxRate ?? 0;
  const effectiveSubtotal = pricingPreview?.serviceSubtotal ?? selectedServices.reduce((sum, s) => sum + (Number(s.unitPrice) * Number(s.quantity || 1)), 0);
  const effectiveDiscount = pricingPreview?.discountAmount ?? 0;
  const effectiveDiscountReason = pricingPreview?.discountReason || pricingMetaFromList?.discountReason || '';
  const effectiveTaxRate = includeTax ? (pricingPreview?.taxRate ?? configuredTaxRate) : 0;
  const effectiveTaxAmount = includeTax
    ? (pricingPreview?.taxAmount ?? Number(((Math.max(0, effectiveSubtotal - effectiveDiscount) * effectiveTaxRate) / 100).toFixed(2)))
    : 0;
  const effectiveFinalAmount = pricingPreview?.finalAmount ?? Number((Math.max(0, effectiveSubtotal - effectiveDiscount) + effectiveTaxAmount).toFixed(2));

  return (
    <Box sx={{ p: { xs: 2, md: '19px' }, bgcolor: '#F0F4FF', minHeight: '100%' }}>
      <PageHeader
        title={`Create Job Card · ${entry.vehicle?.registrationNumber || ''}`}
        breadcrumbs={[
          { label: 'Advisor Dashboard', path: ROUTES.CRM_DASHBOARD },
          { label: 'Create Job Card' },
        ]}
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CustomerCategoryBadge category={categoryCode} label={categoryLabel} size="medium" />
            <Button variant="secondary" leftIcon={ArrowLeft} onClick={() => navigate(ROUTES.CRM_DASHBOARD)}>
              Back to Queue
            </Button>
          </Box>
        }
      />

      <Card sx={{ mb: 3, p: 2.5, borderRadius: 2 }}>
        <Stepper activeStep={activeStep} alternativeLabel>
          {STEPS.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
      </Card>

      <Card sx={{ borderRadius: 2, mb: 3 }}>
        <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
          {activeStep === 0 && (
            <Grid container spacing={2.5}>
              <Grid item xs={12} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6" fontWeight={700}>Vehicle & Customer Details</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CustomerCategoryBadge category={categoryCode} label={categoryLabel} size="medium" />
                  <Typography variant="caption" color="text.secondary">Managed by Admin</Typography>
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <TextField
                    label="Vehicle Number *"
                    size="small"
                    fullWidth
                    value={stepOne.vehicleNumber}
                    error={Boolean(errors.vehicleNumber)}
                    helperText={errors.vehicleNumber}
                    onChange={(e) => setStepOne((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
                  />
                  <Button variant="secondary" leftIcon={Search} isLoading={lookupLoading} onClick={handleLookupVehicle}>
                    Lookup
                  </Button>
                </Box>
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField
                  label="Vehicle Model *"
                  size="small"
                  fullWidth
                  value={stepOne.vehicleModel}
                  error={Boolean(errors.vehicleModel)}
                  helperText={errors.vehicleModel}
                  onChange={(e) => setStepOne((p) => ({ ...p, vehicleModel: e.target.value }))}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField
                  label="Kilometer"
                  size="small"
                  fullWidth
                  type="number"
                  inputProps={{ min: 0, step: 1 }}
                  value={stepOne.odometerKm}
                  error={Boolean(errors.odometerKm)}
                  helperText={errors.odometerKm}
                  onChange={(e) => setStepOne((p) => ({ ...p, odometerKm: e.target.value.replace(/[^0-9]/g, '') }))}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="Owner Name *"
                  size="small"
                  fullWidth
                  value={stepOne.ownerName}
                  error={Boolean(errors.ownerName)}
                  helperText={errors.ownerName}
                  onChange={(e) => setStepOne((p) => ({ ...p, ownerName: e.target.value }))}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="Mobile Number *"
                  size="small"
                  fullWidth
                  inputProps={{ maxLength: 10 }}
                  value={stepOne.mobileNo}
                  error={Boolean(errors.mobileNo)}
                  helperText={errors.mobileNo}
                  onChange={(e) => setStepOne((p) => ({ ...p, mobileNo: e.target.value.replace(/[^0-9]/g, '') }))}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="Alternate Number"
                  size="small"
                  fullWidth
                  inputProps={{ maxLength: 10 }}
                  value={stepOne.alternateMobileNo}
                  error={Boolean(errors.alternateMobileNo)}
                  helperText={errors.alternateMobileNo}
                  onChange={(e) => setStepOne((p) => ({ ...p, alternateMobileNo: e.target.value.replace(/[^0-9]/g, '') }))}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Comments"
                  size="small"
                  fullWidth
                  multiline
                  rows={3}
                  inputProps={{ maxLength: 500 }}
                  value={stepOne.comments}
                  onChange={(e) => setStepOne((p) => ({ ...p, comments: e.target.value }))}
                  helperText={`${stepOne.comments.length}/500`}
                />
              </Grid>
            </Grid>
          )}

          {activeStep === 1 && (
            <Grid container spacing={3}>
              <Grid item xs={12} md={7} sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="h6" fontWeight={700}>Line Items</Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    {!isAdmin && (
                      <Chip
                        icon={<Lock size={12} />}
                        label="Prices auto-applied by Admin policy"
                        size="small"
                        sx={{ bgcolor: '#EFF6FF', color: '#1D4ED8', fontWeight: 600 }}
                      />
                    )}
                    <Button variant="secondary" size="sm" onClick={handleToggleSelectAll}>
                      {selectedServices.length === serviceCatalog.length && serviceCatalog.length > 0 ? 'Clear All' : 'Select All'}
                    </Button>
                  </Box>
                </Box>

                {servicesLoading ? (
                  <Loader text="Loading customer-adjusted line item prices..." />
                ) : (
                  <ServiceItemAutocomplete
                    options={serviceCatalog}
                    selectedItems={selectedServices}
                    onSelect={handleAddService}
                  />
                )}

                {errors.services && <Alert severity="error">{errors.services}</Alert>}

                <Box sx={{ border: '1px solid #E2E8F0', borderRadius: 2, overflow: 'hidden' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700 }}>Line Item</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>Qty</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>Unit Price</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>Total</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedServices.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                            No line items added yet. Search above to add services.
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedServices.map((srv) => (
                          <TableRow key={srv.serviceItemId}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>{srv.name}</Typography>
                              <Typography variant="caption" color="text.secondary">{srv.category}</Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                <IconButton
                                  size="small"
                                  onClick={() => setSelectedServices((prev) => prev.map((item) => (
                                    item.serviceItemId === srv.serviceItemId && item.quantity > 1
                                      ? { ...item, quantity: item.quantity - 1 }
                                      : item
                                  )))}
                                >
                                  <Minus size={14} />
                                </IconButton>
                                <Typography variant="body2" fontWeight={700} sx={{ minWidth: 20, textAlign: 'center' }}>
                                  {srv.quantity}
                                </Typography>
                                <IconButton
                                  size="small"
                                  onClick={() => setSelectedServices((prev) => prev.map((item) => (
                                    item.serviceItemId === srv.serviceItemId
                                      ? { ...item, quantity: item.quantity + 1 }
                                      : item
                                  )))}
                                >
                                  <Plus size={14} />
                                </IconButton>
                              </Box>
                            </TableCell>
                            <TableCell align="right">
                              {isAdmin ? (
                                <TextField
                                  size="small"
                                  type="number"
                                  value={srv.customPrice ?? srv.unitPrice}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setSelectedServices((prev) => prev.map((item) => (
                                      item.serviceItemId === srv.serviceItemId
                                        ? { ...item, customPrice: Number.isFinite(val) && val >= 0 ? val : 0, unitPrice: Number.isFinite(val) && val >= 0 ? val : 0 }
                                        : item
                                    )));
                                  }}
                                  inputProps={{ min: 0, step: 0.01 }}
                                  sx={{ width: 100 }}
                                />
                              ) : (
                                <Typography variant="body2" fontWeight={700}>
                                  {formatCurrency(srv.unitPrice)}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>
                              {formatCurrency(Number(srv.unitPrice) * Number(srv.quantity || 1))}
                            </TableCell>
                            <TableCell align="center">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setSelectedServices((prev) => prev.filter((item) => item.serviceItemId !== srv.serviceItemId))}
                              >
                                <Trash2 size={15} />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Box>

                <TextField
                  label="Delivery Date *"
                  type="datetime-local"
                  size="small"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={expectedDeliveryAt}
                  error={Boolean(errors.expectedDeliveryAt)}
                  helperText={errors.expectedDeliveryAt}
                  onChange={(e) => setExpectedDeliveryAt(e.target.value)}
                />

                <SignatureCanvas onChange={setSignatureFile} />
              </Grid>

              <Grid item xs={12} md={5}>
                <Box sx={{ p: 2.5, bgcolor: '#F8FAFC', borderRadius: 2, border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle1" fontWeight={800}>Bill Summary</Typography>
                    <CustomerCategoryBadge category={categoryCode} label={categoryLabel} />
                  </Box>

                  {!isAdmin && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.75, bgcolor: '#EFF6FF', borderRadius: 1, border: '1px solid #BFDBFE' }}>
                      <Lock size={13} color="#1D4ED8" />
                      <Typography variant="caption" sx={{ color: '#1E40AF', fontWeight: 600 }}>
                        Auto-calculated & locked by Admin pricing policy
                      </Typography>
                    </Box>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, px: 1.25, bgcolor: '#FFFFFF', borderRadius: 1.5, border: '1px solid #E2E8F0' }}>
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={includeTax}
                          onChange={(e) => setIncludeTax(e.target.checked)}
                        />
                      }
                      label={
                        <Typography variant="body2" fontWeight={700}>
                          Tax (Optional) · {configuredTaxRate}%
                        </Typography>
                      }
                      sx={{ m: 0 }}
                    />
                    <Typography variant="caption" fontWeight={700} color={includeTax ? 'primary.main' : 'text.secondary'}>
                      {includeTax ? 'Included' : 'Excluded'}
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Subtotal</Typography>
                    <Typography variant="body2" fontWeight={700}>{formatCurrency(effectiveSubtotal)}</Typography>
                  </Box>

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      Discount {effectiveDiscountReason ? `(${effectiveDiscountReason})` : ''}
                    </Typography>
                    {isAdmin ? (
                      <TextField
                        type="number"
                        size="small"
                        value={adminDiscount}
                        placeholder={String(effectiveDiscount)}
                        onChange={(e) => setAdminDiscount(e.target.value)}
                        inputProps={{ min: 0, step: 0.01 }}
                        sx={{ width: 110, bgcolor: '#FFFFFF' }}
                      />
                    ) : (
                      <Typography variant="body2" fontWeight={700} color="success.main">
                        -{formatCurrency(effectiveDiscount)}
                      </Typography>
                    )}
                  </Box>

                  {includeTax && (
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        Tax ({effectiveTaxRate}%)
                      </Typography>
                      {isAdmin ? (
                        <TextField
                          type="number"
                          size="small"
                          value={adminTaxRate}
                          placeholder={String(configuredTaxRate)}
                          onChange={(e) => setAdminTaxRate(e.target.value)}
                          inputProps={{ min: 0, max: 100, step: 0.01 }}
                          sx={{ width: 110, bgcolor: '#FFFFFF' }}
                        />
                      ) : (
                        <Typography variant="body2" fontWeight={700}>{formatCurrency(effectiveTaxAmount)}</Typography>
                      )}
                    </Box>
                  )}

                  <Divider sx={{ my: 0.5, borderStyle: 'dashed' }} />

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle1" fontWeight={800} color="primary.main">Grand Total</Typography>
                    <Typography variant="h6" fontWeight={900} color="primary.main">
                      {formatCurrency(effectiveFinalAmount)}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            </Grid>
          )}

          {activeStep === 2 && (
            <Box>
              <Typography variant="h6" fontWeight={700} sx={{ mb: 0.5 }}>
                Photos (Optional)
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Upload vehicle inspection photos if available, or click Create Job Card to finish.
              </Typography>
              <Grid container spacing={2.5}>
                {PHOTO_CATEGORIES.map((cat) => (
                  <Grid item xs={12} sm={6} md={4} key={cat.key}>
                    <Box sx={{ p: 2, border: '1px solid #E2E8F0', borderRadius: 2, bgcolor: '#F8FAFC' }}>
                      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>{cat.label}</Typography>
                      <Box component="label" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, cursor: 'pointer', color: '#2563EB', fontSize: '0.8rem', fontWeight: 700, mb: 1.5 }}>
                        <Upload size={14} /> Upload Photos
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          hidden
                          onChange={(e) => handlePhotoUpload(cat.key, e.target.files)}
                        />
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {photos[cat.key].map((p) => (
                          <Box key={p.id} sx={{ position: 'relative', width: 72, height: 72, borderRadius: 1.5, overflow: 'hidden', border: '1px solid #CBD5E1' }}>
                            <img src={p.previewUrl} alt={cat.label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <IconButton
                              size="small"
                              onClick={() => handleRemovePhoto(cat.key, p.id)}
                              sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(15,23,42,0.75)', color: '#fff', p: 0.25 }}
                            >
                              <X size={12} />
                            </IconButton>
                          </Box>
                        ))}
                      </Box>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </Box>
          )}
        </CardContent>
      </Card>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button
          variant="secondary"
          leftIcon={ArrowLeft}
          disabled={activeStep === 0 || submitting}
          onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
        >
          Previous
        </Button>

        {activeStep < STEPS.length - 1 ? (
          <Button variant="primary" rightIcon={ArrowRight} onClick={handleNext}>
            Next
          </Button>
        ) : (
          <Button variant="primary" leftIcon={Check} isLoading={submitting} onClick={handleSubmit}>
            Create Job Card
          </Button>
        )}
      </Box>
    </Box>
  );
}
