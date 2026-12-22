import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Card, Chip, Divider, Grid, IconButton, TextField, Typography, } from '@mui/material';
import { ArrowLeft, Car, ClipboardList, MessageCircle, MessageSquare, Mic, Send, Wrench, X, } from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import PageHeader from '../../components/shared/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import VehicleNumberPlate from '../../components/common/VehicleNumberPlate';
import ServiceItemAutocomplete from '../../components/common/ServiceItemAutocomplete';
import EditableBillingFields from '../../components/common/EditableBillingFields';
import { createAdditionalWorkRequestApi, getAdditionalWorkContextApi } from '../../api/jobCardApi';
import { toastError, toastSuccess } from '../../notifications/toast';
import { ROUTES } from '../../config/routes';
import { formatCurrency, formatDate, formatPhone, snakeToLabel } from '../../utils/formatters';
import { computeBillingTotals, isAdminRole } from '../../utils/billingCalculations';
import useAuthStore from '../../store/useAuthStore';
import CustomerCategoryBadge from '../../components/common/CustomerCategoryBadge';

const TAX_RATE = 0;

function normalizePayload(payload) {
  return payload?.data?.data || payload?.data || payload || null;
}

function resolveCategoryName(service, jobCard) {
  const rawCat = service?.categoryName || service?.category || service?.serviceItem?.category?.name || service?.serviceItem?.category?.slug;
  if (rawCat && typeof rawCat === 'string' && rawCat.trim()) {
    const lower = rawCat.toLowerCase().trim();
    if (lower.includes('water') || lower.includes('wash')) return 'Water Wash';
    if (lower.includes('body') || lower.includes('paint') || lower.includes('dent')) return 'Body Shop';
    return rawCat;
  }
  const name = String(service?.serviceName || service?.name || service?.description || '').toLowerCase();
  if (name.includes('water') || name.includes('wash')) return 'Water Wash';
  if (name.includes('body') || name.includes('paint') || name.includes('dent')) return 'Body Shop';
  return jobCard?.serviceType ? snakeToLabel(jobCard.serviceType) : 'Mechanical';
}

function serviceRows(jobCard) {
  const services = jobCard?.jobCardServices || jobCard?.services || [];

  if (!Array.isArray(services)) return [];

  return services.map((service, index) => {
    if (typeof service === 'string') {
      const subtotal = Number(jobCard?.estimatedCost || 0) / (1 + TAX_RATE / 100) / Math.max(services.length, 1);
      return {
        id: `${service}-${index}`,
        name: service,
        category: resolveCategoryName({ name: service }, jobCard),
        qty: 1,
        price: Math.round(subtotal),
        status: index === 0 ? 'In Progress' : 'Approved',
      };
    }

    return {
      id: service.id || index,
      name: service.serviceName || service.name || service.description || 'Service item',
      category: resolveCategoryName(service, jobCard),
      qty: service.quantity || 1,
      price: Number(service.priceSnapshot || service.price || service.amount || 0),
      status: service.approvalStatus?.name || service.approvalStatus?.code || service.serviceStatus?.name || service.serviceStatus?.code || service.status || 'Approved',
    };
  });
}

function InfoItem({ label, value }) {
  return (
    <Box>
      <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ color: '#0F172A', fontWeight: 700, mt: 0.5 }}>
        {value || '-'}
      </Typography>
    </Box>
  );
}

