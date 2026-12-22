import { Chip, Tooltip } from '@mui/material';
import { Star, AlertTriangle, User } from 'lucide-react';
import { getCustomerCategoryMeta } from '../../constants/customerCategories';

const ICON_MAP = {
  SPECIAL: Star,
  NORMAL: User,
  PROBLEMATIC: AlertTriangle,
};

export default function CustomerCategoryBadge({
  category,
  label,
  size = 'small',
  discountLabel = '',
  showIcon = true,
  sx = {},
}) {
  const meta = getCustomerCategoryMeta(category);
  const Icon = ICON_MAP[meta.code] || User;
  const displayLabel = label || meta.label;
  const chipText = discountLabel && discountLabel !== 'No discount'
    ? `${displayLabel} · ${discountLabel}`
    : displayLabel;

  return (
    <Tooltip title={meta.description} arrow placement="top">
      <Chip
        size={size}
        icon={showIcon ? <Icon size={size === 'small' ? 12 : 14} color={meta.color} /> : undefined}
        label={chipText}
        sx={{
          bgcolor: meta.bg,
          color: meta.color,
          border: '1px solid',
          borderColor: meta.border,
          fontWeight: 700,
          fontSize: size === 'small' ? '0.72rem' : '0.8rem',
          height: size === 'small' ? 24 : 28,
          '& .MuiChip-icon': {
            ml: 0.75,
            mr: -0.25,
          },
          ...sx,
        }}
      />
    </Tooltip>
  );
}
