import { Autocomplete, Box, Chip, TextField, Typography } from '@mui/material';
import { getMechanicWorkloadMeta } from '../../utils/mechanicWorkload';

export default function MechanicAutocomplete({
  mechanics = [],
  value = '',
  onChange,
  loading = false,
  label = 'Mechanic',
  placeholder = 'Search by name, code, or mobile...',
  allowCurrentIds = [],
  disabled = false,
}) {
  const allowedSet = new Set(allowCurrentIds.map((id) => String(id)));
  const selectedOption = mechanics.find((m) => String(m.id) === String(value)) || null;

  return (
    <Autocomplete
      size="small"
      fullWidth
      disabled={disabled}
      loading={loading}
      options={mechanics}
      value={selectedOption}
      onChange={(_, newValue) => onChange(newValue ? newValue.id : '')}
      isOptionEqualToValue={(option, val) => String(option.id) === String(val.id)}
      getOptionLabel={(option) => {
        if (!option) return '';
        return option.employeeCode
          ? `${option.fullName} - ${option.employeeCode}`
          : option.fullName || '';
      }}
      getOptionDisabled={(option) => {
        const allowCurrent = allowedSet.has(String(option.id));
        return getMechanicWorkloadMeta(option, { allowCurrent }).isFull;
      }}
      filterOptions={(options, state) => {
        const query = state.inputValue.trim().toLowerCase();
        if (!query) return options;
        return options.filter((m) => {
          const name = String(m.fullName || '').toLowerCase();
          const code = String(m.employeeCode || '').toLowerCase();
          const mobile = String(m.mobileNo || m.mobile || '').toLowerCase();
          return name.includes(query) || code.includes(query) || mobile.includes(query);
        });
      }}
      noOptionsText={loading ? `Loading ${label.toLowerCase()}s...` : `No matching ${label.toLowerCase()}s found`}
      ListboxProps={{ sx: { maxHeight: 260 } }}
      renderOption={(props, option) => {
        const allowCurrent = allowedSet.has(String(option.id));
        const meta = getMechanicWorkloadMeta(option, { allowCurrent });
        const { key, ...optionProps } = props;

        return (
          <Box
            component="li"
            key={key || option.id}
            {...optionProps}
            sx={{
              display: 'flex !important',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              py: 1,
              px: 1.5,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, lineHeight: 1.25 }}>
                {option.fullName}{option.employeeCode ? ` - ${option.employeeCode}` : ''}
              </Typography>
              <Typography sx={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 500 }}>
                {meta.periodSummary}
              </Typography>
            </Box>
            <Chip
              size="small"
              label={meta.statusText}
              sx={{
                height: 20,
                fontSize: '0.68rem',
                fontWeight: 700,
                border: '1px solid',
                flexShrink: 0,
                ...meta.chipColors,
              }}
            />
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
        />
      )}
    />
  );
}