function SectionCard({ icon: Icon, title, children, action }) {
  return (
    <Card sx={{ borderRadius: 3, border: '1px solid #E2E8F0', boxShadow: 'none' }}>
      <Box sx={{ p: 2.25, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #E2E8F0' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Icon size={18} color="#0F766E" />
          <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0F172A' }}>
            {title}
          </Typography>
        </Box>
        {action}
      </Box>
      <Box sx={{ p: 3 }}>{children}</Box>
    </Card>
  );
}

function FieldLabel({ children, required = false }) {
  return (
    <Typography variant="body2" sx={{ mb: 1, color: '#1E293B', fontWeight: 800 }}>
      {children} {required && <Typography component="span" sx={{ color: '#E11D48', fontWeight: 900 }}>*</Typography>}
    </Typography>
  );
}

function LiveVoiceRecorder({ onRecorded, onClear, recorderRef }) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);

  const stopRecordingInternal = () => {
    return new Promise((resolve) => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);
        resolve(null);
        return;
      }

      mediaRecorderRef.current.onstop = () => {
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);

        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const previewUrl = URL.createObjectURL(audioBlob);
        setAudioPreviewUrl(previewUrl);

        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          onRecorded(reader.result, previewUrl);
          resolve(reader.result);
        };

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
        }
      };

      mediaRecorderRef.current.stop();
    });
  };

  useEffect(() => {
    if (recorderRef) {
      recorderRef.current = {
        isRecording: () => isRecording,
        stopAndGetAudio: stopRecordingInternal,
      };
    }
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toastError('Live microphone recording is not supported in this browser environment.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);

        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const previewUrl = URL.createObjectURL(audioBlob);
        setAudioPreviewUrl(previewUrl);

        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          onRecorded(reader.result, previewUrl);
        };

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
        }
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      toastError('Microphone permission is required to record voice notes.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      stopRecordingInternal();
    }
  };

  const resetRecording = () => {
    setAudioPreviewUrl(null);
    setRecordingSeconds(0);
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    onClear();
  };

  const formatTimer = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <Box sx={{ p: 2, bgcolor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 1 }}>
        <Mic size={18} color="#059669" /> Live Voice Note Recorder
      </Typography>

      {!isRecording && !audioPreviewUrl && (
        <Button
          type="button"
          onClick={startRecording}
          sx={{
            height: 44,
            bgcolor: '#DC2626',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.85rem',
            borderRadius: '6px',
            textTransform: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
            boxShadow: '0 2px 4px rgba(220,38,38,0.25)',
            '&:hover': { bgcolor: '#B91C1C' }
          }}
        >
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#FFFFFF' }} />
          Click to Record
        </Button>
      )}

      {isRecording && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: '#FEF2F2', border: '1px solid #FCA5A5', p: 1.5, borderRadius: '6px' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#DC2626' }} />
            <Typography variant="body2" sx={{ fontWeight: 800, color: '#991B1B' }}>
              Recording live... {formatTimer(recordingSeconds)}
            </Typography>
          </Box>
          <Button
            type="button"
            onClick={stopRecording}
            sx={{
              bgcolor: '#0F172A',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.8rem',
              px: 2,
              py: 0.75,
              borderRadius: '4px',
              textTransform: 'none',
              '&:hover': { bgcolor: '#334155' }
            }}
          >
            Stop Recording
          </Button>
        </Box>
      )}

      {audioPreviewUrl && !isRecording && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="caption" sx={{ fontWeight: 800, color: '#059669' }}>
            Recorded Audio Preview:
          </Typography>
          <audio controls src={audioPreviewUrl} style={{ width: '100%', height: 38 }} />
          <Button
            type="button"
            onClick={resetRecording}
            sx={{
              color: '#DC2626',
              fontWeight: 700,
              fontSize: '0.75rem',
              alignSelf: 'flex-start',
              p: 0,
              textTransform: 'none',
              '&:hover': { textDecoration: 'underline', bgcolor: 'transparent' }
            }}
          >
            Re-record Voice Note
          </Button>
        </Box>
      )}
    </Box>
  );
}

