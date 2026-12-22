import { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Box, Card, CardContent, Chip, Grid, IconButton, ToggleButton, ToggleButtonGroup, Tooltip, Typography
} from '@mui/material';
import { Car, Clock, ClipboardCheck, PlusCircle, RefreshCw, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/shared/PageHeader';
import KpiCard from '../../components/common/KpiCard';
import SearchBar from '../../components/common/SearchBar';
import Loader from '../../components/common/Loader';
import Button from '../../components/common/Button';
import VehicleNumberPlate from '../../components/common/VehicleNumberPlate';
import CustomerCategoryBadge from '../../components/common/CustomerCategoryBadge';
import { advisorApi } from '../../api/advisorApi';
import { socket } from '../../socket/socket';
import { ROUTES } from '../../config/routes';

const formatWaitingTime = (mins) => {
  const m = Number(mins) || 0;
  if (m >= 60) {
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  }
  return `${m}m`;
};

const ENTRY_TYPE_COLORS = {
  service: { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE' },
  pickup: { bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0' },
  enquiry: { bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' },
};

export default function AdvisorDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [entryTypeFilter, setEntryTypeFilter] = useState('all');

  const { data: queueRes, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['advisor-queue'],
    queryFn: async () => {
      let allEntries = [];
      let page = 1;
      let totalPages = 1;
      let summary = { totalQueue: 0, waiting: 0, active: 0 };

      do {
        const res = await advisorApi.getQueue({ page, limit: 50 });
        const entries = res?.data?.entries || [];
        allEntries = allEntries.concat(entries);
        if (res?.data?.summary) {
          summary = res.data.summary;
        }
        totalPages = res?.meta?.totalPages || 1;
        page += 1;
      } while (page <= totalPages && page <= 10);

      return { entries: allEntries, summary };
    },
    staleTime: 15000,
  });

  const handleRealtimeRefresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['advisor-queue'] });
  }, [queryClient]);

  useEffect(() => {
    socket.on('notification-created', handleRealtimeRefresh);
    socket.on('notification-repeat-popup', handleRealtimeRefresh);
    socket.on('jobCardQueueUpdate', handleRealtimeRefresh);
    socket.on('jobCardStatusChanged', handleRealtimeRefresh);

    return () => {
      socket.off('notification-created', handleRealtimeRefresh);
      socket.off('notification-repeat-popup', handleRealtimeRefresh);
      socket.off('jobCardQueueUpdate', handleRealtimeRefresh);
      socket.off('jobCardStatusChanged', handleRealtimeRefresh);
    };
  }, [handleRealtimeRefresh]);

  const entries = queueRes?.entries || [];
  const summary = queueRes?.summary || { totalQueue: 0, waiting: 0, active: 0 };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      const type = String(item.entryType || 'service').toLowerCase();
      if (entryTypeFilter !== 'all' && type !== entryTypeFilter) {
        return false;
      }
      if (!q) return true;
      const reg = String(item.vehicle?.registrationNumber || '').toLowerCase();
      const name = String(item.customer?.name || '').toLowerCase();
      const mobile = String(item.customer?.mobileNo || '').toLowerCase();
      const model = String(item.vehicle?.model || '').toLowerCase();
      const brand = String(item.vehicle?.brand?.name || '').toLowerCase();
      return reg.includes(q) || name.includes(q) || mobile.includes(q) || model.includes(q) || brand.includes(q);
    });
  }, [entries, search, entryTypeFilter]);

  const openWizard = (entry) => {
    navigate(ROUTES.ADVISOR_CREATE_JOB_CARD.replace(':gateEntryId', String(entry.gateEntryId || entry.id)), {
      state: { entry },
    });
  };

  return (
    <Box sx={{ p: { xs: 2, md: '19px' }, bgcolor: '#F0F4FF', minHeight: '100%' }}>
      <PageHeader
        title="Advisor Dashboard"
        breadcrumbs={[{ label: 'Advisor Dashboard' }]}
        actions={
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
            <Button variant="secondary" onClick={() => navigate(ROUTES.JOB_CARDS)}>
              View Job Cards
            </Button>
            <Tooltip title="Refresh Queue">
              <IconButton
                onClick={() => refetch()}
                disabled={isFetching}
                sx={{ bgcolor: '#FFFFFF', border: '1px solid #E2E8F0', '&:hover': { bgcolor: '#F8FAFC' } }}
              >
                <RefreshCw size={18} />
              </IconButton>
            </Tooltip>
          </Box>
        }
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <KpiCard label="Total Queue" value={summary.totalQueue || 0} icon={Car} theme="darkTeal" />
        </Grid>
        <Grid item xs={12} sm={4}>
          <KpiCard label="Waiting for Job Card" value={summary.waiting || 0} icon={Clock} theme="sky" />
        </Grid>
        <Grid item xs={12} sm={4}>
          <KpiCard label="Active Job Cards" value={summary.active || 0} icon={ClipboardCheck} theme="teal" onClick={() => navigate(ROUTES.JOB_CARDS)} />
        </Grid>
      </Grid>

      <Card sx={{ p: 2.5, mb: 3, borderRadius: 0 }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Box sx={{ width: { xs: '100%', md: 360 } }}>
            <SearchBar
              placeholder="Search vehicle no, customer, mobile, model..."
              value={search}
              onChange={setSearch}
            />
          </Box>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={entryTypeFilter}
            onChange={(_, val) => { if (val) setEntryTypeFilter(val); }}
          >
            <ToggleButton value="all">All</ToggleButton>
            <ToggleButton value="service">Service</ToggleButton>
            <ToggleButton value="pickup">Pickup</ToggleButton>
            <ToggleButton value="enquiry">Enquiry</ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Card>

      {isLoading ? (
        <Loader text="Loading waiting vehicles..." />
      ) : filteredEntries.length === 0 ? (
        <Card sx={{ p: 6, textAlign: 'center', borderRadius: 0 }}>
          <Typography variant="h6" fontWeight={700} color="text.secondary" sx={{ mb: 1 }}>
            No vehicles waiting in queue
          </Typography>
          <Typography variant="body2" color="text.secondary">
            New gate entries assigned to you will appear here automatically.
          </Typography>
        </Card>
      ) : (
        <Grid container spacing={2.5}>
          {filteredEntries.map((entry) => {
            const typeKey = String(entry.entryType || 'service').toLowerCase();
            const typeStyle = ENTRY_TYPE_COLORS[typeKey] || ENTRY_TYPE_COLORS.service;
            const makeModel = [entry.vehicle?.brand?.name, entry.vehicle?.model, entry.vehicle?.variant].filter(Boolean).join(' ') || 'Vehicle';

            return (
              <Grid item xs={12} sm={6} lg={4} key={entry.id}>
                <Card
                  sx={{
                    borderRadius: 2,
                    border: '1px solid #E2E8F0',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'box-shadow 0.2s, border-color 0.2s',
                    '&:hover': { boxShadow: '0 8px 24px rgba(15,23,42,0.08)', borderColor: '#93C5FD' },
                  }}
                >
                  <CardContent sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 1.75, flex: 1 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                      <VehicleNumberPlate number={entry.vehicle?.registrationNumber || '—'} />
                      <Chip
                        size="small"
                        label={typeKey.toUpperCase()}
                        sx={{
                          bgcolor: typeStyle.bg,
                          color: typeStyle.color,
                          border: '1px solid',
                          borderColor: typeStyle.border,
                          fontWeight: 700,
                          fontSize: '0.68rem',
                          height: 22,
                        }}
                      />
                    </Box>

                    <Box>
                      <Typography variant="subtitle2" fontWeight={700} color="#0F172A">
                        {makeModel}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Gate Entry: {entry.gateEntryNo}
                      </Typography>
                    </Box>

                    <Box sx={{ p: 1.5, bgcolor: '#F8FAFC', borderRadius: 1.5, border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <User size={14} color="#475569" />
                          <Typography variant="body2" fontWeight={700} color="#1E293B">
                            {entry.customer?.name || 'Customer'}
                          </Typography>
                        </Box>
                        <CustomerCategoryBadge
                          category={entry.customer?.customerCategory}
                          label={entry.customer?.customerCategoryLabel}
                        />
                      </Box>
                      <Typography variant="caption" color="text.secondary">
                        {entry.customer?.mobileNo || '—'}
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 'auto', pt: 0.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: '#64748B' }}>
                        <Clock size={14} />
                        <Typography variant="caption" fontWeight={700}>
                          Waiting {formatWaitingTime(entry.waitingMinutes)}
                        </Typography>
                      </Box>
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={PlusCircle}
                        onClick={() => openWizard(entry)}
                      >
                        Create Job Card
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}
    </Box>
  );
}
