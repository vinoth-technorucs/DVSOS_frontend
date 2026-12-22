import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
  Tooltip
} from '@mui/material';
import DataTable from '../../components/common/DataTable';
import Button from '../../components/common/Button';
import PageHeader from '../../components/shared/PageHeader';
import { Plus, Edit, Trash2, FileSpreadsheet, Download, Upload, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../config/routes';
import ConfirmDeleteDialog from '../../components/common/ConfirmDeleteDialog';
import { formatCurrency } from '../../utils/formatters';
import RHFSwitch from '../../components/form/RHFSwitch';
import SearchBar from '../../components/common/SearchBar';
import { toastSuccess, toastError, toastInfo, toastWarning } from '../../notifications/toast';
import {
  getServiceItemsApi,
  updateServiceItemStatusApi,
  deleteServiceItemApi,
  bulkDeleteServiceItemsApi,
  importServiceItemsApi,
  exportServiceItemsApi,
  exportServiceItemsTemplateApi
} from '../../api/adminServiceItemApi';
import { downloadExcelFile } from '../../utils/excelExport';
import StatusFilter from '../../components/common/StatusFilter';
import { usePermissions } from '../../hooks/usePermissions';

export default function ServiceItems() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const { canRead, canCreate, canUpdate, canDelete } = usePermissions();
  const canReadItems = canRead('/master-items');
  const canCreateItems = canCreate('/master-items');
  const canUpdateItems = canUpdate('/master-items');
  const canDeleteItems = canDelete('/master-items') || canUpdateItems;
  const canUploadExcel = canCreateItems || canUpdateItems;
  const canShowExcelMenu = canReadItems || canUploadExcel;

  const [excelAnchorEl, setExcelAnchorEl] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [summaryDialog, setSummaryDialog] = useState(null);

  const buildFilterParams = useCallback((targetPage = page + 1) => {
    const params = { page: targetPage, limit: rowsPerPage };
    if (search) params.search = search;
    if (statusFilter === 'ACTIVE') params.isActive = true;
    else if (statusFilter === 'INACTIVE') params.isActive = false;
    else params.isActive = 'all';
    return params;
  }, [page, rowsPerPage, search, statusFilter]);

  const fetchItems = useCallback(async (targetPage = page + 1) => {
    try {
      setLoading(true);
      const res = await getServiceItemsApi(buildFilterParams(targetPage));
      if (res?.success) {
        setItems(res.data.serviceItems || []);
        setTotalCount(res.meta?.total || 0);
      }
    } catch (error) {
      toastError(error?.response?.data?.message || 'Failed to fetch service items');
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchItems(page + 1);
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchItems, page]);

  const handleExcelMenuOpen = (event) => {
    setExcelAnchorEl(event.currentTarget);
  };

  const handleExcelMenuClose = () => {
    setExcelAnchorEl(null);
  };

  const handleExportItems = async () => {
    handleExcelMenuClose();
    try {
      toastInfo('Preparing service items export...');
      const exportParams = {};
      if (search) exportParams.search = search;
      if (statusFilter === 'ACTIVE') exportParams.isActive = true;
      else if (statusFilter === 'INACTIVE') exportParams.isActive = false;
      else exportParams.isActive = 'all';

      const res = await exportServiceItemsApi(exportParams);
      downloadExcelFile(res, 'service_items_export.xlsx');
      toastSuccess('Service items exported successfully!');
    } catch (error) {
      toastError(error?.response?.data?.message || 'Failed to export service items');
    }
  };

  const handleDownloadTemplate = async () => {
    handleExcelMenuClose();
    try {
      const res = await exportServiceItemsTemplateApi();
      downloadExcelFile(res, 'service_items_import_template.xlsx');
      toastSuccess('Sample template downloaded successfully!');
    } catch (error) {
      toastError(error?.response?.data?.message || 'Failed to download Excel template');
    }
  };

  const handleTriggerUpload = () => {
    handleExcelMenuClose();
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setLoading(true);
      toastInfo(`Processing "${file.name}"...`);
      const res = await importServiceItemsApi(file);
      if (res?.success) {
        const {
          createdCount = 0,
          updatedCount = 0,
          unchangedCount = 0,
          skippedCount = 0,
          errors = []
        } = res.data || {};
        const summaryParts = [
          `${createdCount} added`,
          `${updatedCount} updated`,
          unchangedCount > 0 ? `${unchangedCount} unchanged` : null,
          skippedCount > 0 ? `${skippedCount} skipped` : null
        ].filter(Boolean);

        if (skippedCount > 0) {
          toastWarning(`Excel upload completed: ${summaryParts.join(', ')}.`);
          if (Array.isArray(errors) && errors.length > 0) {
            setSummaryDialog({
              title: 'Excel Upload Summary',
              subtitle: `Upload processed: ${summaryParts.join(', ')}.`,
              items: errors
            });
          }
        } else {
          toastSuccess(`Excel upload completed: ${summaryParts.join(', ')}.`);
        }

        setSelectedIds([]);
        setPage(0);
        await fetchItems(1);
      }
    } catch (error) {
      toastError(error?.response?.data?.message || 'Failed to import service items file');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const getEditPath = (item) => {
    const identifier = item?.slug || item?.id;
    return ROUTES.ADMIN_MASTER_ITEMS_EDIT.replace(':slug', identifier);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      setDeleting(true);
      if (deleteTarget.mode === 'single') {
        const item = deleteTarget.item;
        const res = await deleteServiceItemApi(item.id);
        if (res?.success) {
          toastSuccess(`Service Item "${item.name}" deleted successfully.`);
          setSelectedIds((prev) => prev.filter((id) => id !== item.id));
          await fetchItems(page + 1);
        }
      } else if (deleteTarget.mode === 'bulk') {
        const idsToDelete = [...selectedIds];
        const res = await bulkDeleteServiceItemsApi(idsToDelete);
        if (res?.success) {
          const {
            deletedCount = 0,
            deletedIds = [],
            skippedCount = 0,
            skipped = []
          } = res.data || {};
          const deletedSet = new Set(deletedIds);
          setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));

          if (deletedCount > 0 && skippedCount === 0) {
            toastSuccess(`${deletedCount} service item(s) deleted successfully.`);
          } else if (deletedCount > 0 && skippedCount > 0) {
            toastWarning(`Deleted ${deletedCount} item(s); ${skippedCount} item(s) skipped.`);
          } else {
            toastWarning('No selected service items could be deleted.');
          }

          if (Array.isArray(skipped) && skipped.length > 0) {
            setSummaryDialog({
              title: 'Bulk Delete Summary',
              subtitle: `Deleted ${deletedCount} item(s), skipped ${skippedCount} item(s).`,
              items: skipped.map((entry) =>
                `${entry.name || `ID #${entry.id}`}: ${entry.reason}`
              )
            });
          }

          await fetchItems(page + 1);
        }
      }
    } catch (error) {
      toastError(error?.response?.data?.message || 'Failed to delete service item');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      const res = await updateServiceItemStatusApi(id, { isActive: newStatus });
      if (res?.success) {
        toastSuccess('Service Item status updated successfully!');
        setItems((prev) => prev.map((s) => (s.id === id ? { ...s, isActive: newStatus } : s)));
      }
    } catch (error) {
      toastError(error?.response?.data?.message || 'Failed to update status');
    }
  };

  const columns = [
    {
      header: 'Service Item Name',
      accessor: 'name',
      render: (row) => <Typography variant="body2" fontWeight={600}>{row.name}</Typography>
    },
    {
      header: 'Model',
      accessor: 'model',
      render: (row) => <Typography variant="body2" color={row.model ? 'text.primary' : 'text.secondary'}>{row.model || '-'}</Typography>
    },
    {
      header: 'Category Group',
      accessor: 'category',
      render: (row) => row.category?.name || '-'
    },
    {
      header: 'Base Price (₹)',
      accessor: 'defaultPrice',
      render: (row) => <Typography variant="body2" fontWeight={600} color="success.main">{formatCurrency(row.defaultPrice || 0)}</Typography>
    },
    {
      header: 'Est. Duration',
      accessor: 'estimatedMinutes',
      render: (row) => <Typography variant="body2">{row.estimatedMinutes ? `${row.estimatedMinutes} mins` : '-'}</Typography>
    },
    {
      header: 'Status',
      accessor: 'isActive',
      render: (row) => (
        canUpdateItems ? (
          <RHFSwitch
            value={row.isActive !== undefined ? row.isActive : true}
            onChange={(newVal) => handleStatusChange(row.id, newVal)}
          />
        ) : (
          <Typography variant="body2">{row.isActive !== false ? 'ACTIVE' : 'INACTIVE'}</Typography>
        )
      )
    },
    ...((canUpdateItems || canDeleteItems) ? [{
      header: 'Actions',
      render: (row) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {canUpdateItems && (
            <Tooltip title="Edit">
              <IconButton
                size="small"
                color="primary"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(getEditPath(row));
                }}
              >
                <Edit size={16} />
              </IconButton>
            </Tooltip>
          )}
          {canDeleteItems && (
            <Tooltip title="Delete">
              <IconButton
                size="small"
                color="error"
                onClick={(e) => {
                  e.stopPropagation();
                  setDeleteTarget({ mode: 'single', item: row });
                }}
              >
                <Trash2 size={16} />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )
    }] : [])
  ];

  const deleteDialogTitle = deleteTarget?.mode === 'bulk'
    ? 'Delete Selected Service Items'
    : 'Delete Service Item';

  const deleteDialogMessage = deleteTarget?.mode === 'bulk'
    ? `Are you sure you want to permanently delete ${selectedIds.length} selected service item(s)? Items already used in job cards will be skipped.`
    : `Are you sure you want to permanently delete service item "${deleteTarget?.item?.name}"? This action cannot be undone.`;

  return (
    <Box sx={{ p: { xs: 2, md: '19px' } }}>
      <PageHeader
        title="Service Items"
        actions={(canShowExcelMenu || canCreateItems) ? (
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            {canUploadExcel && (
              <input
                type="file"
                ref={fileInputRef}
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            )}
            {canShowExcelMenu && (
              <Button
                variant="primary"
                leftIcon={FileSpreadsheet}
                rightIcon={ChevronDown}
                onClick={handleExcelMenuOpen}
              >
                Excel
              </Button>
            )}
            {canCreateItems && (
              <Button variant="primary" leftIcon={Plus} onClick={() => navigate(ROUTES.ADMIN_MASTER_ITEMS_NEW)}>
                Add Service Item
              </Button>
            )}
          </Box>
        ) : null}
      />

      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
        <Box sx={{ width: { xs: '100%', md: 350 } }}>
          <SearchBar
            placeholder="Search items..."
            value={search}
            onChange={(val) => { setSearch(val); setPage(0); }}
          />
        </Box>
        <StatusFilter
          value={statusFilter}
          onChange={(val) => { setStatusFilter(val); setPage(0); }}
        />
        {canDeleteItems && selectedIds.length > 0 && (
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', ml: { md: 'auto' } }}>
            <Button
              variant="secondary"
              onClick={() => setSelectedIds([])}
            >
              Clear ({selectedIds.length})
            </Button>
            <Button
              variant="primary"
              leftIcon={Trash2}
              onClick={() => setDeleteTarget({ mode: 'bulk' })}
              sx={{
                bgcolor: '#EF4444',
                '&:hover': { bgcolor: '#DC2626' }
              }}
            >
              Delete Selected ({selectedIds.length})
            </Button>
          </Box>
        )}
      </Box>

      <Card sx={{ borderRadius: 0 }}>
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          emptyMessage="No service items found"
          serverSide={true}
          totalCount={totalCount}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={setRowsPerPage}
          selectable={canDeleteItems}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
        />
      </Card>

      <ConfirmDeleteDialog
        open={!!deleteTarget}
        title={deleteDialogTitle}
        message={deleteDialogMessage}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        isLoading={deleting}
      />

      <Dialog
        open={!!summaryDialog}
        onClose={() => setSummaryDialog(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>{summaryDialog?.title}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5, color: 'text.secondary' }}>
            {summaryDialog?.subtitle}
          </Typography>
          <List dense sx={{ maxHeight: 280, overflowY: 'auto', bgcolor: '#F8FAFC', borderRadius: 1 }}>
            {(summaryDialog?.items || []).map((text, idx) => (
              <ListItem key={idx} divider={idx < (summaryDialog?.items?.length || 0) - 1}>
                <ListItemText primary={text} primaryTypographyProps={{ variant: 'body2' }} />
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button variant="primary" onClick={() => setSummaryDialog(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <Menu
        anchorEl={excelAnchorEl}
        open={Boolean(excelAnchorEl)}
        onClose={handleExcelMenuClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        PaperProps={{ sx: { width: 230, borderRadius: 2, mt: 0.5 } }}
      >
        {canReadItems && (
          <MenuItem onClick={handleExportItems}>
            <Download size={20} strokeWidth={2} className="mr-4 text-primary" />
            Export Service Items
          </MenuItem>
        )}
        {canCreateItems && (
          <MenuItem onClick={handleDownloadTemplate}>
            <Download size={20} strokeWidth={2} className="mr-4 text-primary" />
            Download Template
          </MenuItem>
        )}
        {canUploadExcel && (
          <MenuItem onClick={handleTriggerUpload}>
            <Upload size={20} strokeWidth={2} className="mr-4 text-success" />
            Upload Excel (Add / Update)
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}

