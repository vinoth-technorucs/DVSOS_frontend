import { useMemo, useState } from 'react';
import { Autocomplete, Box, Chip, InputAdornment, TextField, Typography } from '@mui/material';
import { Search } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

const getServiceItemKey = (item) => {
  const itemId = item?.serviceItemId ?? item?.id;
  if (itemId !== undefined && itemId !== null && itemId !== '') {
    return `id:${itemId}`;
  }
  return `name:${String(item?.name || item?.serviceName || '').trim().toLowerCase()}`;
};

export default function ServiceItemAutocomplete({
  options = [],
  selectedItems = [],
  onSelect,
  label = 'Search & Select Service Item',
  placeholder = 'Type service name or category...',
  disabled = false,
}) {
  const [inputValue, setInputValue] = useState('');

  const availableOptions = useMemo(() => {
    const selectedKeys = new Set(selectedItems.map(getServiceItemKey));
    return options.filter((option) => !selectedKeys.has(getServiceItemKey(option)));
  }, [options, selectedItems]);

  return (
    <Autocomplete
      options={availableOptions}
      value={null}
      inputValue={inputValue}
      disabled={disabled}
      blurOnSelect
      clearOnBlur={false}
      onInputChange={(_, newInputValue, reason) => {
        if (reason !== 'reset') {
          setInputValue(newInputValue);
        }
      }}
      onChange={(_, selectedOption) => {
        if (selectedOption && onSelect) {
          onSelect(selectedOption);
          setInputValue('');
        }
      }}
      getOptionLabel={(option) => option?.name || option?.serviceName || ''}
      isOptionEqualToValue={(option, value) => getServiceItemKey(option) === getServiceItemKey(value)}
      filterOptions={(opts, state) => {
        const query = state.inputValue.trim().toLowerCase();
        if (!query) return opts;
        return opts.filter((opt) => {
          const name = String(opt?.name || opt?.serviceName || '').toLowerCase();
          const model = String(opt?.model || '').toLowerCase();
          const category = String(opt?.category?.name || opt?.category || opt?.categoryName || '').toLowerCase();
          return name.includes(query) || model.includes(query) || category.includes(query);
        });
      }}
      noOptionsText={options.length === 0 ? 'No service items available' : 'No matching service items'}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props;
        const categoryLabel = option?.category?.name || option?.category || option?.categoryName || 'General';
        const basePrice = Number(option?.basePrice ?? option?.price ?? option?.defaultPrice ?? 0);

        return (
          <Box
            component="li"
            key={key}
            {...optionProps}
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1.5,
              py: 1,
              px: 1.5,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flex: 1 }}>
              <Typography variant="body2" fontWeight={700} noWrap sx={{ color: '#0F172A' }}>
                {option?.name || option?.serviceName}
              </Typography>
              {option?.model && (
                <Chip
                  label={option.model}
                  size="small"
                  sx={{
                    height: 20,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    bgcolor: '#EFF6FF',
                    color: '#1D4ED8',
                    flexShrink: 0,
                  }}
                />
              )}
              <Chip
                label={categoryLabel}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  bgcolor: '#F1F5F9',
                  color: '#334155',
                  flexShrink: 0,
                }}
              />
            </Box>
            <Typography variant="body2" fontWeight={800} sx={{ color: '#0F766E', whiteSpace: 'nowrap' }}>
              {formatCurrency(basePrice)}
            </Typography>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          size="small"
          sx={{ '& .MuiInputBase-root': { bgcolor: '#FFFFFF' } }}
          InputProps={{
            ...params.InputProps,
            startAdornment: (
              <>
                <InputAdornment position="start">
                  <Search size={16} color="#64748B" />
                </InputAdornment>
                {params.InputProps.startAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}
