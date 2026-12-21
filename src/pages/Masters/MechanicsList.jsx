import React, { useState, useRef, useCallback } from 'react';
import {
  Box,
  Card,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  Menu,
  MenuItem,
  Select,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Download, Edit, FileSpreadsheet, Plus, Trash2, Upload } from 'lucide-react';
import DataTable from '../../components/common/DataTable';
import Button from '../../components/common/Button';
import PageHeader from '../../components/shared/PageHeader';
import SearchBar from '../../components/common/SearchBar';
import StatusFilter from '../../components/common/StatusFilter';
import ConfirmDeleteDialog from '../../components/common/ConfirmDeleteDialog';
import { toastError, toastInfo, toastSuccess, toastWarning } from '../../notifications/toast';
import { downloadExcelFile } from '../../utils/excelExport';
import { getMechanicWorkloadMeta } from '../../utils/mechanicWorkload';
import useAuthStore from '../../store/useAuthStore';
import { isAdminRole } from '../../utils/authAccess';
import { getLocationsApi } from '../../api/adminLocationApi';
import {
  getAdminMechanicsApi,
  createAdminMechanicApi,
  updateAdminMechanicApi,
  updateAdminMechanicStatusApi,
  deleteAdminMechanicApi,
  bulkDeleteAdminMechanicsApi,
  importAdminMechanicsApi,
  exportAdminMechanicsApi,
  exportAdminMechanicsTemplateApi,
} from '../../api/mechanicApi';

const currentYear = new Date().getFullYear();

const createInitialForm = () => ({
  fullName: '',
  mobileNo: '',
  category: 'mechanical',
  locationId: '',
  maxVehicleLimit: 3,
  statsYear: currentYear,
  openingMonthlyCount: 0,
  openingYearlyCount: 0,
  totalCompletedCount: 0,
  isActive: true,
});

