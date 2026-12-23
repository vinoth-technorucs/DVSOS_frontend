import { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import {
  Box,
  Card,
  IconButton,
  Menu,
  MenuItem,
  Modal,
  Typography,
  TextField,
  Grid,
  Select,
  Tabs,
  Tab,
  Chip,
  Tooltip,
  FormControl,
  InputLabel,
  CircularProgress
} from '@mui/material';
import DataTable from '../../components/common/DataTable';
import DateFilter from '../../components/common/DateFilter';
import { Plus, LogIn, Eye, LogOut, MoreVertical, UserPlus } from 'lucide-react';
import StatusBadge from '../../components/common/StatusBadge';
import Button from '../../components/common/Button';
import SearchBar from '../../components/common/SearchBar';
import PageHeader from '../../components/shared/PageHeader';
import VehicleNumberPlate from '../../components/common/VehicleNumberPlate';
import { useDebounce } from '../../hooks/useDebounce';
import { toastSuccess, toastError } from '../../notifications/toast';
import { gateEntryApi } from '../../api/gateEntryApi';
import { usePermissions } from '../../hooks/usePermissions';
import useAuthStore from '../../store/useAuthStore';
import { socket } from '../../socket/socket';

const ASSIGN_ADVISOR_ROLES = new Set([
  'admin',
  'super-admin',
  'super_admin',
  'managing-director',
  'managing_director',
  'md',
  'manager',
  'floor-supervisor',
  'floor_supervisor',
  'floor',
  'mechanical-supervisor',
  'mechanical_supervisor',
  'body-shop-supervisor',
  'body_shop_supervisor',
  'bodyshop-supervisor',
  'bodyshop_supervisor'
]);

export default function GateEntryList({ onAddClick, onViewClick, onEntryClick }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const { canRead, canCreate, canUpdate } = usePermissions();
  const canReadGateEntry = canRead('/gate-entry');
  const canCreateGateEntry = canCreate('/gate-entry');
  const canUpdateGateEntry = canUpdate('/gate-entry');

  const roleSlug = String(user?.role?.slug || user?.roleSlug || '').trim().toLowerCase();
  const isAdvisor = ['crm-team', 'crm_team', 'advisor', 'service-advisor', 'service_advisor'].includes(roleSlug);
  const canAssignAdvisor = canUpdateGateEntry && ASSIGN_ADVISOR_ROLES.has(roleSlug);
  const [scope, setScope] = useState(location.state?.scope || (isAdvisor ? 'my' : 'all'));
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [serviceTypeFilter, setServiceTypeFilter] = useState('');
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [total, setTotal] = useState(0);

  const [showExitModal, setShowExitModal] = useState(false);
  const [exitVehicle, setExitVehicle] = useState(null);
  const [exitDate, setExitDate] = useState(new Date().toISOString().split('T')[0]);
  const [exitTime, setExitTime] = useState(new Date().toTimeString().split(' ')[0].slice(0, 5));
  const [exitRemarks, setExitRemarks] = useState('');
  const [submittingExit, setSubmittingExit] = useState(false);

  const [anchorEl, setAnchorEl] = useState(null);
  const [selectedEntry, setSelectedEntry] = useState(null);

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null);
  const [advisorsList, setAdvisorsList] = useState([]);
  const [loadingAdvisors, setLoadingAdvisors] = useState(false);
  const [selectedAdvisorId, setSelectedAdvisorId] = useState('');
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const openAssignModal = async (row) => {
    setAssignTarget(row);
    setSelectedAdvisorId(row.assignedAdvisor?.id ? String(row.assignedAdvisor.id) : '');
    setShowAssignModal(true);
    try {
      setLoadingAdvisors(true);
      const res = await gateEntryApi.listAdvisors({ locationId: row.locationId });
      setAdvisorsList(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toastError(err?.message || 'Failed to load advisors');
      setAdvisorsList([]);
    } finally {
      setLoadingAdvisors(false);
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignTarget || !selectedAdvisorId) return;
    try {
      setSubmittingAssign(true);
      await gateEntryApi.assignAdvisor(assignTarget.id, {
        advisorId: Number(selectedAdvisorId)
      });
      toastSuccess(`Advisor assigned for ${assignTarget.vehicleNumber}`);
      setShowAssignModal(false);
      setAssignTarget(null);
      fetchEntries();
    } catch (err) {
      toastError(err?.message || 'Failed to assign advisor');
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleMenuClick = (event, row) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
    setSelectedEntry(row);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedEntry(null);
  };

  const handleExitSubmit = async (e) => {
    e.preventDefault();
    if (!exitVehicle) return;
    try {
      setSubmittingExit(true);
      await gateEntryApi.submitExit(exitVehicle.id, {
        remarks: exitRemarks.trim() || undefined
      });
      toastSuccess(`Vehicle ${exitVehicle.vehicleNumber} exit recorded successfully!`);
      setShowExitModal(false);
      setExitVehicle(null);
      fetchEntries();
    } catch (err) {
      toastError(err?.message || 'Failed to record exit. Please ensure payment is recorded by cashier.');
    } finally {
      setSubmittingExit(false);
    }
  };

  const fetchEntries = async () => {
    try {
      setLoading(true);
      const res = await gateEntryApi.list({
        page: page + 1,
        limit,
        search: debSearch,
        status: statusFilter,
        serviceType: serviceTypeFilter,
        startDate: fromDate,
        endDate: toDate,
        scope
      });
      setEntries(res.data || []);
      setTotal(res.meta?.total || 0);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (location.state?.scope) {
      setScope(location.state.scope);
      setPage(0);
    }
  }, [location.state?.scope]);

  useEffect(() => {
    fetchEntries();
  }, [page, limit, debSearch, statusFilter, serviceTypeFilter, fromDate, toDate, scope]);

  useEffect(() => {
    const handleGateEntryRefresh = () => {
      fetchEntries();
    };
    socket.on('gate-entry-assigned', handleGateEntryRefresh);
    socket.on('gate-entry-updated', handleGateEntryRefresh);
    socket.on('jobCardStatusChanged', handleGateEntryRefresh);
    return () => {
      socket.off('gate-entry-assigned', handleGateEntryRefresh);
      socket.off('gate-entry-updated', handleGateEntryRefresh);
      socket.off('jobCardStatusChanged', handleGateEntryRefresh);
    };
  }, [page, limit, debSearch, statusFilter, serviceTypeFilter, fromDate, toDate, scope]);

  const columns = [
    {
      header: 'Vehicle Number',
      sortable: false,
      render: (row) => (
        <Link to={`/gate-entry/view/${row.slug || row.id}`} style={{ textDecoration: 'none' }}>
          <VehicleNumberPlate vehicleNumber={row.vehicleNumber} />
        </Link>
      ),
    },
    { header: 'Owner Name', accessor: 'ownerName', sortable: false },
    { header: 'Mobile', accessor: 'mobile', sortable: false },
    { header: 'Brand & Model', accessor: 'makeModel', sortable: false },
    {
      header: 'Assigned Advisor',
      sortable: false,
      render: (row) => {
        const advisorName = row.assignedAdvisorName || (row.assignedAdvisor ? row.assignedAdvisor.fullName : 'Unassigned');
        const isAssigned = advisorName && advisorName !== 'Unassigned';
        return (
          <Chip
            size="small"
            label={advisorName}
            sx={{
              fontWeight: 600,
              fontSize: '0.75rem',
              bgcolor: isAssigned ? '#EEF2FF' : '#F1F5F9',
              color: isAssigned ? '#4F46E5' : '#64748B',
              borderRadius: '6px'
            }}
          />
        );
      },
    },
    { header: 'Status', sortable: false, render: (row) => <StatusBadge status={row.status} /> },
    {
      header: 'Payment Status',
      sortable: false,
      render: (row) => {
        if (row.status === 'EXITED' || row.status === 'CLOSED') {
          return (
            <Chip
              size="small"
              label="Exited"
              sx={{ fontWeight: 600, fontSize: '0.75rem', bgcolor: '#F1F5F9', color: '#64748B', borderRadius: '6px' }}
            />
          );
        }
        if (row.paymentStatus === 'PAYMENT_PENDING') {
          return (
            <Chip
              size="small"
              label="Payment Pending"
              sx={{
                fontWeight: 600,
                fontSize: '0.75rem',
                bgcolor: '#FEF3C7',
                color: '#D97706',
                border: '1px solid #FCD34D',
                borderRadius: '6px'
              }}
            />
          );
        }
        if (row.paymentStatus === 'PAYMENT_DONE') {
          return (
            <Chip
              size="small"
              label="Payment Done"
              sx={{
                fontWeight: 600,
                fontSize: '0.75rem',
                bgcolor: '#DCFCE7',
                color: '#16A34A',
                border: '1px solid #86EFAC',
                borderRadius: '6px'
              }}
            />
          );
        }
        return (
          <Typography variant="caption" sx={{ color: '#94A3B8' }}>
            N/A
          </Typography>
        );
      }
    },
    {
      header: 'Actions',
      sortable: false,
      align: 'center',
      render: (row) => {
        const isExited = row.status === 'EXITED' || row.status === 'CLOSED';
        if (isExited) {
          return (
            <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 600 }}>
              —
            </Typography>
          );
        }

        const canVehicleExit = row.canExit !== false;
        const hasJobCards = Array.isArray(row.jobCards) && row.jobCards.length > 0;
        const isAssignedRow = Boolean(row.assignedAdvisor?.id);

        return (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
            {canAssignAdvisor && !hasJobCards && (
              <Tooltip title={isAssignedRow ? 'Reassign Advisor' : 'Assign Advisor'}>
                <span>
                  <IconButton
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation();
                      openAssignModal(row);
                    }}
                    sx={{
                      bgcolor: isAssignedRow ? '#EEF2FF' : '#FFFBEB',
                      color: isAssignedRow ? '#4F46E5' : '#D97706',
                      border: '1px solid',
                      borderColor: isAssignedRow ? '#C7D2FE' : '#FCD34D',
                      borderRadius: '8px',
                      p: 0.75,
                      '&:hover': {
                        bgcolor: isAssignedRow ? '#E0E7FF' : '#FEF3C7',
                      }
                    }}
                  >
                    <UserPlus size={16} />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            <Tooltip
              title={
                !canVehicleExit
                  ? 'Payment pending. Vehicle cannot exit until payment is completed by cashier.'
                  : 'Register Vehicle Exit'
              }
            >
              <span>
                <IconButton
                  size="small"
                  disabled={!canVehicleExit || !canUpdateGateEntry}
                  onClick={(e) => {
                    e.stopPropagation();
                    setExitVehicle(row);
                    setExitDate(new Date().toISOString().split('T')[0]);
                    setExitTime(new Date().toTimeString().split(' ')[0].slice(0, 5));
                    setExitRemarks('');
                    setShowExitModal(true);
                  }}
                  sx={{
                    bgcolor: canVehicleExit ? '#EFF6FF' : '#F1F5F9',
                    color: canVehicleExit ? '#2563EB' : '#94A3B8',
                    border: '1px solid',
                    borderColor: canVehicleExit ? '#BFDBFE' : '#E2E8F0',
                    borderRadius: '8px',
                    p: 0.75,
                    '&:hover': {
                      bgcolor: canVehicleExit ? '#DBEAFE' : '#F1F5F9',
                    }
                  }}
                >
                  <LogOut size={16} />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        );
      }
    }
  ];

  return (
    <Box sx={{ p: { xs: 2, md: '19px' } }}>
      <PageHeader
        title="Vehicle Entry"
        breadcrumbs={[{ label: 'Vehicle Entry' }]}
      />

      <Tabs
        value={scope}
        onChange={(e, val) => { setScope(val); setPage(0); }}
        sx={{
          mb: 2.5,
          borderBottom: 1,
          borderColor: 'divider',
          '& .MuiTab-root': { fontWeight: 600, textTransform: 'none', fontSize: '0.9rem' }
        }}
      >
        <Tab label="My Assigned Vehicles" value="my" />
        <Tab label="All Vehicles" value="all" />
        <Tab label="Unassigned" value="unassigned" />
      </Tabs>

      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Box sx={{ width: { xs: '100%', md: 350 } }}>
          <SearchBar
            placeholder="Search by vehicle number, owner, mobile..."
            value={search}
            onChange={setSearch}
          />
        </Box>
        <Select
          size="small"
          displayEmpty
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          sx={{
            width: { xs: '100%', sm: 180 },
            bgcolor: 'background.paper',
            borderRadius: '24px',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: '#E2E8F0' },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#CBD5E1' },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'primary.main', borderWidth: '1px' },
          }}
        >
          <MenuItem value="">All Statuses</MenuItem>
          <MenuItem value="ENTRY_CREATED">Entry Created</MenuItem>
          <MenuItem value="EXITED">Exited</MenuItem>
        </Select>


        <DateFilter
          fromDate={fromDate}
          toDate={toDate}
          onChange={(type, val) => {
            if (type === 'from') setFromDate(val);
            if (type === 'to') setToDate(val);
            setPage(0);
          }}
          onExport={async () => {
            try {
              const res = await gateEntryApi.exportExcel({
                search: debSearch,
                status: statusFilter,
                serviceType: serviceTypeFilter,
                startDate: fromDate,
                endDate: toDate
              });
              const { downloadExcelFile } = await import('../../utils/excelExport');
              downloadExcelFile(res, 'Gate_Entries.xlsx');
            } catch (err) {
              console.error(err);
            }
          }}
        />
      </Box>

      <Card sx={{ borderRadius: 0, }}>
        <DataTable
          columns={columns}
          data={entries}
          loading={loading}
          emptyMessage="No gate entries found"
          showPagination={true}
          defaultItemsPerPage={limit}
          totalItems={total}
          serverSide={true}
          totalCount={total}
          page={page}
          rowsPerPage={limit}
          onPageChange={(newPage) => setPage(newPage)}
          onRowsPerPageChange={(newLimit) => {
            setLimit(newLimit);
            setPage(0);
          }}
          onRowDoubleClick={(row) => {
            if (canReadGateEntry) {
              navigate(`/gate-entry/view/${row.slug || row.id}`);
            }
          }}
        />
      </Card>



      <Modal open={showExitModal} onClose={() => setShowExitModal(false)}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 400, bgcolor: 'background.paper', borderRadius: 3, boxShadow: 24, outline: 'none' }}>
          <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" fontWeight={700}>Vehicle Exit Registration</Typography>
          </Box>
          <form onSubmit={handleExitSubmit} noValidate>
            <Box sx={{ p: 3 }}>
              {exitVehicle && (
                <Box sx={{ mb: 2.5, p: 2, bgcolor: '#F9FAFB', borderRadius: 2, border: '1px solid #E5E7EB' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Box>
                      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>Vehicle Details</Typography>
                      <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 0.5 }}>{exitVehicle.vehicleNumber}</Typography>
                      <Typography variant="body2" color="text.secondary">{exitVehicle.makeModel} • {exitVehicle.ownerName}</Typography>
                    </Box>
                    <Chip
                      size="small"
                      label={exitVehicle.paymentStatus === 'PAYMENT_DONE' ? 'Payment Done' : exitVehicle.paymentStatus === 'PAYMENT_PENDING' ? 'Payment Pending' : 'Enquiry'}
                      sx={{
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        bgcolor: exitVehicle.paymentStatus === 'PAYMENT_DONE' ? '#DCFCE7' : exitVehicle.paymentStatus === 'PAYMENT_PENDING' ? '#FEF3C7' : '#F1F5F9',
                        color: exitVehicle.paymentStatus === 'PAYMENT_DONE' ? '#16A34A' : exitVehicle.paymentStatus === 'PAYMENT_PENDING' ? '#D97706' : '#64748B',
                        border: '1px solid',
                        borderColor: exitVehicle.paymentStatus === 'PAYMENT_DONE' ? '#86EFAC' : exitVehicle.paymentStatus === 'PAYMENT_PENDING' ? '#FCD34D' : '#E2E8F0',
                        borderRadius: '6px'
                      }}
                    />
                  </Box>
                  {exitVehicle.paymentStatus === 'PAYMENT_PENDING' && (
                    <Box sx={{ mt: 1.5, p: 1.5, bgcolor: '#FFFBEB', borderRadius: 1.5, border: '1px solid #FDE68A' }}>
                      <Typography variant="caption" sx={{ color: '#B45309', fontWeight: 600, display: 'block' }}>
                        Payment Pending: Cashier must record payment before exit can be confirmed.
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}

              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    label="Exit Date *"
                    type="date"
                    required
                    fullWidth
                    value={exitDate}
                    onChange={(e) => setExitDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    size="small"
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    label="Exit Time *"
                    type="time"
                    required
                    fullWidth
                    value={exitTime}
                    onChange={(e) => setExitTime(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    size="small"
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    label="Exit Remarks"
                    multiline
                    rows={2}
                    fullWidth
                    value={exitRemarks}
                    onChange={(e) => setExitRemarks(e.target.value)}
                    placeholder="Optional remarks (e.g., gate number, gate pass verified)..."
                    size="small"
                  />
                </Grid>
              </Grid>
            </Box>
            <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
              <Button variant="secondary" type="button" onClick={() => setShowExitModal(false)}>Cancel</Button>
              {canUpdateGateEntry && (
                <Button
                  variant="primary"
                  type="submit"
                  disabled={submittingExit || exitVehicle?.paymentStatus === 'PAYMENT_PENDING'}
                >
                  {submittingExit ? 'Confirming...' : 'Confirm Exit'}
                </Button>
              )}
            </Box>
          </form>
        </Box>
      </Modal>
      <Modal open={showAssignModal} onClose={() => setShowAssignModal(false)}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 420, maxWidth: '92vw', bgcolor: 'background.paper', borderRadius: 3, boxShadow: 24, outline: 'none' }}>
          <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" fontWeight={700}>
              {assignTarget?.assignedAdvisor?.id ? 'Reassign Advisor' : 'Assign Advisor'}
            </Typography>
          </Box>
          <form onSubmit={handleAssignSubmit} noValidate>
            <Box sx={{ p: 3 }}>
              {assignTarget && (
                <Box sx={{ mb: 2.5, p: 2, bgcolor: '#F9FAFB', borderRadius: 2, border: '1px solid #E5E7EB' }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                    Gate Entry Details
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 0.5 }}>
                    {assignTarget.vehicleNumber}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {assignTarget.makeModel} • {assignTarget.ownerName}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', mt: 1, color: '#475569', fontWeight: 600 }}>
                    Current Advisor: {assignTarget.assignedAdvisorName || 'Unassigned'}
                  </Typography>
                </Box>
              )}

              {loadingAdvisors ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                  <CircularProgress size={24} />
                </Box>
              ) : (
                <FormControl fullWidth size="small">
                  <InputLabel id="assign-advisor-label">Select Advisor</InputLabel>
                  <Select
                    labelId="assign-advisor-label"
                    label="Select Advisor"
                    value={selectedAdvisorId}
                    onChange={(e) => setSelectedAdvisorId(e.target.value)}
                    required
                  >
                    {advisorsList.length === 0 ? (
                      <MenuItem value="" disabled>No active advisors found for this location</MenuItem>
                    ) : (
                      advisorsList.map((adv) => (
                        <MenuItem key={adv.id} value={String(adv.id)}>
                          {adv.fullName} — {adv.totalCount ?? adv.pendingCount} total ({adv.jobCardCount ?? 0} job cards, {adv.pendingCount ?? 0} pending) • {adv.loggedInToday ? 'Online today' : 'Not logged in yet'}
                        </MenuItem>
                      ))
                    )}
                  </Select>
                </FormControl>
              )}
            </Box>
            <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
              <Button variant="secondary" type="button" onClick={() => setShowAssignModal(false)}>Cancel</Button>
              <Button
                variant="primary"
                type="submit"
                disabled={submittingAssign || loadingAdvisors || !selectedAdvisorId}
              >
                {submittingAssign ? 'Saving...' : (assignTarget?.assignedAdvisor?.id ? 'Reassign' : 'Assign')}
              </Button>
            </Box>
          </form>
        </Box>
      </Modal>
    </Box>
  );
}
