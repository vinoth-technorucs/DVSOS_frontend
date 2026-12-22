import { useEffect, useState } from 'react';
import { Box, Typography, TextField, Chip } from '@mui/material';
import Modal from './Modal';
import { formatCurrency } from '../../utils/formatters';

export default function AdminApprovalActionModal({
  isOpen,
  onClose,
  approval,
  decision = 'APPROVED',
  services = [],
  onConfirm,
  isSubmitting = false
}) {
  const [comments, setComments] = useState('');

  useEffect(() => {
    if (isOpen) {
      setComments('');
    }
  }, [isOpen, approval?.id, decision]);

  const isApprove = decision === 'APPROVED';
  const resolvedServices = Array.isArray(services) && services.length > 0
    ? services
    : (Array.isArray(approval?.services) ? approval.services : []);
  const totalAmount = Number(approval?.totalAmount || 0);

  return (
    <Modal
      show={isOpen}
      onHide={() => {
        if (!isSubmitting) onClose();
      }}
      title={isApprove ? 'Approve Additional Work' : 'Reject Additional Work'}
      confirmLabel={isApprove ? 'Approve on Behalf of Customer' : 'Reject on Behalf of Customer'}
      confirmVariant={isApprove ? 'success' : 'danger'}
      onConfirm={() => onConfirm(comments.trim())}
      isConfirming={isSubmitting}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ color: '#0F172A' }}>
            {approval?.approvalCode ? `Approval Request: ${approval.approvalCode}` : 'Additional Work Request'}
          </Typography>
          <Chip
            size="small"
            label={isApprove ? 'Approve' : 'Reject'}
            sx={{
              fontWeight: 700,
              bgcolor: isApprove ? '#DCFCE7' : '#FEE2E2',
              color: isApprove ? '#15803D' : '#B91C1C'
            }}
          />
        </Box>

        {resolvedServices.length > 0 && (
          <Box sx={{ p: 1.5, borderRadius: 2, border: '1px solid #E2E8F0', bgcolor: '#F8FAFC', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            {resolvedServices.map((srv, idx) => (
              <Box key={srv.id || srv.serviceItemId || idx} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <Typography variant="body2" fontWeight={600} sx={{ color: '#1E293B' }}>
                  {srv.serviceName || srv.name || 'Service'}
                </Typography>
                {Number(srv.price || 0) > 0 && (
                  <Typography variant="body2" fontWeight={600} sx={{ color: '#334155' }}>
                    {formatCurrency(Number(srv.price))}
                  </Typography>
                )}
              </Box>
            ))}
            {totalAmount > 0 && (
              <Box sx={{ pt: 0.75, mt: 0.5, borderTop: '1px dashed #CBD5E1', display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" fontWeight={700} sx={{ color: '#0F172A' }}>Total Estimate</Typography>
                <Typography variant="body2" fontWeight={700} sx={{ color: '#0F172A' }}>{formatCurrency(totalAmount)}</Typography>
              </Box>
            )}
          </Box>
        )}

        <Typography variant="body2" color="text.secondary">
          This records the decision internally on behalf of the customer and updates service status, assignments, billing, audit logs, and chat history without sending an outbound WhatsApp message.
        </Typography>

        <TextField
          label="Customer Input / Comments (Optional)"
          placeholder={isApprove ? 'e.g. Customer confirmed approval over phone call...' : 'e.g. Customer declined over phone call...'}
          multiline
          minRows={3}
          fullWidth
          value={comments}
          onChange={(event) => setComments(event.target.value)}
          disabled={isSubmitting}
          inputProps={{ maxLength: 1000 }}
          helperText={`${comments.length}/1000`}
        />
      </Box>
    </Modal>
  );
}