export default function MechanicsList() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const { user, role } = useAuthStore();
  const isAdmin = isAdminRole(role || user?.role?.slug || user?.role, user);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [yearFilter, setYearFilter] = useState(currentYear);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [excelAnchorEl, setExcelAnchorEl] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summaryDialog, setSummaryDialog] = useState(null);

  const [formDialog, setFormDialog] = useState({ open: false, editingId: null });
  const [formValues, setFormValues] = useState(createInitialForm);
  const [showAnnualFields, setShowAnnualFields] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const yearOptions = [currentYear + 1, currentYear, currentYear - 1, currentYear - 2, currentYear - 3];

  const { data: locationsRes } = useQuery({
    queryKey: ['admin-locations-filter'],
    queryFn: () => getLocationsApi({ page: 1, limit: 100 }),
    enabled: isAdmin,
    staleTime: 300000,
  });
  const locations = locationsRes?.data?.locations || locationsRes?.data || [];

  const buildFilterParams = useCallback((targetPage = page + 1) => {
    const params = {
      page: targetPage,
      limit: rowsPerPage,
      year: yearFilter,
    };
    if (search.trim()) params.search = search.trim();
    if (categoryFilter && categoryFilter !== 'all') params.category = categoryFilter;
    if (locationFilter) params.locationId = locationFilter;
    if (statusFilter === 'ACTIVE') params.isActive = true;
    else if (statusFilter === 'INACTIVE') params.isActive = false;
    else params.isActive = 'all';
    return params;
  }, [page, rowsPerPage, yearFilter, search, categoryFilter, locationFilter, statusFilter]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-mechanics', page, rowsPerPage, search, categoryFilter, statusFilter, locationFilter, yearFilter],
    queryFn: () => getAdminMechanicsApi(buildFilterParams(page + 1)),
    enabled: isAdmin,
  });

  const mechanics = data?.data?.mechanics || [];
  const totalCount = data?.meta?.total || 0;

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-mechanics'] }),
      queryClient.invalidateQueries({ queryKey: ['mechanics-dropdown'] }),
      queryClient.invalidateQueries({ queryKey: ['job-card-edit-mechanics'] }),
    ]);
  };

  const openAddDialog = () => {
    setFormValues(createInitialForm());
    setFormError('');
    setShowAnnualFields(false);
    setFormDialog({ open: true, editingId: null });
  };

  const openEditDialog = (row) => {
    const openingCompleted = Math.max(0, Number(row.totalCompletedCount || 0) - Number(row.liveCompletedCount || 0));
    setFormValues({
      fullName: row.fullName || '',
      mobileNo: row.mobileNo || '',
      category: row.category === 'body-shop' ? 'body-shop' : 'mechanical',
      locationId: row.locationId ? String(row.locationId) : '',
      maxVehicleLimit: row.maxVehicleLimit ?? 3,
      statsYear: row.statsYear ?? currentYear,
      openingMonthlyCount: row.openingMonthlyCount ?? 0,
      openingYearlyCount: row.openingYearlyCount ?? 0,
      totalCompletedCount: openingCompleted,
      isActive: Boolean(row.isActive),
    });
    setFormError('');
    setShowAnnualFields(
      Boolean(row.openingMonthlyCount || row.openingYearlyCount || openingCompleted)
    );
    setFormDialog({ open: true, editingId: row.id });
  };

  const closeFormDialog = () => {
    if (saving) return;
    setFormDialog({ open: false, editingId: null });
    setFormError('');
  };

  const handleSaveMechanic = async (event) => {
    event.preventDefault();
    const trimmedName = formValues.fullName.trim();
    if (!trimmedName) {
      setFormError('Mechanic name is required');
      return;
    }

    const payload = {
      fullName: trimmedName,
      mobileNo: formValues.mobileNo.trim() || null,
      category: formValues.category || 'mechanical',
      locationId: formValues.locationId ? Number(formValues.locationId) : null,
      maxVehicleLimit: Number(formValues.maxVehicleLimit) || 3,
      statsYear: Number(formValues.statsYear) || currentYear,
      openingMonthlyCount: Math.max(0, Number(formValues.openingMonthlyCount) || 0),
      openingYearlyCount: Math.max(0, Number(formValues.openingYearlyCount) || 0),
      totalCompletedCount: Math.max(0, Number(formValues.totalCompletedCount) || 0),
      isActive: Boolean(formValues.isActive),
    };

    try {
      setSaving(true);
      setFormError('');
      if (formDialog.editingId) {
        await updateAdminMechanicApi(formDialog.editingId, payload);
        toastSuccess('Mechanic updated successfully');
      } else {
        await createAdminMechanicApi(payload);
        toastSuccess('Mechanic added successfully');
      }
      setFormDialog({ open: false, editingId: null });
      await refreshAll();
    } catch (error) {
      toastError(error?.message || 'Failed to save mechanic');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (row) => {
    try {
      const nextActive = !row.isActive;
      const res = await updateAdminMechanicStatusApi(row.id, { isActive: nextActive });
      if (res?.success) {
        toastSuccess(`${row.fullName} marked ${nextActive ? 'active' : 'inactive'}`);
        await refreshAll();
      }
    } catch (error) {
      toastError(error?.message || 'Failed to update mechanic status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      if (deleteTarget.mode === 'bulk') {
        const res = await bulkDeleteAdminMechanicsApi(selectedIds);
        if (res?.success) {
          const { deletedCount = 0, deactivatedCount = 0 } = res.data || {};
          toastSuccess(`Removed ${deletedCount} deleted, ${deactivatedCount} deactivated (history preserved).`);
          setSelectedIds([]);
        }
      } else {
        const res = await deleteAdminMechanicApi(deleteTarget.row.id);
        if (res?.success) {
          toastSuccess(res.message || 'Mechanic removed successfully');
          setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.row.id));
        }
      }
      setDeleteTarget(null);
      await refreshAll();
    } catch (error) {
      toastError(error?.message || 'Failed to delete mechanic(s)');
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setExcelAnchorEl(null);
    try {
      const blob = await exportAdminMechanicsTemplateApi();
      downloadExcelFile(blob, 'mechanics-import-template.xlsx');
      toastInfo('Template downloaded successfully');
    } catch (error) {
      toastError(error?.message || 'Failed to download template');
    }
  };

  const handleExportExcel = async () => {
    setExcelAnchorEl(null);
    try {
      const blob = await exportAdminMechanicsApi(buildFilterParams(1));
      downloadExcelFile(blob, `mechanics-${yearFilter}.xlsx`);
      toastSuccess('Mechanics exported successfully');
    } catch (error) {
      toastError(error?.message || 'Failed to export mechanics');
    }
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setImporting(true);
      const res = await importAdminMechanicsApi(file);
      if (res?.success) {
        const summary = res.data || {};
        setSummaryDialog(summary);
        if (summary.failedCount > 0) {
          toastWarning(`Import done with ${summary.failedCount} failed row(s).`);
        } else {
          toastSuccess(`Imported ${summary.createdCount || 0} created, ${summary.updatedCount || 0} updated.`);
        }
        await refreshAll();
      }
    } catch (error) {
      toastError(error?.message || 'Failed to import Excel file');
    } finally {
      setImporting(false);
    }
  };

  const columns = [
    {
      header: 'MECHANIC NAME',
      render: (row) => (
        <Box>
          <Typography sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.875rem' }}>
            {row.fullName}
          </Typography>
          <Typography sx={{ fontSize: '0.72rem', color: '#64748B' }}>
            {row.mobileNo || '—'}
          </Typography>
        </Box>
      ),
    },
    {
      header: 'CATEGORY',
      render: (row) => (
        <Chip
          size="small"
          label={row.category === 'body-shop' ? 'Body Shop' : 'Mechanical'}
          sx={{
            fontWeight: 600,
            fontSize: '0.72rem',
            bgcolor: row.category === 'body-shop' ? '#F3E8FF' : '#EFF6FF',
            color: row.category === 'body-shop' ? '#7E22CE' : '#1D4ED8',
          }}
        />
      ),
    },
    {
      header: 'LOCATION',
      render: (row) => (
        <Typography sx={{ fontSize: '0.85rem', color: '#475569' }}>
          {row.location?.locationName || row.location?.locationCode || 'All'}
        </Typography>
      ),
    },
    {
      header: 'ACTIVE WORKLOAD',
      render: (row) => {
        const meta = getMechanicWorkloadMeta(row);
        return (
          <Chip
            size="small"
            label={meta.statusText}
            sx={{
              height: 22,
              fontSize: '0.72rem',
              fontWeight: 700,
              border: '1px solid',
              ...meta.chipColors,
            }}
          />
        );
      },
    },
    {
      header: 'MONTH TOTAL',
      render: (row) => (
        <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#047857' }}>
          {row.monthlyVehicleCount ?? 0}
        </Typography>
      ),
    },
    {
      header: `YEAR (${yearFilter})`,
      render: (row) => (
        <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#6D28D9' }}>
          {row.yearlyVehicleCount ?? 0}
        </Typography>
      ),
    },
    {
      header: 'COMPLETED TOTAL',
      render: (row) => (
        <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#1E293B' }}>
          {row.totalCompletedCount ?? 0}
        </Typography>
      ),
    },
    {
      header: 'STATUS',
      render: (row) => (
        <Switch
          size="small"
          checked={Boolean(row.isActive)}
          onChange={() => handleToggleStatus(row)}
          color="success"
        />
      ),
    },
    {
      header: 'ACTIONS',
      render: (row) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Tooltip title="Edit Mechanic">
            <IconButton size="small" color="primary" onClick={() => openEditDialog(row)}>
              <Edit size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete Mechanic">
            <IconButton
              size="small"
              color="error"
              onClick={() => setDeleteTarget({ mode: 'single', row })}
            >
              <Trash2 size={16} />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  if (!isAdmin) {
    return (
      <Box sx={{ p: 4 }}>
        <Card sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" fontWeight={700} color="error">
            Access Denied
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Only Admin can manage mechanics.
          </Typography>
        </Card>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: '19px' } }}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.csv"
        hidden
        onChange={handleImportFile}
      />

      <PageHeader
        title="Mechanics"
        breadcrumbs={[{ label: 'Masters' }, { label: 'Mechanics' }]}
        actions={
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            {selectedIds.length > 0 && (
              <Button
                variant="danger"
                leftIcon={Trash2}
                onClick={() => setDeleteTarget({ mode: 'bulk' })}
              >
                Delete Selected ({selectedIds.length})
              </Button>
            )}
            <Button
              variant="outline"
              leftIcon={FileSpreadsheet}
              rightIcon={ChevronDown}
              isLoading={importing}
              onClick={(e) => setExcelAnchorEl(e.currentTarget)}
            >
              Excel Actions
            </Button>
            <Button variant="primary" leftIcon={Plus} onClick={openAddDialog}>
              Add Mechanic
            </Button>
          </Box>
        }
      />

      <Menu
        anchorEl={excelAnchorEl}
        open={Boolean(excelAnchorEl)}
        onClose={() => setExcelAnchorEl(null)}
      >
        <MenuItem onClick={handleDownloadTemplate} sx={{ gap: 1.5 }}>
          <Download size={16} /> Download Template
        </MenuItem>
        <MenuItem
          onClick={() => {
            setExcelAnchorEl(null);
            fileInputRef.current?.click();
          }}
          sx={{ gap: 1.5 }}
        >
          <Upload size={16} /> Upload Excel (Add / Update)
        </MenuItem>
        <MenuItem onClick={handleExportExcel} sx={{ gap: 1.5 }}>
          <Download size={16} /> Export Excel ({yearFilter})
        </MenuItem>
      </Menu>

      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
        <Box sx={{ width: { xs: '100%', md: 280 } }}>
          <SearchBar
            placeholder="Search name or mobile..."
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(0);
            }}
          />
        </Box>
        <FormControl size="small" sx={{ minWidth: 150, bgcolor: 'white' }}>
          <InputLabel>Category</InputLabel>
          <Select
            label="Category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(0);
            }}
          >
            <MenuItem value="all">All Categories</MenuItem>
            <MenuItem value="mechanical">Mechanical</MenuItem>
            <MenuItem value="body-shop">Body Shop</MenuItem>
          </Select>
        </FormControl>
        {Array.isArray(locations) && locations.length > 0 && (
          <FormControl size="small" sx={{ minWidth: 180, bgcolor: 'white' }}>
            <InputLabel>Location</InputLabel>
            <Select
              label="Location"
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setPage(0);
              }}
            >
              <MenuItem value="">All Locations</MenuItem>
              {locations.map((loc) => (
                <MenuItem key={loc.id} value={loc.id}>
                  {loc.locationName}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
        <StatusFilter
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            setPage(0);
          }}
        />
        <FormControl size="small" sx={{ minWidth: 110, bgcolor: 'white' }}>
          <InputLabel>Year</InputLabel>
          <Select
            label="Year"
            value={yearFilter}
            onChange={(e) => setYearFilter(Number(e.target.value))}
          >
            {yearOptions.map((y) => (
              <MenuItem key={y} value={y}>{y}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Card sx={{ borderRadius: 0, border: '1px solid #E5E7EB', boxShadow: '0 2px 10px rgba(0,0,0,0.02)' }}>
        <DataTable
          columns={columns}
          data={mechanics}
          loading={isLoading}
          selectable
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          serverSide
          totalCount={totalCount}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={(limit) => {
            setRowsPerPage(limit);
            setPage(0);
          }}
          emptyMessage="No mechanics found. Click Add Mechanic or upload an Excel sheet."
        />
      </Card>

      <Dialog open={formDialog.open} onClose={closeFormDialog} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSaveMechanic} noValidate>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {formDialog.editingId ? 'Edit Mechanic' : 'Add Mechanic'}
          </DialogTitle>
          <DialogContent sx={{ pt: '12px !important' }}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  autoFocus
                  fullWidth
                  size="small"
                  required
                  label="Mechanic Name"
                  placeholder="Enter mechanic name"
                  value={formValues.fullName}
                  onChange={(e) => {
                    setFormValues((prev) => ({ ...prev, fullName: e.target.value }));
                    if (formError) setFormError('');
                  }}
                  error={Boolean(formError)}
                  helperText={formError}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  size="small"
                  label="Mobile (Optional)"
                  value={formValues.mobileNo}
                  onChange={(e) => setFormValues((prev) => ({ ...prev, mobileNo: e.target.value }))}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>Category</InputLabel>
                  <Select
                    label="Category"
                    value={formValues.category}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, category: e.target.value }))}
                  >
                    <MenuItem value="mechanical">Mechanical</MenuItem>
                    <MenuItem value="body-shop">Body Shop</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={8}>
                <FormControl fullWidth size="small">
                  <InputLabel>Location (Optional)</InputLabel>
                  <Select
                    label="Location (Optional)"
                    value={formValues.locationId}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, locationId: e.target.value }))}
                  >
                    <MenuItem value="">All Locations</MenuItem>
                    {locations.map((loc) => (
                      <MenuItem key={loc.id} value={String(loc.id)}>
                        {loc.locationName}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Max Vehicles"
                  inputProps={{ min: 1, max: 20 }}
                  value={formValues.maxVehicleLimit}
                  onChange={(e) => setFormValues((prev) => ({ ...prev, maxVehicleLimit: e.target.value }))}
                />
              </Grid>

              <Grid item xs={12}>
                <Box
                  onClick={() => setShowAnnualFields((prev) => !prev)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    px: 1.5,
                    py: 1,
                    borderRadius: 1.5,
                    bgcolor: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    cursor: 'pointer',
                  }}
                >
                  <Typography variant="body2" fontWeight={600} color="#334155">
                    Annual Opening Counts (Optional)
                  </Typography>
                  {showAnnualFields ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </Box>
                <Collapse in={showAnnualFields}>
                  <Grid container spacing={2} sx={{ pt: 2 }}>
                    <Grid item xs={6} sm={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Stats Year"
                        value={formValues.statsYear}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, statsYear: e.target.value }))}
                      />
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Opening Month"
                        inputProps={{ min: 0 }}
                        value={formValues.openingMonthlyCount}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, openingMonthlyCount: e.target.value }))}
                      />
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Opening Year"
                        inputProps={{ min: 0 }}
                        value={formValues.openingYearlyCount}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, openingYearlyCount: e.target.value }))}
                      />
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Completed"
                        inputProps={{ min: 0 }}
                        value={formValues.totalCompletedCount}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, totalCompletedCount: e.target.value }))}
                      />
                    </Grid>
                  </Grid>
                </Collapse>
              </Grid>

              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={Boolean(formValues.isActive)}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, isActive: e.target.checked }))}
                      color="success"
                    />
                  }
                  label={formValues.isActive ? 'Active' : 'Inactive'}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
            <Button variant="outline" onClick={closeFormDialog} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              {formDialog.editingId ? 'Save Changes' : 'Add Mechanic'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={deleting}
        title={deleteTarget?.mode === 'bulk' ? `Delete ${selectedIds.length} Mechanics?` : 'Delete Mechanic?'}
        message={
          deleteTarget?.mode === 'bulk'
            ? 'Mechanics with existing job history will be deactivated to preserve annual vehicle counts. Unreferenced mechanics will be permanently deleted.'
            : `${deleteTarget?.row?.fullName || 'This mechanic'} will be deactivated if linked to job history, or permanently deleted otherwise.`
        }
      />

      <Dialog open={Boolean(summaryDialog)} onClose={() => setSummaryDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Excel Import Summary</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <Chip label={`Total: ${summaryDialog?.totalRows || 0}`} />
            <Chip label={`Created: ${summaryDialog?.createdCount || 0}`} color="success" />
            <Chip label={`Updated: ${summaryDialog?.updatedCount || 0}`} color="info" />
            <Chip label={`Failed: ${summaryDialog?.failedCount || 0}`} color={summaryDialog?.failedCount ? 'error' : 'default'} />
          </Box>
          {summaryDialog?.errors?.length > 0 && (
            <List dense sx={{ maxHeight: 220, overflowY: 'auto', bgcolor: '#FEF2F2', borderRadius: 2 }}>
              {summaryDialog.errors.map((err, idx) => (
                <ListItem key={`${err.rowNumber}-${idx}`}>
                  <ListItemText
                    primary={`Row ${err.rowNumber}`}
                    secondary={err.message}
                    primaryTypographyProps={{ fontWeight: 700, color: '#991B1B', fontSize: '0.85rem' }}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button variant="primary" onClick={() => setSummaryDialog(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
