import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Box, Grid, Card, Typography, Divider, Chip, IconButton, FormControl, InputLabel, Select, MenuItem, TextField, Skeleton, Tooltip, Badge } from '@mui/material';
import { ArrowLeft, ArrowRight, Car, User, Shield, FileText, AlertTriangle, PlusCircle, Clock, ChevronDown, ChevronUp, Wrench, Play, Filter, PauseCircle, PlayCircle, Mic, Plus, Minus, MapPin, Maximize2, X, ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react';
import { useJobCard } from '../../queries/useDataQueries';
import StatusBadge from '../../components/common/StatusBadge';
import Loader from '../../components/common/Loader';
import Button from '../../components/common/Button';
import BackButton from '../../components/common/BackButton';
import PageHeader from '../../components/shared/PageHeader';
import Modal from '../../components/common/Modal';
import { formatDateTime, formatCurrency } from '../../utils/formatters';
import { extractAuthoritativeBillingSummary, isAdminRole } from '../../utils/billingCalculations';
import { canManageApprovals } from '../../utils/authAccess';
import CustomerCategoryBadge from '../../components/common/CustomerCategoryBadge';
import { ROUTES } from '../../config/routes';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { toastSuccess, toastError } from '../../notifications/toast';
import { postponeJobCardServiceApi, resumeJobCardServiceApi } from '../../api/jobCardApi';
import { approveRequestApi, rejectRequestApi } from '../../api/approvalApi';
import AdminApprovalActionModal from '../../components/common/AdminApprovalActionModal';
import { getMechanicsDropdownApi } from '../../api/userApi';
import { getMechanicWorkloadMeta } from '../../utils/mechanicWorkload';
import MechanicAutocomplete from '../../components/common/MechanicAutocomplete';
import { adminBayApi } from '../../api/adminBayApi';
import useAuthStore from '../../store/useAuthStore';
import CustomerWhatsAppChatModal from '../../components/chat/CustomerWhatsAppChatModal';
import { getJobCardChatApi } from '../../api/chatApi';
import { socket } from '../../socket/socket';

export default function JobCardDetailPage() {
  const { id, slug } = useParams();
  const jobCardIdentifier = slug || id;
  const navigate = useNavigate();
  const location = useLocation();
  const { data: jobCard, isLoading } = useJobCard(jobCardIdentifier);
  const [expandedApprovalIds, setExpandedApprovalIds] = useState({});
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [isPhotoLightboxOpen, setIsPhotoLightboxOpen] = useState(false);
  const [trackerNow, setTrackerNow] = useState(() => Date.now());
  const [isJobProgressOpen, setIsJobProgressOpen] = useState(true);
  const [isTimeTrackerOpen, setIsTimeTrackerOpen] = useState(true);
  const [isInspectionPhotosOpen, setIsInspectionPhotosOpen] = useState(true);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  useEffect(() => {
    const timerId = window.setInterval(() => setTrackerNow(Date.now()), 60000);
    return () => window.clearInterval(timerId);
  }, []);

  // Sync unread WhatsApp message count for this job card
  useEffect(() => {
    if (!jobCard?.id) return;

    const fetchChatUnread = async () => {
      try {
        const res = await getJobCardChatApi(jobCard.id);
        const data = res?.data?.data || res?.data;
        if (data && typeof data.unreadCount === 'number') {
          setChatUnreadCount(data.unreadCount);
        }
      } catch (err) {
        // silent
      }
    };

    fetchChatUnread();

    const handleChatUpdate = (payload) => {
      if (!payload || String(payload.jobCardId) === String(jobCard.id)) {
        fetchChatUnread();
      }
    };

    socket.on('chat:updated', handleChatUpdate);
    socket.on('chat:new_message', handleChatUpdate);
    socket.on('chat:unread_cleared', handleChatUpdate);
    socket.on('chat:read', handleChatUpdate);

    return () => {
      socket.off('chat:updated', handleChatUpdate);
      socket.off('chat:new_message', handleChatUpdate);
      socket.off('chat:unread_cleared', handleChatUpdate);
      socket.off('chat:read', handleChatUpdate);
    };
  }, [jobCard?.id]);

  const { user, role, menus } = useAuthStore();
  const canRespondApprovals = canManageApprovals(role, user, menus);
  const locationId = user?.locationId || user?.location_id || user?.branchId || '';
  const queryClient = useQueryClient();

  const [postponeModal, setPostponeModal] = useState({ isOpen: false, item: null });
  const [postponeReason, setPostponeReason] = useState('');

  const [resumeModal, setResumeModal] = useState({ isOpen: false, item: null });
  const [selectedMechanic, setSelectedMechanic] = useState('');
  const [selectedBay, setSelectedBay] = useState('');
  const [approvalActionModal, setApprovalActionModal] = useState({
    isOpen: false,
    approval: null,
    decision: 'APPROVED',
    services: []
  });

  const resumeQueueCategory = resumeModal.item?.category || 'mechanical';

  const { data: mechanicsResponse, isLoading: isMechanicsLoading } = useQuery({
    queryKey: ['mechanics-dropdown', role, locationId, resumeQueueCategory],
    queryFn: () => getMechanicsDropdownApi({ locationId, category: resumeQueueCategory }),
    enabled: !!resumeModal.isOpen,
    staleTime: 0
  });

  const { data: baysResponse, isLoading: isBaysLoading } = useQuery({
    queryKey: ['assignment-bays', role, locationId, resumeQueueCategory],
    queryFn: () => adminBayApi.getBayDropdown({
      locationId,
      bayType: resumeQueueCategory === 'body-shop' ? 'Body Shop' : resumeQueueCategory === 'water-wash' ? 'Water Wash' : 'Mechanical'
    }),
    enabled: !!resumeModal.isOpen,
    staleTime: 30000
  });

  const mechanics = mechanicsResponse?.data?.users || mechanicsResponse?.users || [];
  const bays = baysResponse?.data?.bays || baysResponse?.data?.data?.bays || baysResponse?.bays || [];

  const postponeMutation = useMutation({
    mutationFn: ({ serviceId, payload }) => postponeJobCardServiceApi(jobCard.id, serviceId, payload),
    onSuccess: () => {
      toastSuccess('Service postponed successfully');
      setPostponeModal({ isOpen: false, item: null });
      setPostponeReason('');
      queryClient.invalidateQueries({ queryKey: ['jobCard', jobCardIdentifier] });
      queryClient.invalidateQueries({ queryKey: ['mechanics-dropdown'] });
      queryClient.invalidateQueries({ queryKey: ['job-card-edit-mechanics'] });
    },
    onError: (error) => toastError(error?.response?.data?.message || error?.message || 'Failed to postpone service')
  });

  const resumeMutation = useMutation({
    mutationFn: ({ serviceId, payload }) => resumeJobCardServiceApi(jobCard.id, serviceId, payload),
    onSuccess: () => {
      toastSuccess('Service resumed successfully');
      setResumeModal({ isOpen: false, item: null });
      setSelectedMechanic('');
      setSelectedBay('');
      queryClient.invalidateQueries({ queryKey: ['jobCard', jobCardIdentifier] });
      queryClient.invalidateQueries({ queryKey: ['mechanics-dropdown'] });
      queryClient.invalidateQueries({ queryKey: ['job-card-edit-mechanics'] });
    },
    onError: (error) => toastError(error?.response?.data?.message || error?.message || 'Failed to resume service')
  });

  const approvalDecisionMutation = useMutation({
    mutationFn: ({ approvalId, decision, comments }) => {
      const payload = comments ? { comments } : {};
      return decision === 'APPROVED'
        ? approveRequestApi(approvalId, payload)
        : rejectRequestApi(approvalId, payload);
    },
    onSuccess: (_res, variables) => {
      toastSuccess(
        variables.decision === 'APPROVED'
          ? 'Additional work approved on behalf of customer'
          : 'Additional work rejected on behalf of customer'
      );
      setApprovalActionModal({ isOpen: false, approval: null, decision: 'APPROVED', services: [] });
      queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      queryClient.invalidateQueries({ queryKey: ['additional-work-requests'] });
    },
    onError: (error) => {
      toastError(error?.response?.data?.message || error?.message || 'Failed to update approval status');
    }
  });

  const handleBack = () => {
    if (location.state?.fromVehicleHistory) {
      navigate(-1);
    } else {
      navigate(ROUTES.JOB_CARDS, { state: { activeTab: location.state?.activeTab } });
    }
  };

  const assignmentDetails = useMemo(() => {
    const assignments = Array.isArray(jobCard?.workAssignments) ? jobCard.workAssignments : [];
    return assignments.filter((assignment) => assignment?.assignedUser || assignment?.jobCardService || assignment?.service);
  }, [jobCard]);

  const getServiceAssignment = useCallback((service) => {
    if (!service || !Array.isArray(assignmentDetails) || assignmentDetails.length === 0) return null;
    const sJcId = service.jobCardServiceId || service.id;
    const sItemId = service.serviceItemId || service.id;
    const sName = (service.name || service.serviceName || '').trim().toLowerCase();

    const matches = assignmentDetails.filter((a) => {
      const aJcId = a.jobCardServiceId || a.jobCardService?.id;
      if (sJcId && aJcId && String(sJcId) === String(aJcId)) return true;
      const aItemId = a.jobCardService?.serviceItemId || a.service?.serviceItemId;
      if (sItemId && aItemId && String(sItemId) === String(aItemId)) return true;
      const aName = (a.jobCardService?.serviceName || a.service?.serviceName || '').trim().toLowerCase();
      if (sName && aName && sName === aName) return true;
      return false;
    });

    if (matches.length === 0) return null;
    return matches.find((a) => !a.completedAt) || matches[matches.length - 1];
  }, [assignmentDetails]);

  const getAssignmentStatusCode = (assignment) => {
    return String(assignment?.status?.statusCode || assignment?.status?.code || '').toUpperCase();
  };

  const getAssignmentStatusValue = (assignment) => {
    const statusCode = getAssignmentStatusCode(assignment);
    if (statusCode.includes('ON_HOLD') || statusCode.includes('POSTPONED')) return 'ON_HOLD';
    if (statusCode.includes('COMPLETED')) return 'COMPLETED';
    if (statusCode.includes('IN_PROGRESS')) return 'IN_PROGRESS';
    return 'ASSIGNED';
  };

  const getAssignmentStatusLabel = (assignment) => {
    const statusValue = getAssignmentStatusValue(assignment);
    if (statusValue === 'ON_HOLD') return 'On Hold';
    if (statusValue === 'COMPLETED') return 'Completed';
    if (statusValue === 'IN_PROGRESS') return 'In Progress';
    return 'Assigned';
  };

  const getAssignmentStatusColor = (assignment) => {
    const statusValue = getAssignmentStatusValue(assignment);
    if (statusValue === 'ON_HOLD') return 'error';
    if (statusValue === 'COMPLETED') return 'success';
    if (statusValue === 'IN_PROGRESS') return 'info';
    return 'warning';
  };

  if (isLoading) {
    return <Loader text="Loading job card details..." />;
  }

  if (!jobCard) {
    return (
      <Box sx={{ p: 5, textAlign: 'center', bgcolor: 'background.paper', borderRadius: 3, m: 3 }}>
        <AlertTriangle size={48} color="#ef4444" style={{ marginBottom: 16 }} />
        <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>Job Card Not Found</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          The job card "{jobCardIdentifier}" could not be located in our records.
        </Typography>
        <Button variant="primary" leftIcon={ArrowLeft} onClick={handleBack}>
          Back to List
        </Button>
      </Box>
    );
  }

  const vehicleBrandModel = [
    jobCard.vehicle?.brand?.name,
    jobCard.vehicle?.model
  ].filter(Boolean).join(' ');
  const complaintText = String(jobCard.customerComplaint || '').trim();
  const additionalNotesText = String(jobCard.additionalNotes || '').trim();
  const legacyNotesText = !complaintText && !additionalNotesText ? String(jobCard.notes || '').trim() : '';


  const displayJobCard = {
    ...jobCard,
    id: jobCard.jobCardNo || jobCard.id,
    createdAt: jobCard.createdAt,
    ownerName: jobCard.customer?.fullName || jobCard.ownerName || 'Unknown',
    ownerMobile: jobCard.customer?.mobileNo || jobCard.ownerMobile || jobCard.mobile || '—',
    vehicleNumber: jobCard.vehicle?.registrationNo || jobCard.vehicleNumber || '—',
    serviceType: jobCard.gateEntry?.entryType || jobCard.serviceType || '—',
    vehicleBrandModel: vehicleBrandModel || jobCard.makeModel || jobCard.vehicleModel || '-',
    estimatedCost: jobCard.totalEstimate || jobCard.estimatedCost || 0,
    complaint: complaintText,
    additionalNotes: additionalNotesText,
    notes: legacyNotesText,
    status: jobCard.currentStatus?.statusCode || jobCard.status || 'PENDING',
    services: Array.isArray(jobCard.services) && typeof jobCard.services[0] === 'string'
      ? jobCard.services.map(s => ({ name: s, price: 0, quantity: 1, status: 'PENDING', isAdditional: false }))
      : (jobCard.services?.map(s => ({
        id: s.id,
        jobCardServiceId: s.id,
        serviceItemId: s.serviceItemId || s.serviceItem?.id || s.id,
        name: s.serviceName || s.serviceItem?.name || 'Unknown Service',
        price: Number(s.price || 0),
        quantity: Number(s.quantity || 1),
        status: s.serviceStatus?.statusCode || 'PENDING',
        isAdditional: !!s.isAdditional,
        category: s.category || s.serviceItem?.category,
        categorySlug: s.categorySlug || s.category?.slug || s.serviceItem?.category?.slug,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt
      })) || [])
  };

  const rawPhotos = [
    ...(Array.isArray(jobCard?.photos) ? jobCard.photos : []),
    ...(Array.isArray(jobCard?.media) ? jobCard.media : []),
    ...(Array.isArray(jobCard?.mediaFiles) ? jobCard.mediaFiles : []),
    ...(Array.isArray(jobCard?.vehicle?.mediaFiles) ? jobCard.vehicle.mediaFiles : []),
    ...(Array.isArray(jobCard?.gateEntry?.mediaFiles) ? jobCard.gateEntry.mediaFiles : [])
  ];

  const uniquePhotosMap = new Map();
  rawPhotos.forEach((p, idx) => {
    let photoUrl = p?.fileUrl || p?.mediaUrl || p?.url || p?.blobUrl || '';
    if (photoUrl && typeof photoUrl === 'string') {
      if (!photoUrl.startsWith('http://') && !photoUrl.startsWith('https://') && !photoUrl.startsWith('data:') && !photoUrl.startsWith('blob:')) {
        const apiBase = import.meta.env.VITE_API_URL || '';
        const serverOrigin = apiBase ? apiBase.replace(/\/api\/?$/, '') : window.location.origin;
        photoUrl = `${serverOrigin}${photoUrl.startsWith('/') ? '' : '/'}${photoUrl}`;
      }
      const key = p.id || photoUrl;
      if (!uniquePhotosMap.has(key)) {
        uniquePhotosMap.set(key, {
          id: p.id || `photo-${idx}`,
          url: photoUrl,
          category: p.category || p.name || `Photo #${idx + 1}`,
          fileName: p.fileName || p.originalname || p.originalName || p.name || ''
        });
      }
    }
  });

  const vehiclePhotos = Array.from(uniquePhotosMap.values()).filter((img) => {
    const cat = String(img.category || '').toUpperCase();
    const fname = String(img.fileName || '').toLowerCase();
    const url = String(img.url || '').toLowerCase();
    return (
      cat !== 'SIGNATURE' &&
      !fname.includes('signature') &&
      !fname.includes('sign_') &&
      !fname.includes('sign-') &&
      !url.includes('signature')
    );
  });

  const allServices = displayJobCard.services || [];
  const defaultServices = allServices.filter(s => !s.isAdditional);
  const additionalServices = allServices.filter(s => s.isAdditional);
  const noteItems = [
    displayJobCard.complaint ? { label: 'Customer Complaint', value: displayJobCard.complaint } : null,
    displayJobCard.additionalNotes ? { label: 'Additional Notes', value: displayJobCard.additionalNotes } : null,
    displayJobCard.notes ? { label: 'Notes', value: displayJobCard.notes } : null
  ].filter(Boolean);

  const authoritativeBilling = extractAuthoritativeBillingSummary(jobCard);
  const taxRate = authoritativeBilling.taxRate;
  const rawTotalSubtotal = authoritativeBilling.serviceSubtotal;

  const validInitialServices = defaultServices.filter(s => s.status !== 'REJECTED' && s.status !== 'CANCELLED');
  const initialServicesSum = validInitialServices.reduce((sum, s) => sum + (Number(s.price || 0) * Number(s.quantity || 1)), 0);
  const hasItemPrices = validInitialServices.some(s => Number(s.price) > 0);

  const approvedAdditionalTotal = additionalServices
    .filter(s => s.status !== 'REJECTED' && s.status !== 'CANCELLED')
    .reduce((sum, s) => sum + (Number(s.price || 0) * Number(s.quantity || 1)), 0);

  const fallbackBaseSubtotal = Math.max(0, rawTotalSubtotal - approvedAdditionalTotal);
  const baseSubtotal = hasItemPrices ? initialServicesSum : (fallbackBaseSubtotal > 0 ? fallbackBaseSubtotal : rawTotalSubtotal);

  const discountAmount = authoritativeBilling.discountAmount;
  const totalTaxAmount = authoritativeBilling.taxAmount;
  const totalGrandTotal = authoritativeBilling.finalAmount;
  const customerCategory = jobCard.pricingMeta?.customerCategory || jobCard.customer?.customerCategory;
  const customerCategoryLabel = jobCard.pricingMeta?.customerCategoryLabel || jobCard.customer?.customerCategoryLabel;
  const isAdmin = isAdminRole(role, user);

  const getInitials = (name) => {
    if (!name || name === 'Unknown' || name === '—') return 'CU';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const repairAssignments = assignmentDetails.filter((a) => {
    const cat = String(a.jobCardService?.serviceItem?.category?.slug || a.service?.category?.slug || a.jobCardService?.serviceItem?.category?.name || a.service?.category?.name || '').toLowerCase();
    if (cat && (cat.includes('water') || cat.includes('wash'))) return false;
    const bayType = String(a.bay?.bayType || '').toLowerCase();
    if (bayType.includes('water') || bayType.includes('wash')) return false;
    const name = String(a.service?.serviceName || a.jobCardService?.serviceName || '').toLowerCase();
    return !name.includes('water') && !name.includes('wash');
  });

  const firstAssignment = repairAssignments[0] || {};
  const activeAssignment = repairAssignments.find(a => !a.completedAt) || firstAssignment;
  const assignedMechanicName = activeAssignment.assignedUser?.fullName || firstAssignment.assignedUser?.fullName || jobCard.technician || jobCard.assignedMechanic?.fullName || 'Unassigned';
  const assignedBayName = activeAssignment.bay?.bayName || activeAssignment.bay?.bayCode || activeAssignment.bay?.name || firstAssignment.bay?.bayName || firstAssignment.bay?.bayCode || firstAssignment.bay?.name || jobCard.bay?.bayName || jobCard.bay?.name || jobCard.assignedBay?.bayName || jobCard.assignedBay?.name || '—';

  const isServiceWaterWash = (s) => {
    const cat = String(s.categorySlug || s.category?.slug || s.serviceItem?.category?.slug || s.category || s.serviceItem?.category?.name || '').toLowerCase();
    if (cat && (cat.includes('water') || cat.includes('wash'))) return true;
    const name = String(s.name || '').toLowerCase();
    return name.includes('water') || name.includes('wash');
  };

  const isAssignmentWaterWash = (a) => {
    const cat = String(a.jobCardService?.serviceItem?.category?.slug || a.service?.category?.slug || a.jobCardService?.serviceItem?.category?.name || a.service?.category?.name || '').toLowerCase();
    if (cat && (cat.includes('water') || cat.includes('wash'))) return true;
    const bayType = String(a.bay?.bayType || '').toLowerCase();
    if (bayType.includes('water') || bayType.includes('wash')) return true;
    const name = String(a.service?.serviceName || a.jobCardService?.serviceName || '').toLowerCase();
    return name.includes('water') || name.includes('wash');
  };

  const isServiceBodyshop = (s) => {
    if (isServiceWaterWash(s)) return false;
    const cat = String(s.categorySlug || s.category?.slug || s.serviceItem?.category?.slug || s.category || s.serviceItem?.category?.name || '').toLowerCase();
    if (cat && (cat.includes('body') || cat.includes('mechanic'))) {
      return cat.includes('body');
    }
    const name = String(s.name || '').toLowerCase();
    return name.includes('body') || name.includes('denting') || name.includes('paint');
  };

  const isAssignmentBodyshop = (a) => {
    if (isAssignmentWaterWash(a)) return false;
    const cat = String(a.jobCardService?.serviceItem?.category?.slug || a.service?.category?.slug || a.jobCardService?.serviceItem?.category?.name || a.service?.category?.name || '').toLowerCase();
    if (cat && (cat.includes('body') || cat.includes('mechanic'))) {
      return cat.includes('body');
    }
    return cat.includes('body') || cat.includes('denting') || cat.includes('paint');
  };

  const isServiceMechanical = (s) => !isServiceBodyshop(s) && !isServiceWaterWash(s);
  const isAssignmentMechanical = (a) => !isAssignmentBodyshop(a) && !isAssignmentWaterWash(a);

  const computeServiceWorkStatus = () => {
    const services = displayJobCard.services || [];
    const assignments = jobCard?.workAssignments || [];

    const hasBodyshop = services.some(isServiceBodyshop) || assignments.some(isAssignmentBodyshop);
    const hasWaterWash = services.some(isServiceWaterWash) || assignments.some(isAssignmentWaterWash);
    const hasMechanical = services.some(isServiceMechanical) || assignments.some(isAssignmentMechanical);

    const isAllCompleted = services.length > 0 && services.every(s => {
      const st = String(s.status || s.serviceStatus?.statusCode || s.serviceStatus?.code || '').toUpperCase();
      return st.includes('COMPLETED') || st.includes('REJECTED') || st.includes('CANCELLED');
    });

    if (isAllCompleted) {
      const parts = [];
      if (hasMechanical) parts.push('Mechanical');
      if (hasBodyshop) parts.push('Body Shop');
      if (hasWaterWash) parts.push('Water Wash');
      if (parts.length > 0) return `Completed (${parts.join(' & ')})`;
      return 'Completed';
    }

    const parts = [];
    if (hasMechanical) parts.push('Mechanical');
    if (hasBodyshop) parts.push('Body Shop');
    if (hasWaterWash) parts.push('Water Wash');
    if (parts.length > 0) return parts.join(' & ');
    return displayJobCard.serviceType || 'Regular Service';
  };

  const services = displayJobCard?.services || [];
  const assignments = jobCard?.workAssignments || [];

  const hasBodyshopWork = services.some(isServiceBodyshop) || assignments.some(isAssignmentBodyshop);
  const hasMechanicalWork = services.some(isServiceMechanical) || assignments.some(isAssignmentMechanical);
  const hasWaterWashWork = services.some(isServiceWaterWash) || assignments.some(isAssignmentWaterWash);

  const mechanicalAssignments = assignments.filter(isAssignmentMechanical);
  const isMechanicalDone = hasMechanicalWork && (
    mechanicalAssignments.length > 0
      ? mechanicalAssignments.every(a => !!a.completedAt || getAssignmentStatusValue(a) === 'COMPLETED')
      : services.filter(isServiceMechanical).every(s => s.status === 'COMPLETED' || s.status === 'REJECTED')
  );

  const bodyshopAssignments = assignments.filter(isAssignmentBodyshop);
  const isBodyshopDone = hasBodyshopWork && (
    bodyshopAssignments.length > 0
      ? bodyshopAssignments.every(a => !!a.completedAt || getAssignmentStatusValue(a) === 'COMPLETED')
      : services.filter(isServiceBodyshop).every(s => s.status === 'COMPLETED' || s.status === 'REJECTED')
  );

  const waterWashAssignments = assignments.filter(isAssignmentWaterWash);
  const isWaterWashDone = hasWaterWashWork && (
    waterWashAssignments.length > 0
      ? waterWashAssignments.every(a => !!a.completedAt || getAssignmentStatusValue(a) === 'COMPLETED')
      : services.filter(isServiceWaterWash).every(s => s.status === 'COMPLETED' || s.status === 'REJECTED')
  );

  const pendingApprovalsCount = (jobCard?.approvals || []).filter(a => {
    const st = String(a.statusCode || a.customerResponse || a.status || '').toUpperCase();
    return st.includes('PENDING');
  }).length;

  const jcStatusCode = String(jobCard?.currentStatus?.statusCode || jobCard?.status || '').toUpperCase();
  const isJobDelivered = jcStatusCode.includes('DELIVERED');

  const entryTimeStr = jobCard?.gateEntry?.entryTime || jobCard?.createdAt;
  const entryFormatted = entryTimeStr ? formatDateTime(entryTimeStr) : '—';
  const entryActor = jobCard?.gateEntry?.createdByUser?.fullName || jobCard?.gateEntry?.enteredBy?.fullName || 'Gate Security';

  const createdFormatted = jobCard?.createdAt ? formatDateTime(jobCard.createdAt) : '—';
  const creatorActor = jobCard?.advisor?.fullName || jobCard?.createdByUser?.fullName || 'Advisor';
  const estCostFormatted = formatCurrency(totalGrandTotal || displayJobCard?.estimatedCost || 0);

  const isMechanicalActive = mechanicalAssignments.some(a => {
    const st = getAssignmentStatusValue(a);
    return st === 'IN_PROGRESS' || st === 'ASSIGNED';
  });

  const isBodyshopActive = bodyshopAssignments.some(a => {
    const st = getAssignmentStatusValue(a);
    return st === 'IN_PROGRESS' || st === 'ASSIGNED';
  });

  const hasPartiallyCompletedWash = services.filter(isServiceWaterWash).some(s => s.status === 'COMPLETED');

  const isWaterWashCurrentlyWorking = waterWashAssignments.some(a => a.startedAt || getAssignmentStatusValue(a) === 'IN_PROGRESS') ||
    services.filter(isServiceWaterWash).some(s => s.status === 'IN_PROGRESS');

  const isWaterWashActive = waterWashAssignments.some(a => {
    const st = getAssignmentStatusValue(a);
    return st === 'IN_PROGRESS' || st === 'ASSIGNED';
  }) || isWaterWashCurrentlyWorking || (hasPartiallyCompletedWash && !isWaterWashDone);

  const arePreviousStagesDone = (!hasMechanicalWork || isMechanicalDone) && (!hasBodyshopWork || isBodyshopDone);

  const mechanicalState = !hasMechanicalWork
    ? 'completed'
    : (isMechanicalDone ? 'completed' : (isMechanicalActive ? 'active' : (mechanicalAssignments.length === 0 ? 'in_progress' : 'pending')));

  const bodyshopState = !hasBodyshopWork
    ? 'completed'
    : (isBodyshopDone ? 'completed' : (isBodyshopActive ? 'active' : (bodyshopAssignments.length === 0 ? 'in_progress' : 'pending')));

  const waterWashState = !hasWaterWashWork
    ? 'completed'
    : (isWaterWashDone
      ? 'completed'
      : (isWaterWashActive
        ? 'active'
        : (arePreviousStagesDone ? 'in_progress' : 'pending')));

  const deliveryState = isJobDelivered
    ? 'completed'
    : (arePreviousStagesDone && (!hasWaterWashWork || isWaterWashDone) && pendingApprovalsCount === 0 ? 'active' : 'pending');

  const activeMech = mechanicalAssignments.find(a => !a.completedAt) || mechanicalAssignments[0] || {};
  const mechName = activeMech.assignedUser?.fullName || jobCard.technician || jobCard.assignedMechanic?.fullName || 'Unassigned';
  const mechBay = activeMech.bay?.bayName || activeMech.bay?.bayCode || activeMech.bay?.name || jobCard.bay?.bayName || jobCard.bay?.name || jobCard.assignedBay?.bayName || jobCard.assignedBay?.name || '—';

  const activeBody = bodyshopAssignments.find(a => !a.completedAt) || bodyshopAssignments[0] || {};
  const bodyName = activeBody.assignedUser?.fullName || 'Unassigned';
  const bodyBay = activeBody.bay?.bayName || activeBody.bay?.bayCode || activeBody.bay?.name || '—';

  const activeWash = waterWashAssignments.find(a => !a.completedAt) || waterWashAssignments[0] || {};
  const washName = activeWash.assignedUser?.fullName || 'Unassigned';
  const washBay = activeWash.bay?.bayName || activeWash.bay?.bayCode || activeWash.bay?.name || '—';

  const isMechanicalPostponed = services.filter(isServiceMechanical).some(s => s.status === 'POSTPONED');
  const isBodyshopPostponed = services.filter(isServiceBodyshop).some(s => s.status === 'POSTPONED');
  const isWaterWashPostponed = services.filter(isServiceWaterWash).some(s => s.status === 'POSTPONED');
  const isMechanicCurrentlyWorking = mechanicalAssignments.some(a => a.startedAt || getAssignmentStatusValue(a) === 'IN_PROGRESS');
  const isBodyshopCurrentlyWorking = bodyshopAssignments.some(a => a.startedAt || getAssignmentStatusValue(a) === 'IN_PROGRESS');

  const timelineSteps = [
    {
      id: 'entry',
      title: 'Vehicle Entry',
      subtitle: `${entryFormatted} · ${entryActor}`,
      state: 'completed'
    },
    {
      id: 'created',
      title: 'Job Card Created',
      subtitle: `${createdFormatted} · ${creatorActor} · ${estCostFormatted} est.`,
      state: 'completed'
    },
    {
      id: 'mechanical',
      title: 'Mechanical Work',
      subtitle: !hasMechanicalWork
        ? 'N/A (No Mechanical Services)'
        : (isMechanicalDone
          ? 'Mechanical Work Completed'
          : (isMechanicalPostponed
            ? 'Postponed'
            : (mechanicalAssignments.length > 0
              ? (isMechanicCurrentlyWorking
                ? `In Progress by ${mechName}`
                : `Assigned to ${mechName}${mechBay !== '—' ? ` · ${mechBay}` : ''}`)
              : 'Pending Assignment'))),
      state: mechanicalState
    },
    {
      id: 'approval',
      title: 'Customer Approvals',
      subtitle: pendingApprovalsCount > 0
        ? `Pending — ${pendingApprovalsCount} item${pendingApprovalsCount > 1 ? 's' : ''} awaiting`
        : (additionalServices.length > 0 ? 'All additional work approved' : 'No pending approval'),
      state: pendingApprovalsCount > 0 ? 'active' : 'completed'
    },
    {
      id: 'bodyshop',
      title: 'Body Shop',
      subtitle: !hasBodyshopWork
        ? 'N/A (No Body Shop Services)'
        : (isBodyshopDone
          ? 'Body Shop Work Completed'
          : (isBodyshopPostponed
            ? 'Postponed'
            : (bodyshopAssignments.length > 0
              ? (isBodyshopCurrentlyWorking
                ? `In Progress by ${bodyName}`
                : `Assigned to ${bodyName}${bodyBay !== '—' ? ` · ${bodyBay}` : ''}`)
              : 'Pending Body Shop Work'))),
      state: bodyshopState
    },
    {
      id: 'waterwash',
      title: 'Water Wash',
      subtitle: !hasWaterWashWork
        ? 'N/A (No Water Wash Services)'
        : (isWaterWashDone
          ? 'Water Wash Completed'
          : (isWaterWashPostponed
            ? 'Postponed'
            : (isWaterWashCurrentlyWorking
              ? (waterWashAssignments.length > 0 && washName !== 'Unassigned'
                ? `In Progress by ${washName}`
                : 'Water Wash In Progress')
              : (hasPartiallyCompletedWash
                ? 'Water Wash In Progress'
                : (waterWashAssignments.length > 0 && washName !== 'Unassigned'
                  ? `Assigned to ${washName}${washBay !== '—' ? ` · ${washBay}` : ''}`
                  : (arePreviousStagesDone ? 'Pending Water Wash' : 'Pending Previous Stages')))))),
      state: waterWashState
    },
    {
      id: 'delivery',
      title: 'Vehicle Delivery',
      subtitle: isJobDelivered
        ? 'Vehicle Delivered'
        : (deliveryState === 'active'
          ? `Ready for Delivery — Expected: ${displayJobCard?.expectedDeliveryAt ? formatDateTime(displayJobCard.expectedDeliveryAt) : (jobCard?.expectedDeliveryDate ? formatDateTime(jobCard.expectedDeliveryDate) : 'Today 5:00 PM')}`
          : `Expected: ${displayJobCard?.expectedDeliveryAt ? formatDateTime(displayJobCard.expectedDeliveryAt) : (jobCard?.expectedDeliveryDate ? formatDateTime(jobCard.expectedDeliveryDate) : 'Today 5:00 PM')}`),
      state: deliveryState
    }
  ];

  const formatTimeOnly = (dateVal) => {
    if (!dateVal) return '—';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch (e) {
      return '—';
    }
  };

  // Shows date + time in compact form e.g. "28 Sep, 03:42 pm"
  const formatDateTimeShort = (dateVal) => {
    if (!dateVal) return '—';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '—';
      const day = String(d.getDate()).padStart(2, '0');
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mon = monthNames[d.getMonth()];
      const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      return `${day} ${mon}, ${timeStr}`;
    } catch (e) {
      return '—';
    }
  };

  const formatTrackerDateTime = (dateVal) => {
    if (!dateVal) return '—';
    const date = new Date(dateVal);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(date);
  };

  const getTimeInterval = (startValue, endValue) => {
    const start = new Date(startValue).getTime();
    const end = endValue ? new Date(endValue).getTime() : trackerNow;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
    return { start, end };
  };

  const formatDuration = (durationMs) => {
    if (durationMs <= 0) return '0m';
    const totalMinutes = Math.floor(durationMs / 60000);
    if (totalMinutes === 0) return '<1m';
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m`;
  };

  const getMergedDurationText = (intervals) => {
    const validIntervals = intervals.filter(Boolean).sort((a, b) => a.start - b.start);
    if (validIntervals.length === 0) return '—';

    let totalMs = 0;
    let currentStart = validIntervals[0].start;
    let currentEnd = validIntervals[0].end;
    for (const interval of validIntervals.slice(1)) {
      if (interval.start <= currentEnd) {
        currentEnd = Math.max(currentEnd, interval.end);
      } else {
        totalMs += currentEnd - currentStart;
        currentStart = interval.start;
        currentEnd = interval.end;
      }
    }
    totalMs += currentEnd - currentStart;
    return formatDuration(totalMs);
  };

  // ── TIME TRACKER: all values derived from real backend fields ──────────────

  const gateTimeFormatted = formatTrackerDateTime(jobCard?.gateEntry?.entryTime || jobCard?.createdAt);
  const trackerAssignments = assignments;
  const trackerApprovals = (jobCard?.approvals || []).filter(
    approval => String(approval.approvalType || '').toUpperCase() === 'ADDITIONAL_WORK'
  );
  const getAssignmentCategory = (assignment) => String(
    assignment.jobCardService?.serviceItem?.category?.slug ||
    assignment.jobCardService?.serviceItem?.category?.name ||
    assignment.service?.category?.slug ||
    assignment.service?.category?.name || ''
  ).toLowerCase();

  const isBodyShopCategory = (category) => {
    if (category && (category.includes('body') || category.includes('mechanic'))) {
      return category.includes('body');
    }
    return category.includes('body') || category.includes('paint') || category.includes('denting');
  };

  const isWaterWashCategory = (category) => {
    return category && (category.includes('water') || category.includes('wash'));
  };

  const trackerMechAssignments = trackerAssignments.filter(
    assignment => {
      const cat = getAssignmentCategory(assignment);
      return !isBodyShopCategory(cat) && !isWaterWashCategory(cat);
    }
  );
  const trackerBodyshopAssignments = trackerAssignments.filter(
    assignment => {
      const cat = getAssignmentCategory(assignment);
      return isBodyShopCategory(cat) && !isWaterWashCategory(cat);
    }
  );
  const trackerWaterWashAssignments = trackerAssignments.filter(
    assignment => isWaterWashCategory(getAssignmentCategory(assignment))
  );
  const getApprovalInterval = (approval) => {
    const status = String(approval.statusCode || approval.customerResponse || '').toUpperCase();
    const endAt = approval.respondedAt || (status.includes('PENDING') ? null : undefined);
    if (endAt === undefined) return null;
    return getTimeInterval(approval.sentAt || approval.createdAt, endAt);
  };
  const getApprovalDepartments = (approval) => {
    const categories = (approval.services || []).map(service =>
      String(service.categorySlug || service.categoryName || '').toLowerCase()
    );
    return [...new Set(categories.map(category =>
      isWaterWashCategory(category) ? 'water-wash' : (isBodyShopCategory(category) ? 'body-shop' : 'mechanical')
    ))];
  };
  const getDepartmentApprovalIntervals = (department) => trackerApprovals
    .filter(approval => getApprovalDepartments(approval).includes(department))
    .map(getApprovalInterval)
    .filter(Boolean);
  const getAssignmentIntervals = (assignmentList) => assignmentList
    .map(assignment => getTimeInterval(assignment.assignedAt || assignment.startedAt, assignment.completedAt))
    .filter(Boolean);
  const getEarliestTimestamp = (values) => values
    .filter(value => value && Number.isFinite(new Date(value).getTime()))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0] || null;
  const getLatestTimestamp = (values) => values
    .filter(value => value && Number.isFinite(new Date(value).getTime()))
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

  const mechAssignedAt = getEarliestTimestamp(trackerMechAssignments.map(a => a.assignedAt));
  const mechStartedAt = getEarliestTimestamp(trackerMechAssignments.map(a => a.startedAt));
  const mechStartFormatted = mechStartedAt ? formatTrackerDateTime(mechStartedAt) : 'Not started';
  const mechCompAt = trackerMechAssignments.length > 0 && trackerMechAssignments.every(a => !!a.completedAt)
    ? getLatestTimestamp(trackerMechAssignments.map(a => a.completedAt))
    : null;
  const timeInMechFormatted = getMergedDurationText([
    ...getAssignmentIntervals(trackerMechAssignments),
    ...getDepartmentApprovalIntervals('mechanical')
  ]);

  const bodyshopAssignedAt = getEarliestTimestamp(trackerBodyshopAssignments.map(a => a.assignedAt));
  const bodyshopStartedAt = getEarliestTimestamp(trackerBodyshopAssignments.map(a => a.startedAt));
  const bodyshopStartFormatted = bodyshopStartedAt ? formatTrackerDateTime(bodyshopStartedAt) : 'Not started';
  const bodyshopCompAt = trackerBodyshopAssignments.length > 0 && trackerBodyshopAssignments.every(a => !!a.completedAt)
    ? getLatestTimestamp(trackerBodyshopAssignments.map(a => a.completedAt))
    : null;
  const timeInBodyshopFormatted = getMergedDurationText([
    ...getAssignmentIntervals(trackerBodyshopAssignments),
    ...getDepartmentApprovalIntervals('body-shop')
  ]);

  const waterWashAssignedAt = getEarliestTimestamp(trackerWaterWashAssignments.map(a => a.assignedAt));
  const waterWashStartedAt = getEarliestTimestamp([
    ...trackerWaterWashAssignments.map(a => a.startedAt),
    ...services.filter(isServiceWaterWash).filter(s => s.status === 'IN_PROGRESS' || s.status === 'COMPLETED').map(s => s.updatedAt || s.createdAt),
    ...(jobCard?.services || []).filter(isServiceWaterWash).filter(s => {
      const code = String(s.serviceStatus?.statusCode || s.status || '').toUpperCase();
      return code === 'IN_PROGRESS' || code === 'COMPLETED';
    }).map(s => s.updatedAt || s.createdAt)
  ]);
  const waterWashStartFormatted = waterWashStartedAt ? formatTrackerDateTime(waterWashStartedAt) : 'Not started';

  const completedWashServices = services.filter(isServiceWaterWash).filter(s => s.status === 'COMPLETED');
  const allInitialWashCompleted = services.filter(isServiceWaterWash).filter(s => !s.isAdditional).every(s => s.status === 'COMPLETED' || s.status === 'REJECTED');
  const waterWashCompAt = (trackerWaterWashAssignments.length > 0 && trackerWaterWashAssignments.every(a => !!a.completedAt)) ||
    (completedWashServices.length > 0 && allInitialWashCompleted)
    ? getLatestTimestamp([
      ...trackerWaterWashAssignments.map(a => a.completedAt),
      ...completedWashServices.map(s => s.updatedAt),
      ...(jobCard?.services || []).filter(isServiceWaterWash).filter(s => String(s.serviceStatus?.statusCode || s.status || '').toUpperCase() === 'COMPLETED').map(s => s.updatedAt)
    ])
    : null;
  const waterWashIntervals = [
    ...getAssignmentIntervals(trackerWaterWashAssignments),
    ...getDepartmentApprovalIntervals('water-wash')
  ];
  if (waterWashIntervals.length === 0 && waterWashStartedAt) {
    const washInterval = getTimeInterval(waterWashStartedAt, waterWashCompAt);
    if (washInterval) waterWashIntervals.push(washInterval);
  }
  const timeInWaterWashFormatted = getMergedDurationText(waterWashIntervals);

  const addlAssignments = trackerAssignments.filter(
    assignment => assignment.jobCardService?.isAdditional || assignment.service?.isAdditional
  );
  const addlApprovals = trackerApprovals.map(approval => ({ approval, interval: getApprovalInterval(approval) }));
  const addlStartAt = getEarliestTimestamp([
    ...addlAssignments.map(a => a.assignedAt),
    ...trackerApprovals.map(a => a.sentAt || a.createdAt)
  ]);
  const timeInAddlFormatted = getMergedDurationText([
    ...getAssignmentIntervals(addlAssignments),
    ...addlApprovals.map(item => item.interval)
  ]);
  const timeAwaitingCustomerFormatted = getMergedDurationText(
    addlApprovals.map(item => item.interval)
  );

  // Promised delivery: directly from jobCard.expectedDeliveryAt
  const deliveryTimeStr = jobCard?.expectedDeliveryAt || displayJobCard?.expectedDeliveryAt || jobCard?.expectedDeliveryDate;
  const promisedDeliveryFormatted = formatDateTimeShort(deliveryTimeStr);

  const computeTimeRemainingPill = () => {
    if (isJobDelivered) {
      return { text: 'Vehicle Delivered', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' };
    }
    if (!deliveryTimeStr) {
      return { text: 'Promised Delivery: Scheduled', color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' };
    }
    const deliveryMs = new Date(deliveryTimeStr).getTime();
    if (isNaN(deliveryMs)) {
      return { text: 'Promised Delivery: Scheduled', color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' };
    }
    const diffMs = deliveryMs - Date.now();
    if (diffMs <= 0) {
      const overdueMins = Math.floor(Math.abs(diffMs) / (1000 * 60));
      const hrs = Math.floor(overdueMins / 60);
      const mins = overdueMins % 60;
      const overdueStr = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
      return { text: `Overdue by ${overdueStr}`, color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' };
    } else {
      const remMins = Math.floor(diffMs / (1000 * 60));
      const hrs = Math.floor(remMins / 60);
      const mins = remMins % 60;
      const remStr = hrs > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;
      return { text: `Time remaining: ${remStr} till delivery`, color: '#047857', bg: '#f0fdf4', border: '#bbf7d0' };
    }
  };
  const remainingPill = computeTimeRemainingPill();

  const supervisorNotesText = String(
    jobCard?.supervisorNotes ||
    jobCard?.supervisor_notes ||
    jobCard?.remarks ||
    jobCard?.advisorNotes ||
    jobCard?.additionalNotes ||
    jobCard?.notes ||
    ''
  ).trim();

  return (
    <Box sx={{ minHeight: '100%', p: { xs: 2, md: '19px' } }}>
      {/* Top Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={800} sx={{ color: '#1e3a8a', letterSpacing: '-0.01em' }}>
            {displayJobCard.vehicleNumber} — {displayJobCard.ownerName}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, mt: 0.25 }}>
            Job Card: <strong>{displayJobCard.id}</strong>{' · '}{displayJobCard.vehicleBrandModel} {jobCard.vehicle?.color ? `· ${jobCard.vehicle.color}` : ''} {jobCard.vehicle?.fuelType ? `· ${jobCard.vehicle.fuelType}` : ''}{' · '}Created on {formatDateTime(displayJobCard.createdAt)}
          </Typography>
        </Box>
        <BackButton
          onClick={handleBack}
          label="Back to List"
        />
      </Box>

      <Grid container spacing={3}>
        {/* Left Column: Information details */}
        <Grid item xs={12} lg={8}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>

            {/* Customer & Vehicle Info */}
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
                        {getInitials(displayJobCard.ownerName)}
                      </Box>
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="subtitle1" fontWeight={700} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                            {displayJobCard.ownerName}
                          </Typography>
                          <CustomerCategoryBadge category={customerCategory} label={customerCategoryLabel} />
                        </Box>
                        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, mt: 0.25 }}>
                          {displayJobCard.ownerMobile}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Job Card No.:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#334155' }}>{displayJobCard.id}</Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Entry Time:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {displayJobCard.createdAt ? formatDateTime(displayJobCard.createdAt) : '—'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Est. Delivery:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#0d9488' }}>
                            {displayJobCard.expectedDeliveryAt
                              ? formatDateTime(displayJobCard.expectedDeliveryAt)
                              : displayJobCard.expectedDeliveryDate
                                ? formatDateTime(displayJobCard.expectedDeliveryDate)
                                : '—'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Service Type:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {computeServiceWorkStatus()}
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
                      {displayJobCard.vehicleNumber}
                    </Typography>

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Make/Model:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a' }}>{displayJobCard.vehicleBrandModel}</Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Colour:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.vehicle?.color || jobCard.vehicleColor || jobCard.color || 'White'}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Fuel:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {jobCard.vehicle?.fuelType || jobCard.fuelType || 'Petrol'}
                          </Typography>
                        </Grid>
                      </Grid>

                      {jobCard.odometerKm !== null && jobCard.odometerKm !== undefined && (
                        <Grid container spacing={1}>
                          <Grid item xs={5}>
                            <Typography variant="body2" color="text.secondary" fontWeight={500}>Kilometer:</Typography>
                          </Grid>
                          <Grid item xs={7}>
                            <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                              {Number(jobCard.odometerKm).toLocaleString('en-IN')} km
                            </Typography>
                          </Grid>
                        </Grid>
                      )}

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Mechanic:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {assignedMechanicName}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Grid container spacing={1}>
                        <Grid item xs={5}>
                          <Typography variant="body2" color="text.secondary" fontWeight={500}>Bay:</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                            {assignedBayName}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Box>
                  </Box>
                </Grid>
              </Grid>
            </Card>

            {/* Merged Services & Estimate Summary Card */}
            <Card sx={{ borderRadius: 3, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
              <Box sx={{ p: 2, borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', bgcolor: '#ffffff' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <FileText size={18} color="#0d9488" />
                  <Typography variant="subtitle1" fontWeight={700}>Selected Services & Estimate Breakdown</Typography>
                </Box>
                <StatusBadge status={displayJobCard.status} />
              </Box>

              {/* Selected Initial Services Table */}
              <Box sx={{ overflowX: 'auto' }}>
                <Box component="table" sx={{ width: '100%', minWidth: 780, borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <Box component="thead">
                    <Box component="tr" sx={{ bgcolor: 'rgba(18, 52, 59, 0.02)', borderBottom: '1px solid #e2e8f0' }}>
                      <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'left', color: 'text.secondary', minWidth: 160 }}>Service Description</Box>
                      <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'left', color: 'text.secondary', minWidth: 140 }}>Assigned User</Box>
                      <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'left', color: 'text.secondary', minWidth: 180 }}>Start & End Time</Box>
                      <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'right', color: 'text.secondary', width: 70 }}>Quantity</Box>
                      <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'center', color: 'text.secondary', width: 130 }}>Status</Box>
                      <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'right', color: 'text.secondary', width: 110 }}>Rate</Box>
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {defaultServices.length === 0 ? (
                      <Box component="tr">
                        <Box component="td" colSpan={6} sx={{ p: 3, textAlign: 'center', fontStyle: 'italic', color: 'text.disabled' }}>
                          No service items registered.
                        </Box>
                      </Box>
                    ) : (
                      defaultServices.map((service, index) => {
                        const assignment = getServiceAssignment(service);
                        const assignedUser = assignment?.assignedUser;
                        return (
                          <Box component="tr" key={service.id || index} sx={{ borderBottom: index < defaultServices.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                            <Box component="td" sx={{ p: 2, fontWeight: 500 }}>
                              <Typography variant="body2" fontWeight={600} sx={{ color: '#1e293b' }}>
                                {service.name}
                              </Typography>
                              {service.category && (
                                <Typography variant="caption" color="text.secondary">
                                  {typeof service.category === 'string' ? service.category : service.category?.name}
                                </Typography>
                              )}
                            </Box>
                            <Box component="td" sx={{ p: 2 }}>
                              {/* Previously: {(!isServiceWaterWash(service) && assignedUser) ? ( */}
                              {(assignedUser && (!isServiceWaterWash(service) || assignment?.startedAt || assignment?.completedAt || ['IN_PROGRESS', 'COMPLETED'].includes(service.status?.statusCode || service.status))) ? (
                                <Box>
                                  <Typography variant="body2" fontWeight={600} sx={{ color: '#1e293b' }}>
                                    {assignedUser.fullName || '—'}
                                  </Typography>
                                  {assignedUser.employeeCode && (
                                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                                      {assignedUser.employeeCode}
                                    </Typography>
                                  )}
                                </Box>
                              ) : (
                                <Typography variant="body2" color="text.secondary">—</Typography>
                              )}
                            </Box>
                            <Box component="td" sx={{ p: 2 }}>
                              {(!assignment?.startedAt && !assignment?.completedAt) ? (
                                <Typography variant="body2" color="text.secondary">—</Typography>
                              ) : (
                                <Box sx={{ whiteSpace: 'nowrap' }}>
                                  <Typography variant="body2" sx={{ fontSize: '0.8125rem' }}>
                                    <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.75rem', fontWeight: 600, mr: 0.5 }}>Start:</Box>
                                    {assignment?.startedAt ? formatDateTime(assignment.startedAt) : '—'}
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontSize: '0.8125rem', mt: 0.25 }}>
                                    <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.75rem', fontWeight: 600, mr: 0.5 }}>End:</Box>
                                    {assignment?.completedAt ? formatDateTime(assignment.completedAt) : '—'}
                                  </Typography>
                                </Box>
                              )}
                            </Box>
                            <Box component="td" sx={{ p: 2, textAlign: 'right', color: 'text.secondary' }}>
                              x{service.quantity || 1}
                            </Box>
                            <Box component="td" sx={{ p: 2, textAlign: 'center' }}>
                              <StatusBadge status={service.status} />
                            </Box>
                              {/* Previously:
                              <Box component="td" sx={{ p: 2, textAlign: 'right', fontWeight: 600 }}>
                                {formatCurrency(service.price > 0 ? service.price : (index === 0 ? rawTotalSubtotal * 0.6 : rawTotalSubtotal * 0.4 / (defaultServices.length - 1 || 1)))}
                              </Box>
                              */}
                              {(() => {
                                const itemPrice = service.price > 0 ? service.price : (index === 0 ? rawTotalSubtotal * 0.6 : rawTotalSubtotal * 0.4 / (defaultServices.length - 1 || 1));
                                const isRejected = ['REJECTED', 'CANCELLED'].includes(String(service.status?.statusCode || service.status || '').toUpperCase()) ||
                                  String(service.status?.statusCode || service.status || '').toUpperCase().includes('REJECT') ||
                                  String(service.status?.statusCode || service.status || '').toUpperCase().includes('CANCEL');
                                return (
                                  <Box
                                    component="td"
                                    title={isRejected ? 'Deducted from bill because service was rejected' : undefined}
                                    sx={{
                                      p: 2,
                                      textAlign: 'right',
                                      fontWeight: 600,
                                      color: isRejected ? '#dc2626' : 'inherit'
                                    }}
                                  >
                                    {isRejected ? `(- ${formatCurrency(itemPrice)})` : formatCurrency(itemPrice)}
                                  </Box>
                                );
                              })()}
                          </Box>
                        );
                      })
                    )}
                  </Box>
                </Box>
              </Box>

              {/* Additional Work & Services Sub-section */}
              {additionalServices.length > 0 && (
                <Box sx={{ borderTop: '1px solid #e2e8f0' }}>
                  <Box sx={{ p: 2, bgcolor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 1 }}>
                    <PlusCircle size={16} color="#0d9488" />
                    <Typography variant="subtitle2" fontWeight={700}>Additional Work & Services</Typography>
                  </Box>
                  <Box sx={{ overflowX: 'auto' }}>
                    <Box component="table" sx={{ width: '100%', minWidth: 780, borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                      <Box component="thead">
                        <Box component="tr" sx={{ bgcolor: 'rgba(18, 52, 59, 0.02)', borderBottom: '1px solid #e2e8f0' }}>
                          <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'left', color: 'text.secondary', minWidth: 160 }}>Service Description</Box>
                          <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'left', color: 'text.secondary', minWidth: 140 }}>Assigned User</Box>
                          <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'left', color: 'text.secondary', minWidth: 180 }}>Start & End Time</Box>
                          <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'right', color: 'text.secondary', width: 70 }}>Quantity</Box>
                          <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'center', color: 'text.secondary', width: 130 }}>Status</Box>
                          <Box component="th" sx={{ p: 2, fontWeight: 600, textAlign: 'right', color: 'text.secondary', width: 110 }}>Rate</Box>
                        </Box>
                      </Box>
                      <Box component="tbody">
                        {additionalServices.map((service, index) => {
                          const assignment = getServiceAssignment(service);
                          const assignedUser = assignment?.assignedUser;
                          return (
                            <Box component="tr" key={service.id || index} sx={{ borderBottom: index < additionalServices.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                              <Box component="td" sx={{ p: 2, fontWeight: 500 }}>
                                <Typography variant="body2" fontWeight={600} sx={{ color: '#1e293b' }}>
                                  {service.name}
                                </Typography>
                                {service.category && (
                                  <Typography variant="caption" color="text.secondary">
                                    {typeof service.category === 'string' ? service.category : service.category?.name}
                                  </Typography>
                                )}
                              </Box>
                              <Box component="td" sx={{ p: 2 }}>
                                {/* Previously: {(!isServiceWaterWash(service) && assignedUser) ? ( */}
                                {(assignedUser && (!isServiceWaterWash(service) || assignment?.startedAt || assignment?.completedAt || ['IN_PROGRESS', 'COMPLETED'].includes(service.status?.statusCode || service.status))) ? (
                                  <Box>
                                    <Typography variant="body2" fontWeight={600} sx={{ color: '#1e293b' }}>
                                      {assignedUser.fullName || '—'}
                                    </Typography>
                                    {assignedUser.employeeCode && (
                                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                                        {assignedUser.employeeCode}
                                      </Typography>
                                    )}
                                  </Box>
                                ) : (
                                  <Typography variant="body2" color="text.secondary">—</Typography>
                                )}
                              </Box>
                              <Box component="td" sx={{ p: 2 }}>
                                {(!assignment?.startedAt && !assignment?.completedAt) ? (
                                  <Typography variant="body2" color="text.secondary">—</Typography>
                                ) : (
                                  <Box sx={{ whiteSpace: 'nowrap' }}>
                                    <Typography variant="body2" sx={{ fontSize: '0.8125rem' }}>
                                      <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.75rem', fontWeight: 600, mr: 0.5 }}>Start:</Box>
                                      {assignment?.startedAt ? formatDateTime(assignment.startedAt) : '—'}
                                    </Typography>
                                    <Typography variant="body2" sx={{ fontSize: '0.8125rem', mt: 0.25 }}>
                                      <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.75rem', fontWeight: 600, mr: 0.5 }}>End:</Box>
                                      {assignment?.completedAt ? formatDateTime(assignment.completedAt) : '—'}
                                    </Typography>
                                  </Box>
                                )}
                              </Box>
                              <Box component="td" sx={{ p: 2, textAlign: 'right', color: 'text.secondary' }}>
                                x{service.quantity || 1}
                              </Box>
                              <Box component="td" sx={{ p: 2, textAlign: 'center' }}>
                                <StatusBadge status={service.status} />
                              </Box>
                              <Box
                                component="td"
                                title={(service.status === 'REJECTED' || String(service.status || '').toUpperCase().includes('REJECT')) ? 'Deducted from bill because service was rejected' : undefined}
                                sx={{
                                  p: 2,
                                  textAlign: 'right',
                                  fontWeight: 600,
                                  color: (service.status === 'REJECTED' || String(service.status || '').toUpperCase().includes('REJECT')) ? '#dc2626' : 'inherit'
                                }}
                              >
                                {(service.status === 'REJECTED' || String(service.status || '').toUpperCase().includes('REJECT'))
                                  ? `(- ${formatCurrency(service.price)})`
                                  : formatCurrency(service.price)}
                              </Box>
                            </Box>
                          );
                        })}
                      </Box>
                    </Box>
                  </Box>
                </Box>
              )}

              {/* Estimate Summary Integrated Box */}
              <Box sx={{ p: 2.5, bgcolor: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography variant="caption" fontWeight={800} sx={{ color: '#64748b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  ESTIMATE SUMMARY
                </Typography>

                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Base Subtotal</Typography>
                  <Typography variant="body2" fontWeight={700}>{formatCurrency(baseSubtotal)}</Typography>
                </Box>

                {approvedAdditionalTotal > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Additional Work</Typography>
                    <Typography variant="body2" fontWeight={700}>{formatCurrency(approvedAdditionalTotal)}</Typography>
                  </Box>
                )}

                {discountAmount > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">
                      Discount {authoritativeBilling.discountReason ? `(${authoritativeBilling.discountReason})` : ''}
                    </Typography>
                    <Typography variant="body2" fontWeight={700} color="success.main">-{formatCurrency(discountAmount)}</Typography>
                  </Box>
                )}

                {isAdmin && jobCard.pricingMeta?.priceMultiplier && Number(jobCard.pricingMeta.priceMultiplier) !== 1 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="caption" color="text.secondary">Admin Pricing Multiplier</Typography>
                    <Typography variant="caption" fontWeight={700} color="error.main">
                      {jobCard.pricingMeta.priceMultiplier}x ({jobCard.pricingMeta.appliedPricingSource || 'CATEGORY_RULE'})
                    </Typography>
                  </Box>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Tax ({taxRate}%)</Typography>
                  <Typography variant="body2" fontWeight={700}>{formatCurrency(totalTaxAmount)}</Typography>
                </Box>

                <Divider sx={{ my: 0.5, borderStyle: 'dashed' }} />

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ color: '#1e3a8a' }}>Grand Total</Typography>
                  <Typography variant="h6" fontWeight={900} sx={{ color: '#1e3a8a' }}>{formatCurrency(totalGrandTotal)}</Typography>
                </Box>
              </Box>
            </Card>

            {/* Complaints / Notes */}
            {noteItems.length > 0 && (
              <Card sx={{ borderRadius: 3 }}>
                <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Shield size={18} color="#0d9488" />
                  <Typography variant="subtitle1" fontWeight={700}>Additional Notes & Complaints</Typography>
                </Box>
                <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {noteItems.map((item) => (
                    <Box key={item.label}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                        {item.label}
                      </Typography>
                      <Typography variant="body2" color="text.primary">
                        {item.value}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Card>)}
            {/* Additional Work Messages & Voice Notes */}
            {Array.isArray(jobCard?.approvals) && jobCard.approvals.some((a) => a.approvalType === 'ADDITIONAL_WORK' && (a.mechanicExplanation || a.voiceNoteUrl || (a.services && a.services.length > 0))) && (
              <Card sx={{ borderRadius: 3 }}>
                <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Mic size={18} color="#0d9488" />
                  <Typography variant="subtitle1" fontWeight={700}>Additional Work Messages & Voice Notes</Typography>
                </Box>
                <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                  {jobCard.approvals.filter((a) => a.approvalType === 'ADDITIONAL_WORK' && (a.mechanicExplanation || a.voiceNoteUrl || (a.services && a.services.length > 0))).map((approval, idx) => {
                    const approvalStatus = approval.statusCode || approval.customerResponse || approval.status || 'PENDING';
                    const normalizedApprovalCode = String(approval.statusCode || approval.status || 'PENDING').toUpperCase();
                    const canAdminRespond = canRespondApprovals && !isJobDelivered && !approval.respondedAt && normalizedApprovalCode === 'PENDING';
                    const approvalServices = (approval.services && approval.services.length > 0)
                      ? approval.services
                      : (jobCard.services || []).filter((s) => s.isAdditional && (s.jobCardApprovalId === approval.id || s.approvalId === approval.id || s.approval_id === approval.id));

                    const approvalKey = approval.id || `approval-${idx}`;
                    const isExpanded = expandedApprovalIds[approvalKey] ?? (idx === 0);

                    const toggleExpand = () => {
                      setExpandedApprovalIds(prev => ({ ...prev, [approvalKey]: !isExpanded }));
                    };

                    return (
                      <Box key={approvalKey} sx={{ border: '1px solid #e2e8f0', borderRadius: 2, bgcolor: '#f8fafc', overflow: 'hidden' }}>
                        {/* Clickable Header Bar */}
                        <Box
                          onClick={toggleExpand}
                          sx={{
                            p: 2,
                            display: 'flex',
                            justify: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 1,
                            cursor: 'pointer',
                            userSelect: 'none',
                            bgcolor: isExpanded ? '#ffffff' : '#f8fafc',
                            borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none',
                            '&:hover': { bgcolor: '#f1f5f9' },
                            transition: 'all 0.15s ease-in-out'
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <Box sx={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              bgcolor: isExpanded ? '#0d9488' : '#e2e8f0',
                              color: isExpanded ? '#ffffff' : '#475569',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              transition: 'all 0.2s ease-in-out'
                            }}>
                              {isExpanded ? <Minus size={16} /> : <Plus size={16} />}
                            </Box>
                            <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              {approval.approvalCode ? `Approval Request: ${approval.approvalCode}` : `Additional Work Request #${idx + 1}`}
                            </Typography>
                            <StatusBadge status={approvalStatus} />
                          </Box>

                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                            {canAdminRespond && (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} onClick={(e) => e.stopPropagation()}>
                                <Button
                                  type="button"
                                  variant="success"
                                  size="sm"
                                  onClick={() => setApprovalActionModal({
                                    isOpen: true,
                                    approval,
                                    decision: 'APPROVED',
                                    services: approvalServices
                                  })}
                                >
                                  Approve
                                </Button>
                                <Button
                                  type="button"
                                  variant="danger"
                                  size="sm"
                                  onClick={() => setApprovalActionModal({
                                    isOpen: true,
                                    approval,
                                    decision: 'REJECTED',
                                    services: approvalServices
                                  })}
                                >
                                  Reject
                                </Button>
                              </Box>
                            )}
                            {approval.createdAt && (
                              <Typography variant="caption" color="text.secondary">
                                {formatDateTime(approval.createdAt)}
                              </Typography>
                            )}
                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); toggleExpand(); }} sx={{ color: '#64748b' }}>
                              {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </IconButton>
                          </Box>
                        </Box>

                        {/* Expandable Content (Services, Text Message, Voice Note) */}
                        {isExpanded && (
                          <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5, bgcolor: '#f8fafc' }}>
                            {/* Additional Work Name & Accept/Reject Status */}
                            {approvalServices && approvalServices.length > 0 && (
                              <Box sx={{ p: 1.5, bgcolor: '#ffffff', borderRadius: 1.5, border: '1px solid #e2e8f0' }}>
                                <Typography variant="caption" sx={{ fontWeight: 800, color: '#64748b', textTransform: 'uppercase', display: 'block', mb: 1 }}>
                                  Requested Additional Services
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                  {approvalServices.map((srv, sIdx) => (
                                    <Box key={sIdx} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <Typography variant="body2" fontWeight={600} sx={{ color: '#0f172a' }}>
                                        {srv.serviceName || srv.name}
                                      </Typography>
                                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                        {srv.price > 0 && (() => {
                                          const isSrvRejected = ['REJECTED', 'CANCELLED'].includes(String(srv.statusCode || srv.status || approvalStatus || '').toUpperCase());
                                          return (
                                            <Typography
                                              variant="body2"
                                              fontWeight={700}
                                              title={isSrvRejected ? 'Deducted from bill because service was rejected' : undefined}
                                              sx={{ color: isSrvRejected ? '#dc2626' : '#334155' }}
                                            >
                                              {isSrvRejected ? `(- ${formatCurrency(srv.price)})` : formatCurrency(srv.price)}
                                            </Typography>
                                          );
                                        })()}
                                        <StatusBadge status={srv.statusCode || srv.status || approvalStatus} />
                                      </Box>
                                    </Box>
                                  ))}
                                </Box>
                              </Box>
                            )}

                            {approval.mechanicExplanation && (
                              <Box>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>
                                  Explanation / Message
                                </Typography>
                                <Typography variant="body2" sx={{ color: '#1e293b', bgcolor: '#ffffff', p: 1.5, borderRadius: 1, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>
                                  {approval.mechanicExplanation}
                                </Typography>
                              </Box>
                            )}

                            {approval.voiceNoteUrl && (
                              <Box sx={{ p: 2, bgcolor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
                                <Typography variant="caption" sx={{ fontWeight: 800, color: '#047857', display: 'flex', alignItems: 'center', gap: 1 }}>
                                  <Mic size={16} /> Recorded Voice Note Audio:
                                </Typography>
                                <audio controls src={approval.voiceNoteUrl} style={{ width: '100%', height: 40 }} />
                              </Box>
                            )}

                            {approval.customerResponse && (
                              <Box>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>
                                  Approval Response / Comments
                                </Typography>
                                <Typography variant="body2" sx={{ color: '#1e293b', bgcolor: '#ffffff', p: 1.5, borderRadius: 1, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>
                                  {approval.customerResponse}
                                </Typography>
                              </Box>
                            )}
                          </Box>
                        )}
                      </Box>
                    );
                  })}
                </Box>
              </Card>
            )}

          </Box>
        </Grid>

        {/* Right Column: Invoice stats */}
        <Grid item xs={12} lg={4}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, position: 'sticky', top: 80 }}>

            {/* JOB PROGRESS Timeline Card */}
            <Card sx={{ borderRadius: 3, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', p: 3, bgcolor: '#ffffff' }}>
              <Box
                onClick={() => setIsJobProgressOpen(prev => !prev)}
                sx={{
                  pb: isJobProgressOpen ? 2 : 0,
                  mb: isJobProgressOpen ? 2.5 : 0,
                  borderBottom: isJobProgressOpen ? '1px solid #f1f5f9' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <MapPin size={16} color="#ef4444" />
                  <Typography variant="caption" fontWeight={800} sx={{ color: '#64748b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    JOB PROGRESS
                  </Typography>
                </Box>
                <Box sx={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  bgcolor: isJobProgressOpen ? '#0d9488' : '#e2e8f0',
                  color: isJobProgressOpen ? '#ffffff' : '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all 0.2s ease-in-out'
                }}>
                  {isJobProgressOpen ? <Minus size={16} /> : <Plus size={16} />}
                </Box>
              </Box>

              {isJobProgressOpen && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0, position: 'relative' }}>
                  {timelineSteps.map((step, index) => {
                    const isLast = index === timelineSteps.length - 1;

                    return (
                      <Box key={step.id || index} sx={{ display: 'flex', gap: 2, position: 'relative', pb: isLast ? 0 : 2.5 }}>
                        {/* Connecting Vertical Line */}
                        {!isLast && (
                          <Box
                            sx={{
                              position: 'absolute',
                              left: 10,
                              top: 22,
                              bottom: 0,
                              width: 2,
                              bgcolor: step.state === 'completed' ? '#a7f3d0' : '#e2e8f0',
                              zIndex: 0
                            }}
                          />
                        )}

                        {/* Icon Circle */}
                        <Box
                          sx={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1,
                            bgcolor: '#ffffff',
                            border: step.state === 'completed'
                              ? '2px solid #10b981'
                              : step.state === 'active'
                                ? '2px solid #2563eb'
                                : step.state === 'in_progress'
                                  ? '2px solid #d97706'
                                  : '2px solid #cbd5e1',
                            boxShadow: step.state === 'active'
                              ? '0 0 0 3px rgba(37, 99, 235, 0.15)'
                              : step.state === 'in_progress'
                                ? '0 0 0 3px rgba(217, 119, 6, 0.15)'
                                : 'none',
                            flexShrink: 0,
                            mt: 0.25
                          }}
                        >
                          <Box
                            sx={{
                              width: (step.state === 'active' || step.state === 'in_progress') ? 10 : 8,
                              height: (step.state === 'active' || step.state === 'in_progress') ? 10 : 8,
                              borderRadius: '50%',
                              bgcolor: step.state === 'completed'
                                ? '#10b981'
                                : step.state === 'active'
                                  ? '#2563eb'
                                  : step.state === 'in_progress'
                                    ? '#d97706'
                                    : '#cbd5e1'
                            }}
                          />
                        </Box>

                        {/* Content */}
                        <Box sx={{ flex: 1 }}>
                          <Typography
                            variant="body2"
                            fontWeight={700}
                            sx={{
                              color: step.state === 'completed' || step.state === 'active' || step.state === 'in_progress' ? '#0f172a' : '#64748b',
                              lineHeight: 1.2
                            }}
                          >
                            {step.title}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              color: step.state === 'in_progress' ? '#d97706' : '#64748b',
                              display: 'block',
                              mt: 0.3,
                              fontWeight: step.state === 'in_progress' ? 600 : 500,
                              fontSize: '0.78rem'
                            }}
                          >
                            {step.subtitle}
                          </Typography>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </Card>

            {/* TIME TRACKER Card */}
            <Card sx={{ borderRadius: 3, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', p: 3, bgcolor: '#ffffff' }}>
              <Box
                onClick={() => setIsTimeTrackerOpen(prev => !prev)}
                sx={{
                  pb: isTimeTrackerOpen ? 2 : 0,
                  mb: isTimeTrackerOpen ? 2.5 : 0,
                  borderBottom: isTimeTrackerOpen ? '1px solid #f1f5f9' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Clock size={16} color="#64748b" />
                  <Typography variant="caption" fontWeight={800} sx={{ color: '#64748b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    TIME TRACKER
                  </Typography>
                </Box>
                <Box sx={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  bgcolor: isTimeTrackerOpen ? '#0d9488' : '#e2e8f0',
                  color: isTimeTrackerOpen ? '#ffffff' : '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all 0.2s ease-in-out'
                }}>
                  {isTimeTrackerOpen ? <Minus size={16} /> : <Plus size={16} />}
                </Box>
              </Box>

              {isTimeTrackerOpen && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                    <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Time at gate</Typography>
                    <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{gateTimeFormatted}</Typography>
                  </Box>

                  {hasMechanicalWork && (
                    <>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Mech assigned</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{mechAssignedAt ? formatTrackerDateTime(mechAssignedAt) : '—'}</Typography>
                      </Box>

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Mech started</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{mechStartFormatted}</Typography>
                      </Box>

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Time in mech (elapsed)</Typography>
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#d97706', fontFamily: 'monospace, sans-serif' }}>{timeInMechFormatted}</Typography>
                          {mechCompAt && <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>ended {formatTrackerDateTime(mechCompAt)}</Typography>}
                        </Box>
                      </Box>
                    </>
                  )}

                  {hasBodyshopWork && (
                    <>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Body Shop assigned</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{bodyshopAssignedAt ? formatTrackerDateTime(bodyshopAssignedAt) : '—'}</Typography>
                      </Box>

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Body Shop started</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{bodyshopStartFormatted}</Typography>
                      </Box>

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Time in Body Shop (elapsed)</Typography>
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#d97706', fontFamily: 'monospace, sans-serif' }}>{timeInBodyshopFormatted}</Typography>
                          {bodyshopCompAt && <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>ended {formatTrackerDateTime(bodyshopCompAt)}</Typography>}
                        </Box>
                      </Box>
                    </>
                  )}

                  {hasWaterWashWork && (
                    <>
                      {trackerWaterWashAssignments.length > 0 && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                          <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Water Wash assigned</Typography>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{waterWashAssignedAt ? formatTrackerDateTime(waterWashAssignedAt) : '—'}</Typography>
                        </Box>
                      )}

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Water Wash started</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#0f172a', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{waterWashStartFormatted}</Typography>
                      </Box>

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                        <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Time in Water Wash (elapsed)</Typography>
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#d97706', fontFamily: 'monospace, sans-serif' }}>{timeInWaterWashFormatted}</Typography>
                          {waterWashCompAt && <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>ended {formatTrackerDateTime(waterWashCompAt)}</Typography>}
                        </Box>
                      </Box>
                    </>
                  )}

                  {addlAssignments.length > 0 && (
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                      <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Additional work elapsed</Typography>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#d97706', fontFamily: 'monospace, sans-serif' }}>{timeInAddlFormatted}</Typography>
                        {addlStartAt && <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>from {formatTrackerDateTime(addlStartAt)}</Typography>}
                      </Box>
                    </Box>
                  )}

                  {addlApprovals.length > 0 && (
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pb: 1, borderBottom: '1px solid #f8fafc' }}>
                      <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Customer approval wait</Typography>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#d97706', fontFamily: 'monospace, sans-serif' }}>{timeAwaitingCustomerFormatted}</Typography>
                        {addlApprovals.map(({ approval }, index) => (
                          <Typography key={approval.id || index} variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>
                            {formatTrackerDateTime(approval.sentAt || approval.createdAt)} to {approval.respondedAt ? formatTrackerDateTime(approval.respondedAt) : 'Awaiting response'}
                          </Typography>
                        ))}
                      </Box>
                    </Box>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
                    <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500 }}>Promised delivery</Typography>
                    <Typography variant="body2" fontWeight={700} sx={{ color: '#2563eb', fontFamily: 'monospace, sans-serif', textAlign: 'right' }}>{promisedDeliveryFormatted}</Typography>
                  </Box>

                  {/* Bottom Highlight Pill */}
                  <Box
                    sx={{
                      p: 1.5,
                      bgcolor: remainingPill.bg,
                      borderRadius: 2,
                      border: `1px solid ${remainingPill.border}`,
                      textAlign: 'center',
                      mt: 0.5
                    }}
                  >
                    <Typography variant="body2" fontWeight={600} sx={{ color: remainingPill.color, fontSize: '0.85rem' }}>
                      {remainingPill.text}
                    </Typography>
                  </Box>
                </Box>
              )}
            </Card>

            {/* Vehicle Photos Gallery Card */}
            <Card sx={{ borderRadius: 3, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', p: 3, bgcolor: '#ffffff' }}>
              <Box
                onClick={() => setIsInspectionPhotosOpen(prev => !prev)}
                sx={{
                  pb: isInspectionPhotosOpen ? 1.5 : 0,
                  mb: isInspectionPhotosOpen ? 2.5 : 0,
                  borderBottom: isInspectionPhotosOpen ? '1px solid #f1f5f9' : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1,
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <ImageIcon size={18} color="#2563eb" />
                    <Typography variant="subtitle1" fontWeight={700}>Vehicle Inspection & Photos</Typography>
                  </Box>
                  <Box sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    bgcolor: isInspectionPhotosOpen ? '#0d9488' : '#e2e8f0',
                    color: isInspectionPhotosOpen ? '#ffffff' : '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    transition: 'all 0.2s ease-in-out'
                  }}>
                    {isInspectionPhotosOpen ? <Minus size={16} /> : <Plus size={16} />}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Chip label={`${vehiclePhotos.length} Photo${vehiclePhotos.length === 1 ? '' : 's'}`} size="small" sx={{ fontWeight: 700, bgcolor: vehiclePhotos.length > 0 ? '#eff6ff' : '#f1f5f9', color: vehiclePhotos.length > 0 ? '#2563eb' : '#64748b', fontSize: '0.75rem' }} />
                  {vehiclePhotos.length > 0 && isInspectionPhotosOpen && (
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b' }}>
                      Click photo for full screen
                    </Typography>
                  )}
                </Box>
              </Box>

              {isInspectionPhotosOpen && (
                vehiclePhotos.length === 0 ? (
                  <Box sx={{ border: '1px dashed #cbd5e1', borderRadius: 2, p: 3, textAlign: 'center', bgcolor: '#f8fafc' }}>
                    <ImageIcon size={32} color="#94a3b8" style={{ marginBottom: 8 }} />
                    <Typography variant="body2" fontWeight={600} sx={{ color: '#475569' }}>
                      No Vehicle Photos Uploaded
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      Inspection photos uploaded during Advisor job card creation will appear here.
                    </Typography>
                  </Box>
                ) : (
                  <>
                    {/* Main Photo Preview Box */}
                    <Box sx={{ position: 'relative', borderRadius: 2, overflow: 'hidden', bgcolor: '#0f172a', height: { xs: 200, sm: 240 }, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Box
                        component="img"
                        src={vehiclePhotos[activePhotoIdx]?.url}
                        alt={vehiclePhotos[activePhotoIdx]?.category || 'Vehicle Photo'}
                        onClick={() => setIsPhotoLightboxOpen(true)}
                        sx={{ width: '100%', height: '100%', objectFit: 'contain', cursor: 'zoom-in' }}
                      />

                      {/* Left Carousel Arrow */}
                      {vehiclePhotos.length > 1 && (
                        <IconButton
                          onClick={(e) => { e.stopPropagation(); setActivePhotoIdx((prev) => (prev - 1 + vehiclePhotos.length) % vehiclePhotos.length); }}
                          sx={{ position: 'absolute', left: 8, bgcolor: 'rgba(255,255,255,0.85)', '&:hover': { bgcolor: '#ffffff' }, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                          size="small"
                        >
                          <ChevronLeft size={18} color="#0f172a" />
                        </IconButton>
                      )}

                      {/* Right Carousel Arrow */}
                      {vehiclePhotos.length > 1 && (
                        <IconButton
                          onClick={(e) => { e.stopPropagation(); setActivePhotoIdx((prev) => (prev + 1) % vehiclePhotos.length); }}
                          sx={{ position: 'absolute', right: 8, bgcolor: 'rgba(255,255,255,0.85)', '&:hover': { bgcolor: '#ffffff' }, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                          size="small"
                        >
                          <ChevronRight size={18} color="#0f172a" />
                        </IconButton>
                      )}

                      {/* Bottom Category Label */}
                      {vehiclePhotos[activePhotoIdx]?.category && (
                        <Chip
                          label={vehiclePhotos[activePhotoIdx].category}
                          size="small"
                          sx={{ position: 'absolute', bottom: 8, left: 8, bgcolor: 'rgba(15, 23, 42, 0.75)', color: '#ffffff', fontWeight: 600, fontSize: '0.7rem', backdropFilter: 'blur(4px)' }}
                        />
                      )}
                    </Box>

                    {/* Thumbnails Row */}
                    {vehiclePhotos.length > 1 && (
                      <Box sx={{ display: 'flex', gap: 1, mt: 1.5, overflowX: 'auto', pb: 0.5 }}>
                        {vehiclePhotos.map((photo, idx) => (
                          <Box
                            key={photo.id || idx}
                            onClick={() => setActivePhotoIdx(idx)}
                            sx={{
                              width: 60,
                              height: 48,
                              borderRadius: 1.5,
                              overflow: 'hidden',
                              cursor: 'pointer',
                              border: activePhotoIdx === idx ? '2px solid #2563eb' : '2px solid transparent',
                              opacity: activePhotoIdx === idx ? 1 : 0.65,
                              transition: 'all 0.15s ease',
                              flexShrink: 0,
                              bgcolor: '#0f172a'
                            }}
                          >
                            <Box
                              component="img"
                              src={photo.url}
                              alt={photo.category || `Thumbnail ${idx + 1}`}
                              sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </Box>
                        ))}
                      </Box>
                    )}
                  </>
                )
              )}
            </Card>

            {/* Fullscreen Modal Lightbox */}
            {isPhotoLightboxOpen && vehiclePhotos.length > 0 && (
              <Modal
                show={isPhotoLightboxOpen}
                onHide={() => setIsPhotoLightboxOpen(false)}
                title=""
                size="lg"
              >
                <Box sx={{ position: 'relative', width: '100%', minHeight: '75vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: '#0f172a', borderRadius: 2, p: 2 }}>
                  {/* Close X Button */}
                  <IconButton
                    onClick={() => setIsPhotoLightboxOpen(false)}
                    sx={{ position: 'absolute', top: 12, right: 12, color: '#ffffff', bgcolor: 'rgba(255,255,255,0.15)', '&:hover': { bgcolor: 'rgba(255,255,255,0.3)' }, zIndex: 10 }}
                  >
                    <X size={20} />
                  </IconButton>

                  {/* Main Fullscreen Image */}
                  <Box sx={{ width: '100%', height: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Box
                      component="img"
                      src={vehiclePhotos[activePhotoIdx]?.url}
                      alt={vehiclePhotos[activePhotoIdx]?.category || 'Vehicle Photo Fullscreen'}
                      sx={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain', borderRadius: 1.5 }}
                    />
                  </Box>

                  {/* Navigation Arrows */}
                  {vehiclePhotos.length > 1 && (
                    <IconButton
                      onClick={() => setActivePhotoIdx((prev) => (prev - 1 + vehiclePhotos.length) % vehiclePhotos.length)}
                      sx={{ position: 'absolute', left: 16, top: '45%', color: '#ffffff', bgcolor: 'rgba(255,255,255,0.15)', '&:hover': { bgcolor: 'rgba(255,255,255,0.3)' } }}
                    >
                      <ChevronLeft size={28} />
                    </IconButton>
                  )}

                  {vehiclePhotos.length > 1 && (
                    <IconButton
                      onClick={() => setActivePhotoIdx((prev) => (prev + 1) % vehiclePhotos.length)}
                      sx={{ position: 'absolute', right: 16, top: '45%', color: '#ffffff', bgcolor: 'rgba(255,255,255,0.15)', '&:hover': { bgcolor: 'rgba(255,255,255,0.3)' } }}
                    >
                      <ChevronRight size={28} />
                    </IconButton>
                  )}

                  {/* Category Badge & Index */}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2 }}>
                    <Typography variant="body2" sx={{ color: '#94a3b8', fontWeight: 600 }}>
                      {activePhotoIdx + 1} of {vehiclePhotos.length}
                    </Typography>
                    {vehiclePhotos[activePhotoIdx]?.category && (
                      <Chip label={vehiclePhotos[activePhotoIdx].category} size="small" sx={{ bgcolor: '#2563eb', color: '#ffffff', fontWeight: 700 }} />
                    )}
                  </Box>

                  {/* Thumbnails Strip in Lightbox */}
                  {vehiclePhotos.length > 1 && (
                    <Box sx={{ display: 'flex', gap: 1.5, mt: 2, overflowX: 'auto', maxWidth: '90%', pb: 1 }}>
                      {vehiclePhotos.map((photo, idx) => (
                        <Box
                          key={photo.id || idx}
                          onClick={() => setActivePhotoIdx(idx)}
                          sx={{
                            width: 64,
                            height: 52,
                            borderRadius: 1.5,
                            overflow: 'hidden',
                            cursor: 'pointer',
                            border: activePhotoIdx === idx ? '2px solid #2563eb' : '2px solid transparent',
                            opacity: activePhotoIdx === idx ? 1 : 0.5,
                            flexShrink: 0
                          }}
                        >
                          <Box component="img" src={photo.url} alt={`Thumb ${idx}`} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>
              </Modal>
            )}

          </Box>
        </Grid>
      </Grid>

      <Modal
        show={postponeModal.isOpen}
        onHide={() => setPostponeModal({ isOpen: false, item: null })}
        title="Postpone Service"
        confirmLabel="Confirm Postpone"
        onConfirm={() => {
          if (!postponeReason.trim()) {
            toastError("Reason is required to postpone a service");
            return;
          }
          postponeMutation.mutate({
            serviceId: postponeModal.item?.jobCardServiceId || postponeModal.item?.serviceId,
            payload: { reason: postponeReason }
          });
        }}
        isConfirming={postponeMutation.isPending}
      >
        <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Postponing this service will release the currently assigned bay. Please provide a reason for the delay.
          </Typography>
          <TextField
            label="Reason for postponement"
            multiline
            rows={3}
            fullWidth
            value={postponeReason}
            onChange={(e) => setPostponeReason(e.target.value)}
            placeholder="e.g. Waiting for spare parts..."
            required
          />
        </Box>
      </Modal>

      <Modal
        show={resumeModal.isOpen}
        onHide={() => setResumeModal({ isOpen: false, item: null })}
        title="Resume Service"
        confirmLabel="Confirm Resume"
        onConfirm={() => {
          if (!selectedMechanic || !selectedBay) {
            toastError("Please select a mechanic and a bay");
            return;
          }
          const selectedMechanicObj = mechanics.find((m) => String(m.id) === String(selectedMechanic));
          const isSameAssigned = String(resumeModal.item?.assignedUserId || resumeModal.item?.assignedUser?.id || '') === String(selectedMechanic);
          const selectedMeta = getMechanicWorkloadMeta(selectedMechanicObj, { allowCurrent: isSameAssigned });
          if (selectedMeta.isFull) {
            toastError(
              `${selectedMechanicObj?.fullName || 'Selected mechanic'} has reached the maximum limit of ${selectedMeta.maxLimit} active vehicles (${selectedMeta.activeCount}/${selectedMeta.maxLimit}).`
            );
            return;
          }
          resumeMutation.mutate({
            serviceId: resumeModal.item?.jobCardServiceId || resumeModal.item?.serviceId,
            payload: { bayId: Number(selectedBay), mechanicId: Number(selectedMechanic) }
          });
        }}
        isConfirming={resumeMutation.isPending}
      >
        <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Typography variant="body2" color="text.secondary">
            Resuming this service will reassign it and lock the bay.
          </Typography>

          <MechanicAutocomplete
            mechanics={mechanics}
            value={selectedMechanic}
            onChange={(val) => setSelectedMechanic(val)}
            loading={isMechanicsLoading}
            label="Mechanic"
            placeholder="Search mechanic by name, code, or mobile..."
            allowCurrentIds={[resumeModal.item?.assignedUserId || resumeModal.item?.assignedUser?.id].filter(Boolean)}
          />

          <FormControl fullWidth size="small" variant="outlined">
            <InputLabel>Bay</InputLabel>
            <Select
              value={selectedBay}
              label="Bay"
              onChange={(e) => setSelectedBay(e.target.value)}
              sx={{ borderRadius: 2 }}
              MenuProps={{
                PaperProps: {
                  sx: {
                    maxHeight: 240,
                  },
                },
              }}
            >
              {isBaysLoading && <MenuItem disabled value="">Loading bays...</MenuItem>}
              {!isBaysLoading && bays.length === 0 && <MenuItem disabled value="">No active bays found</MenuItem>}
              {bays.map((bay) => {
                const isBusy = bay.availability === 'BUSY';
                const statusText = bay.availabilityLabel || (isBusy ? 'Busy' : 'Available');
                return (
                  <MenuItem key={bay.id} value={bay.id} disabled={isBusy}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 2 }}>
                      <Typography sx={{ fontSize: '0.875rem', fontWeight: 500 }}>
                        {bay.bayName || bay.bayCode}
                      </Typography>
                      <Chip
                        size="small"
                        label={statusText}
                        sx={{
                          height: 20, fontSize: '0.68rem', fontWeight: 700,
                          bgcolor: isBusy ? '#FEF3C7' : '#DCFCE7',
                          color: isBusy ? '#B45309' : '#15803D',
                          border: '1px solid',
                          borderColor: isBusy ? '#FCD34D' : '#86EFAC'
                        }}
                      />
                    </Box>
                  </MenuItem>
                );
              })}
            </Select>
          </FormControl>
        </Box>
      </Modal>

      {jobCard?.id && (
        <>
          <Box sx={{ position: 'fixed', bottom: 28, right: 28, zIndex: 1000 }}>
            <Tooltip title="WhatsApp Chat" placement="left" arrow>
              <Badge
                badgeContent={chatUnreadCount}
                color="error"
                overlap="circular"
                max={99}
                sx={{
                  '& .MuiBadge-badge': {
                    bgcolor: '#ef4444',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    boxShadow: '0 0 10px rgba(239, 68, 68, 0.8)',
                    animation: chatUnreadCount > 0 ? 'pulseFab 1.5s infinite' : 'none',
                    '@keyframes pulseFab': {
                      '0%': { transform: 'scale(0.95)' },
                      '50%': { transform: 'scale(1.18)' },
                      '100%': { transform: 'scale(0.95)' }
                    }
                  }
                }}
              >
                <Box
                  component="button"
                  type="button"
                  onClick={() => setIsChatOpen(true)}
                  aria-label="WhatsApp Chat"
                  sx={{
                    width: 58,
                    height: 58,
                    borderRadius: '50%',
                    bgcolor: '#25D366',
                    p: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: 'none',
                    boxShadow: '0 8px 24px rgba(37, 211, 102, 0.45)',
                    cursor: 'pointer',
                    transition: 'all 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                    '&:hover': {
                      bgcolor: '#1ebc59',
                      transform: 'scale(1.1) translateY(-2px)',
                      boxShadow: '0 12px 28px rgba(37, 211, 102, 0.6)'
                    },
                    '&:active': {
                      transform: 'scale(0.96)'
                    }
                  }}
                >
                  <svg width="38" height="38" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M24 4C12.954 4 4 12.954 4 24c0 3.842 1.083 7.433 2.96 10.485L4 44l9.764-2.887A19.92 19.92 0 0024 44c11.046 0 20-8.954 20-20S35.046 4 24 4z"
                      fill="#FFFFFF"
                    />
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M33.47 28.53c-.5-.25-2.95-1.45-3.41-1.62-.46-.17-.79-.25-1.12.25-.33.5-1.29 1.62-1.58 1.95-.29.33-.58.37-1.08.12-.5-.25-2.11-.78-4.01-2.48-1.48-1.32-2.48-2.95-2.77-3.45-.29-.5-.03-.77.22-1.02.22-.22.5-.58.75-.87.25-.29.33-.5.5-.83.17-.33.08-.62-.04-.87-.12-.25-1.12-2.71-1.54-3.71-.41-.97-.82-.84-1.12-.86l-.96-.02c-.33 0-.87.12-1.33.62-.46.5-1.75 1.71-1.75 4.17 0 2.46 1.79 4.83 2.04 5.17.25.33 3.52 5.37 8.52 7.54 1.19.52 2.12.83 2.85 1.06 1.2.38 2.29.33 3.15.2 0.96-.14 2.95-1.21 3.37-2.37.42-1.17.42-2.17.29-2.37-.12-.21-.46-.33-.96-.58z"
                      fill="#25D366"
                    />
                  </svg>
                </Box>
              </Badge>
            </Tooltip>
          </Box>

          <CustomerWhatsAppChatModal
            isOpen={isChatOpen}
            onClose={() => {
              setIsChatOpen(false);
              setChatUnreadCount(0);
            }}
            jobCardId={jobCard.id}
            customerName={jobCard.customer?.fullName || jobCard.ownerName || 'Customer'}
            customerMobile={jobCard.customer?.mobileNo || jobCard.ownerMobile || jobCard.mobile || ''}
            vehicleNo={jobCard.vehicle?.registrationNo || jobCard.vehicleNumber || ''}
            jobCardNo={jobCard.jobCardNo || jobCard.id}
          />
        </>
      )}

      <AdminApprovalActionModal
        isOpen={approvalActionModal.isOpen}
        onClose={() => setApprovalActionModal({ isOpen: false, approval: null, decision: 'APPROVED', services: [] })}
        approval={approvalActionModal.approval}
        decision={approvalActionModal.decision}
        services={approvalActionModal.services}
        isSubmitting={approvalDecisionMutation.isPending}
        onConfirm={(comments) => {
          if (!approvalActionModal.approval?.id) return;
          approvalDecisionMutation.mutate({
            approvalId: approvalActionModal.approval.id,
            decision: approvalActionModal.decision,
            comments
          });
        }}
      />

    </Box>
  );
}
