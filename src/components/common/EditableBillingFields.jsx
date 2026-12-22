import { Box, Divider, TextField, Typography } from '@mui/material';
import { Lock } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

function BillingRowInput({
  label,
  value,
  placeholder,
  onChange,
  onReset,
  isOverridden = false,
  disabled = false,
  prefix = '₹',
  step = '0.01',
}) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        {isOverridden && !disabled && onReset && (
          <Typography
            component="button"
            type="button"
            onClick={onReset}
            sx={{
              border: 'none',
              background: 'none',
              p: 0,
              cursor: 'pointer',
              fontSize: '0.7rem',
              fontWeight: 700,
              color: '#2563EB',
              textDecoration: 'underline',
            }}
          >
            Auto
          </Typography>
        )}
      </Box>
      <TextField
        type="number"
        size="small"
        disabled={disabled}
        value={value}
        placeholder={placeholder !== undefined ? String(placeholder) : ''}
        onChange={(e) => onChange(e.target.value)}
        inputProps={{ min: 0, step }}
        sx={{
          width: 120,
          '& .MuiInputBase-root': { bgcolor: '#FFFFFF', height: 32, fontSize: '0.85rem', fontWeight: 700 },
          '& input': { textAlign: 'right', py: 0.5, px: 1 },
        }}
        InputProps={prefix ? {
          startAdornment: (
            <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 700, mr: 0.25 }}>
              {prefix}
            </Typography>
          ),
        } : undefined}
      />
    </Box>
  );
}

export default function EditableBillingFields({
  billingState,
  totals,
  onChange,
  disabled = false,
  subtotalLabel = 'Service Charges',
  finalLabel = 'Grand Total',
  lockNotice = '',
  discountLabel = 'Discount',
}) {
  const updateField = (field, value) => {
    if (value !== '' && Number(value) < 0) return;
    onChange((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      {disabled && lockNotice && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.75, bgcolor: '#EFF6FF', borderRadius: 1, border: '1px solid #BFDBFE' }}>
          <Lock size={13} color="#1D4ED8" />
          <Typography variant="caption" sx={{ color: '#1E40AF', fontWeight: 600 }}>
            {lockNotice}
          </Typography>
        </Box>
      )}
      <BillingRowInput
        label={subtotalLabel}
        value={billingState.manualSubtotal}
        placeholder={totals.serviceSubtotal}
        isOverridden={totals.hasSubtotalOverride}
        disabled={disabled}
        onChange={(val) => updateField('manualSubtotal', val)}
        onReset={() => updateField('manualSubtotal', '')}
      />
      <BillingRowInput
        label={discountLabel}
        value={billingState.discountAmount}
        placeholder="0"
        disabled={disabled}
        onChange={(val) => updateField('discountAmount', val)}
      />
      <BillingRowInput
        label="Tax Rate (%)"
        value={billingState.taxRate}
        placeholder="0"
        prefix="%"
        disabled={disabled}
        onChange={(val) => updateField('taxRate', val)}
      />
      <BillingRowInput
        label={`Tax Amount (${totals.taxRate}%)`}
        value={billingState.manualTaxAmount}
        placeholder={totals.taxAmount}
        isOverridden={totals.hasTaxOverride}
        disabled={disabled}
        onChange={(val) => updateField('manualTaxAmount', val)}
        onReset={() => updateField('manualTaxAmount', '')}
      />
      <Divider sx={{ my: 0.5, borderStyle: 'dashed' }} />
      <BillingRowInput
        label={finalLabel}
        value={billingState.manualFinalAmount}
        placeholder={totals.finalAmount}
        isOverridden={totals.hasFinalOverride}
        disabled={disabled}
        onChange={(val) => updateField('manualFinalAmount', val)}
        onReset={() => updateField('manualFinalAmount', '')}
      />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 0.25 }}>
        <Typography variant="subtitle2" fontWeight={800} color="primary.main">
          Effective {finalLabel}
        </Typography>
        <Typography variant="subtitle1" fontWeight={900} color="primary.main">
          {formatCurrency(totals.finalAmount)}
        </Typography>
      </Box>
    </Box>
  );
}