export function AdditionalWorkRequestScreen({
  domainLabel,
  defaultCategory = 'mechanical',
  listRoute = ROUTES.FLOOR_ADDITIONAL_WORK,
  backRoute = ROUTES.JOB_CARDS,
  emptyMessage,
  subtitle,
  successMessage,
  sendButtonLabel,
  vehicleSectionTitle,
  currentItemsTitle,
  assigneeLabel,
  additionalBillLabel,
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const jobCardId = searchParams.get('jobCardId');
  const fromParam = searchParams.get('from');
  const categoryParam = searchParams.get('category') || searchParams.get('department') || defaultCategory;

  const { data: contextPayload, isLoading } = useQuery({
    queryKey: ['additional-work-context', jobCardId, categoryParam],
    queryFn: () => getAdditionalWorkContextApi(jobCardId, { category: categoryParam }),
    enabled: Boolean(jobCardId),
  });
  const context = normalizePayload(contextPayload);
  const activeDepartment = String(context?.department || categoryParam || 'mechanical').toLowerCase();
  const isWaterWashDept =
    activeDepartment === 'water-wash' ||
    activeDepartment === 'waterwash' ||
    activeDepartment === 'water wash' ||
    activeDepartment === 'washing' ||
    activeDepartment === 'wash' ||
    String(categoryParam).toLowerCase().includes('water') ||
    String(context?.department).toLowerCase().includes('water') ||
    (Array.isArray(context?.currentServices) && context.currentServices.length > 0 && context.currentServices.every(s => {
      const cat = String(s?.category || s?.categorySlug || s?.categoryName || '').toLowerCase();
      const name = String(s?.name || s?.serviceName || '').toLowerCase();
      return cat.includes('water') || cat.includes('wash') || name.includes('wash');
    }));
  const isBodyShopDept = !isWaterWashDept && (activeDepartment === 'body-shop' || activeDepartment === 'bodyshop');

  const resolvedDomainLabel = domainLabel || (
    isWaterWashDept ? 'Water Wash Additional Work' :
      isBodyShopDept ? 'Body Shop Additional Work' :
        'Additional Work'
  );
  const resolvedSendButtonLabel = sendButtonLabel || (
    isWaterWashDept ? 'Approve Water Wash Work' :
      isBodyShopDept ? 'Approve Body Shop Work' :
        'Approve Additional Work'
  );
  const resolvedBillLabel = additionalBillLabel || (
    isWaterWashDept ? 'Water Wash Additional Work' :
      isBodyShopDept ? 'Body Shop Additional Work' :
        'Additional Work'
  );
  const resolvedSubtitle = subtitle || (
    isWaterWashDept ? 'Review vehicle details, current job card work, then approve one batch for water wash additional work.' :
      isBodyShopDept ? 'Review vehicle details, current job card work, then approve one batch for body shop additional work.' :
        'Review the vehicle, current job card, then send one approval batch for the extra work.'
  );
  const resolvedSuccessMessage = successMessage || (
    isWaterWashDept ? 'Water wash additional work approved successfully.' :
      isBodyShopDept ? 'Body shop additional work approved successfully.' :
        'Additional work approved successfully.'
  );
  const resolvedVehicleTitle = vehicleSectionTitle || (
    isWaterWashDept ? 'Water Wash Vehicle and Customer Details' :
      isBodyShopDept ? 'Body Shop Vehicle and Customer Details' :
        'Vehicle and Customer Details'
  );
  const resolvedCurrentTitle = currentItemsTitle || (
    isWaterWashDept ? 'Current Water Wash Job Items' :
      isBodyShopDept ? 'Current Body Shop Job Items' :
        'Current Job Card Items'
  );
  const resolvedEmptyMessage = emptyMessage || (
    isWaterWashDept ? 'Open a water wash job card to create additional water wash work against that vehicle.' :
      isBodyShopDept ? 'Open a body shop job card to create additional body work against that vehicle.' :
        'Open a job card from the Job Cards action menu to create additional work against that vehicle.'
  );

  const jobCardRaw = context?.jobCard || null;
  const jobCard = jobCardRaw || {
    id: jobCardId || 'Unknown',
    ownerName: 'Unknown Customer',
    ownerMobile: '',
    vehicleNumber: 'Not captured',
    status: 'PENDING',
    services: []
  };

  const [parentJobCardServiceId, setParentJobCardServiceId] = useState('');
  const [expectedDelivery, setExpectedDelivery] = useState('');
  const [mechanicExplanation, setMechanicExplanation] = useState('');
  const [selectedAdditionalServices, setSelectedAdditionalServices] = useState([]);
  const [voiceNoteUrl, setVoiceNoteUrl] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [billingState, setBillingState] = useState({
    manualSubtotal: '',
    discountAmount: '',
    taxRate: String(TAX_RATE),
    manualTaxAmount: '',
    manualFinalAmount: '',
  });
  const recorderRef = useRef(null);

  const currentServices = useMemo(() => serviceRows({ services: context?.currentServices || jobCard.services || [] }), [context?.currentServices, jobCard.services]);
  const eligibleParentServices = useMemo(() => {
    const rows = serviceRows({ services: context?.eligibleParentServices || [] });
    if (isWaterWashDept) {
      const filtered = rows.filter((service) => {
        const cat = String(service.category || '').toLowerCase();
        const name = String(service.name || '').toLowerCase();
        return cat.includes('water') || cat.includes('wash') || name.includes('wash');
      });
      return filtered.length > 0 ? filtered : rows;
    }
    return rows;
  }, [context?.eligibleParentServices, isWaterWashDept]);

  const availableServices = useMemo(() => {
    const services = Array.isArray(context?.availableServices) ? context.availableServices : [];
    const currentServiceNames = new Set(currentServices.map((s) => s.name?.toLowerCase().trim()));
    let filtered = services.filter((service) => !currentServiceNames.has(service.name?.toLowerCase().trim()));

    if (isWaterWashDept) {
      filtered = filtered.filter((service) => {
        const cat = String(service.category || service.categorySlug || service.categoryName || '').toLowerCase().trim();
        const name = String(service.name || service.serviceName || '').toLowerCase().trim();
        return cat.includes('water') || cat.includes('wash') || name.includes('wash');
      });
    }

    return filtered;
  }, [context?.availableServices, currentServices, isWaterWashDept]);
  const pendingApproval = context?.pendingApproval || null;
  const jobCardTaxRate = Number(jobCard.taxRate ?? jobCard.billing?.taxRate ?? TAX_RATE);
  const jobCardDiscountAmount = Number(jobCard.discountAmount ?? jobCard.billing?.discountAmount ?? 0);

  useEffect(() => {
    if (!jobCardRaw) return;
    setBillingState({
      manualSubtotal: '',
      discountAmount: String(Number(jobCardRaw.discountAmount ?? jobCardRaw.billing?.discountAmount ?? 0)),
      taxRate: String(Number(jobCardRaw.taxRate ?? jobCardRaw.billing?.taxRate ?? TAX_RATE)),
      manualTaxAmount: '',
      manualFinalAmount: '',
    });
  }, [jobCardRaw]);

  const baseSubtotal = currentServices.reduce((sum, service) => {
    const isRejected = service.status === 'REJECTED' || String(service.status || '').toUpperCase().includes('REJECT');
    return isRejected ? sum : sum + Number(service.price || 0) * Number(service.qty || 1);
  }, 0);
  const additionalSubtotal = selectedAdditionalServices.reduce(
    (sum, service) => sum + Number(service.price || 0) * Math.max(1, Number(service.quantity || 1)),
    0
  );
  const subtotal = baseSubtotal + additionalSubtotal;
  const billingTotals = useMemo(
    () => computeBillingTotals({
      itemsSubtotal: subtotal,
      discountAmount: billingState.discountAmount === '' ? jobCardDiscountAmount : billingState.discountAmount,
      taxRate: billingState.taxRate === '' ? jobCardTaxRate : billingState.taxRate,
      manualSubtotal: billingState.manualSubtotal,
      manualTaxAmount: billingState.manualTaxAmount,
      manualFinalAmount: billingState.manualFinalAmount,
    }),
    [subtotal, billingState, jobCardDiscountAmount, jobCardTaxRate]
  );

  useEffect(() => {
    if (!parentJobCardServiceId && eligibleParentServices.length) {
      setParentJobCardServiceId(String(eligibleParentServices[0].id));
    }
  }, [eligibleParentServices, parentJobCardServiceId]);

  const handleAddAdditionalService = (service) => {
    if (!service) return;
    setSelectedAdditionalServices((current) => {
      const exists = current.some((item) => item.id === service.id);
      if (exists) return current;
      return [
        ...current,
        {
          ...service,
          price: Number(service.price ?? service.defaultPrice ?? 0),
          quantity: 1,
        },
      ];
    });
  };

  const handleRemoveAdditionalService = (serviceId) => {
    setSelectedAdditionalServices((current) => current.filter((item) => item.id !== serviceId));
  };

  const handleUpdateAdditionalServiceField = (serviceId, field, rawValue) => {
    if (rawValue !== '' && Number(rawValue) < 0) return;
    setSelectedAdditionalServices((current) =>
      current.map((item) => {
        if (item.id !== serviceId) return item;
        if (field === 'quantity') {
          const parsedQty = rawValue === '' ? 1 : Math.max(1, parseInt(rawValue, 10) || 1);
          return { ...item, quantity: parsedQty };
        }
        return { ...item, price: rawValue === '' ? '' : Number(rawValue) };
      })
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!jobCardRaw && !jobCardId) {
      toastError('Select a job card before creating additional work.');
      return;
    }

    if (!selectedAdditionalServices.length) {
      toastError('Select at least one additional work service.');
      return;
    }

    if (!parentJobCardServiceId) {
      toastError('Select the current service that needs additional work.');
      return;
    }

    if (mechanicExplanation.trim().length < 5) {
      toastError('Enter the mechanic explanation for the customer approval message.');
      return;
    }

    try {
      setIsSending(true);

      let finalVoiceNoteUrl = voiceNoteUrl;
      if (recorderRef.current && recorderRef.current.isRecording()) {
        const recordedAudio = await recorderRef.current.stopAndGetAudio();
        if (recordedAudio) {
          finalVoiceNoteUrl = recordedAudio;
        }
      }

      if (billingTotals.discountAmount > billingTotals.serviceSubtotal) {
        toastError('Discount amount cannot exceed the service subtotal.');
        setIsSending(false);
        return;
      }

      const billingPayload = {
        discountAmount: billingTotals.discountAmount,
        taxRate: billingTotals.taxRate,
        ...(billingTotals.hasSubtotalOverride ? { serviceSubtotal: billingTotals.serviceSubtotal } : {}),
        ...(billingTotals.hasTaxOverride ? { taxAmount: billingTotals.taxAmount } : {}),
        ...(billingTotals.hasFinalOverride ? { finalAmount: billingTotals.finalAmount } : {}),
      };

      const response = await createAdditionalWorkRequestApi(jobCardId, {
        category: isWaterWashDept ? 'water-wash' : defaultCategory,
        parentJobCardServiceId: Number(parentJobCardServiceId),
        expectedDeliveryAt: expectedDelivery || undefined,
        mechanicExplanation: mechanicExplanation.trim(),
        voiceNoteUrl: finalVoiceNoteUrl && finalVoiceNoteUrl.trim() ? finalVoiceNoteUrl.trim() : undefined,
        serviceItems: selectedAdditionalServices.map((service) => ({
          serviceItemId: service.serviceItemId || service.id,
          quantity: Math.max(1, Number(service.quantity) || 1),
          price: Math.max(0, Number(service.price) || 0),
        })),
        billing: billingPayload,
      });
      await queryClient.invalidateQueries({ queryKey: ['additional-work-requests'] });
      await queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      toastSuccess(response?.message || resolvedSuccessMessage || 'Additional work approved successfully.');
      navigate(fromParam || listRoute, { state: location.state });
    } catch (error) {
      toastError(error?.message || 'Unable to send additional work approval.');
    } finally {
      setIsSending(false);
    }
  };

  if (!jobCardId) {
    return (
      <Box sx={{ p: { xs: 2, md: '19px' } }}>
        <PageHeader
          title={`Request ${resolvedDomainLabel}`}
          breadcrumbs={[{ label: resolvedDomainLabel, path: listRoute }, { label: 'New Request' }]}
        />
        <Alert severity="info" sx={{ mt: 2, borderRadius: 0 }}>
          {resolvedEmptyMessage}
        </Alert>
      </Box>
    );
  }

  if (isLoading) {
    return <Loader fullPage text="Loading job card details..." />;
  }

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ p: { xs: 2, md: '19px' }, bgcolor: '#F4F6F9', minHeight: '100%' }}>
      <PageHeader
        title={`${resolvedDomainLabel} / ${jobCard.jobCardNo || jobCard.slug || jobCard.id}`}
        subtitle={resolvedSubtitle}
        breadcrumbs={[{ label: resolvedDomainLabel, path: listRoute }, { label: jobCard.jobCardNo || jobCard.slug || jobCard.id }]}
        actions={
          <Button variant="back" leftIcon={ArrowLeft} onClick={() => navigate(fromParam || backRoute, { state: location.state })}>
            {fromParam ? 'Back to Edit Job Card' : 'Back to Job Cards'}
          </Button>
        }
      />

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Card sx={{ borderRadius: 3, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0', p: 3 }}>
              <Box sx={{ pb: 1.5, mb: 3, borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: 1 }}>
                <Car size={18} color="#dc2626" />
                <Typography variant="caption" fontWeight={800} sx={{ color: '#64748b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  VEHICLE & CUSTOMER DETAILS
                </Typography>
              </Box>

              <Grid container spacing={3}>
                {/* CUSTOMER COLUMN */}
                <Grid item xs={12} md={6}>
                  <Box sx={{ pr: { md: 2 } }}>
                    <Typography variant="caption" fontWeight={800} sx={{ color: '#94a3b8', letterSpacing: '0.08em', display: 'block', mb: 2, textTransform: 'uppercase' }}>
                      CUSTOMER
                    </Typography>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2.5 }}>
                      <Box sx={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        bgcolor: '#2563eb',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '1rem',
                        flexShrink: 0
                      }}>
                        {(jobCard.ownerName || 'C').split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
                      </Box>
                      <Box>
                        <Typography variant="subtitle1" fontWeight={700} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                          {jobCard.ownerName || '—'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, mt: 0.25 }}>
                          {formatPhone(jobCard.ownerMobile || jobCard.mobile) || '—'}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Job Card No.:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#334155' }}>
                            {jobCard.jobCardNo || jobCardId || '—'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Entry Time:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.createdAt ? formatDate(jobCard.createdAt) : '—'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Est. Delivery:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#0d9488' }}>
                            {jobCard.expectedDeliveryAt ? formatDate(jobCard.expectedDeliveryAt) : '—'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Service Type:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {isWaterWashDept ? 'Water Wash' : (activeDepartment === 'body-shop' ? 'Body Shop' : 'Mechanical')}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Box>
                  </Box>
                </Grid>

                {/* VEHICLE COLUMN */}
                <Grid item xs={12} md={6} sx={{ borderLeft: { md: '1px solid #f1f5f9' }, pl: { md: 3 } }}>
                  <Box>
                    <Typography variant="caption" fontWeight={800} sx={{ color: '#94a3b8', letterSpacing: '0.08em', display: 'block', mb: 2, textTransform: 'uppercase' }}>
                      VEHICLE
                    </Typography>

                    <Typography variant="h4" fontWeight={800} sx={{ color: '#1e40af', letterSpacing: '0.05em', mb: 2, fontFamily: 'monospace, sans-serif' }}>
                      {jobCard.vehicleNumber || '—'}
                    </Typography>

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Make/Model:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a' }}>
                            {jobCard.makeModel || '—'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Colour:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.vehicleColor || jobCard.color || 'White'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Fuel:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.fuelType || 'Petrol'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Mechanic:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.technician
                              ? Array.from(new Set(String(jobCard.technician).split(',').map((s) => s.trim()))).filter(Boolean).join(', ')
                              : 'Unassigned'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Bay:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.bayName || '—'}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Box>
                  </Box>
                </Grid>
              </Grid>
            </Card>

            <SectionCard icon={ClipboardList} title={resolvedCurrentTitle}>
              <Box sx={{ overflowX: 'auto' }}>
                <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse' }}>
                  <Box component="thead">
                    <Box component="tr" sx={{ bgcolor: '#F8FAFC' }}>
                      {['#', 'Service Item', 'Category', 'Price', 'Qty', 'Status'].map((heading) => (
                        <Box component="th" key={heading} sx={{ p: 1.5, color: '#64748B', fontSize: '0.75rem', textAlign: heading === 'Price' ? 'right' : 'left' }}>
                          {heading}
                        </Box>
                      ))}
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {currentServices.map((service, index) => (
                      <Box component="tr" key={service.id} sx={{ borderBottom: '1px solid #E2E8F0' }}>
                        <Box component="td" sx={{ p: 1.5 }}>{String(index + 1).padStart(2, '0')}</Box>
                        <Box component="td" sx={{ p: 1.5, fontWeight: 700 }}>{service.name}</Box>
                        <Box component="td" sx={{ p: 1.5 }}>
                          <Chip label={service.category} size="small" sx={{ bgcolor: '#EFF6FF', color: '#2563EB', fontWeight: 700 }} />
                        </Box>
                        {(() => {
                          const isRejected = service.status === 'REJECTED' || String(service.status || '').toUpperCase().includes('REJECT');
                          return (
                            <Box
                              component="td"
                              title={isRejected ? 'Deducted from bill because service was rejected' : undefined}
                              sx={{ p: 1.5, textAlign: 'right', fontWeight: 700, color: isRejected ? '#DC2626' : 'inherit' }}
                            >
                              {isRejected ? `(- ${formatCurrency(service.price)})` : formatCurrency(service.price)}
                            </Box>
                          );
                        })()}
                        <Box component="td" sx={{ p: 1.5 }}>x{service.qty}</Box>
                        <Box component="td" sx={{ p: 1.5 }}><StatusBadge status={service.status} /></Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            </SectionCard>

            <SectionCard icon={Wrench} title="Additional Work">
              <Grid container spacing={2.5} sx={{ mb: 4 }}>
                <Grid item xs={12} md={6}>
                  <FieldLabel required>Expected Delivery</FieldLabel>
                  <TextField fullWidth type="datetime-local" value={expectedDelivery} onChange={(event) => setExpectedDelivery(event.target.value)} required sx={{ '& .MuiInputBase-root': { height: 56, bgcolor: '#FFFFFF' } }} />
                  <Box sx={{ mt: 1.5 }}>
                    <LiveVoiceRecorder
                      recorderRef={recorderRef}
                      onRecorded={(recordedDataUrl) => setVoiceNoteUrl(recordedDataUrl)}
                      onClear={() => setVoiceNoteUrl('')}
                    />
                  </Box>
                </Grid>
                <Grid item xs={12} md={6}>
                  <FieldLabel required>Mechanic Explanation</FieldLabel>
                  <TextField
                    fullWidth
                    required
                    multiline
                    rows={3}
                    placeholder="Explain why this extra work is needed"
                    value={mechanicExplanation}
                    onChange={(event) => setMechanicExplanation(event.target.value)}
                    sx={{ '& .MuiInputBase-root': { bgcolor: '#FFFFFF' } }}
                  />
                </Grid>
              </Grid>

              {!eligibleParentServices.length && (
                <Alert severity="warning" sx={{ mb: 3, borderRadius: 0 }}>
                  No active service is available in this department for additional work.
                </Alert>
              )}

              <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5, color: '#334155', textTransform: 'uppercase' }}>
                Add Service Items
              </Typography>

              <Box sx={{ mb: 2.5 }}>
                <ServiceItemAutocomplete
                  options={availableServices}
                  selectedItems={selectedAdditionalServices}
                  onSelect={handleAddAdditionalService}
                  label="Search & Select Service Item"
                  placeholder="Type service name to search..."
                />
              </Box>

              {selectedAdditionalServices.length > 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  {selectedAdditionalServices.map((service) => (
                    <Box
                      key={service.id}
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        border: '1px solid #0F766E',
                        bgcolor: '#ECFDF5',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 2,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: '1 1 220px', minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={800} sx={{ color: '#0F172A' }}>
                          {service.name}
                        </Typography>
                        <Chip
                          label={isWaterWashDept ? 'Water Wash' : (service.category || 'Mechanical')}
                          size="small"
                          sx={{
                            height: 22,
                            fontSize: '0.68rem',
                            bgcolor: isWaterWashDept ? '#ECFEFF' : '#F1F5F9',
                            color: isWaterWashDept ? '#0891B2' : '#0F172A',
                            fontWeight: 700,
                          }}
                        />
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <TextField
                          type="number"
                          size="small"
                          label="Qty"
                          value={service.quantity}
                          onChange={(e) => handleUpdateAdditionalServiceField(service.id, 'quantity', e.target.value)}
                          inputProps={{ min: 1, step: 1 }}
                          sx={{ width: 76, '& .MuiInputBase-root': { bgcolor: '#FFFFFF' } }}
                        />
                        <TextField
                          type="number"
                          size="small"
                          label="Amount (₹)"
                          value={service.price}
                          onChange={(e) => handleUpdateAdditionalServiceField(service.id, 'price', e.target.value)}
                          inputProps={{ min: 0, step: '0.01' }}
                          sx={{ width: 130, '& .MuiInputBase-root': { bgcolor: '#FFFFFF' } }}
                        />
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleRemoveAdditionalService(service.id)}
                          aria-label={`Remove ${service.name}`}
                        >
                          <X size={18} />
                        </IconButton>
                      </Box>
                    </Box>
                  ))}
                </Box>
              ) : (
                <Alert severity="info" sx={{ borderRadius: 1.5 }}>
                  {availableServices.length
                    ? 'Use the search dropdown above to add additional work services.'
                    : 'No active service items found for this department.'}
                </Alert>
              )}
            </SectionCard>
          </Box>
        </Grid>

        <Grid item xs={12} lg={4}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, position: { lg: 'sticky' }, top: 88 }}>
            <SectionCard icon={MessageCircle} title="Approval Preview">
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography sx={{ fontWeight: 800 }}>Bill Preview</Typography>
              </Box>

              <Box
                sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, maxHeight: { xs: 420, lg: 'calc(100vh - 300px)' }, minHeight: 180, overflowY: 'auto', pr: 1, mr: -1, scrollbarWidth: 'thin', scrollbarColor: '#CBD5E1 transparent', '&::-webkit-scrollbar': { width: 6 }, '&::-webkit-scrollbar-thumb': { bgcolor: '#CBD5E1', borderRadius: 8 }, '&::-webkit-scrollbar-track': { bgcolor: 'transparent' }, }}
              >
                <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 900, textTransform: 'uppercase' }}>
                  Previous Job Card Bill
                </Typography>
                {currentServices.length ? (
                  currentServices.map((service) => {
                    const isRejected = service.status === 'REJECTED' || String(service.status || '').toUpperCase().includes('REJECT');
                    const amt = Number(service.price || 0) * Number(service.qty || 1);
                    return (
                      <Box key={service.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                        <Typography variant="body2" sx={{ color: '#334155' }}>
                          {service.name} <Typography component="span" variant="caption" color="text.secondary">x{service.qty}</Typography>
                        </Typography>
                        <Typography
                          variant="body2"
                          title={isRejected ? 'Deducted from bill because service was rejected' : undefined}
                          sx={{ fontWeight: 800, color: isRejected ? '#DC2626' : 'inherit' }}
                        >
                          {isRejected ? `(- ${formatCurrency(amt)})` : formatCurrency(amt)}
                        </Typography>
                      </Box>
                    );
                  })
                ) : (
                  <Typography variant="body2" sx={{ color: '#64748B', fontStyle: 'italic' }}>
                    No previous services found for this job card.
                  </Typography>
                )}

                <Divider sx={{ borderStyle: 'dashed', my: 1 }} />

                <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 900, textTransform: 'uppercase' }}>
                  {resolvedBillLabel}
                </Typography>
                {selectedAdditionalServices.length ? (
                  selectedAdditionalServices.map((service) => {
                    const qty = Math.max(1, Number(service.quantity) || 1);
                    const lineTotal = Number(service.price || 0) * qty;
                    return (
                      <Box key={service.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                        <Typography variant="body2" sx={{ color: '#334155' }}>
                          {service.name} <Typography component="span" variant="caption" color="text.secondary">x{qty}</Typography>
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>{formatCurrency(lineTotal)}</Typography>
                      </Box>
                    );
                  })
                ) : (
                  <Typography variant="body2" sx={{ color: '#64748B', fontStyle: 'italic' }}>
                    Select additional services to add them here.
                  </Typography>
                )}

                <Divider sx={{ borderStyle: 'dashed', my: 1 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Previous Subtotal</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatCurrency(baseSubtotal)}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">{resolvedBillLabel}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatCurrency(additionalSubtotal)}</Typography>
                </Box>
                <Divider sx={{ borderStyle: 'dashed', my: 0.5 }} />
                <EditableBillingFields
                  billingState={billingState}
                  totals={billingTotals}
                  onChange={setBillingState}
                  disabled={!isAdminRole(useAuthStore.getState().role, useAuthStore.getState().user)}
                  subtotalLabel="Service Charges"
                  finalLabel="Approval Total"
                  lockNotice={!isAdminRole(useAuthStore.getState().role, useAuthStore.getState().user) ? 'Auto-calculated & locked by Admin pricing policy' : ''}
                />
              </Box>
              {pendingApproval && (
                <Alert severity="info" sx={{ mt: 2.5, borderRadius: 0 }}>
                  Pending approval {pendingApproval.approvalCode ? `(${pendingApproval.approvalCode})` : ''} is already waiting for customer response.
                </Alert>
              )}
              <Button fullWidth type="submit" variant="primary" leftIcon={Send} isLoading={isSending} disabled={!eligibleParentServices.length} sx={{ mt: 2.5 }}>
                {resolvedSendButtonLabel}
              </Button>
            </SectionCard>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}

export default function CreateRequest() {
  const [searchParams] = useSearchParams();
  const categoryParam = String(searchParams.get('category') || searchParams.get('department') || '').toLowerCase();
  const isWaterWash = categoryParam.includes('water') || categoryParam.includes('wash');
  const isBodyShop = !isWaterWash && categoryParam.includes('body');

  return (
    <AdditionalWorkRequestScreen
      defaultCategory={isWaterWash ? 'water-wash' : (isBodyShop ? 'body-shop' : 'mechanical')}
      domainLabel={isWaterWash ? 'Water Wash Additional Work' : undefined}
      listRoute={ROUTES.FLOOR_ADDITIONAL_WORK}
      backRoute={ROUTES.JOB_CARDS}
    />
  );
}
