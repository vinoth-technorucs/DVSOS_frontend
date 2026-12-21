import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Card, FormControlLabel, Grid, Switch, Typography } from '@mui/material';
import { useForm, FormProvider, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/shared/PageHeader';
import BackButton from '../../components/common/BackButton';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import RHFTextField from '../../components/form/RHFTextField';
import RHFSelect from '../../components/form/RHFSelect';
import { ROUTES } from '../../config/routes';
import { toastError, toastSuccess } from '../../notifications/toast';
import { getLocationsApi } from '../../api/adminLocationApi';
import {
  getAdminMechanicApi,
  createAdminMechanicApi,
  updateAdminMechanicApi,
} from '../../api/mechanicApi';

const currentYear = new Date().getFullYear();

const mechanicSchema = z.object({
  employeeCode: z.string().trim().min(1, 'Employee code is required').max(50),
  fullName: z.string().trim().min(1, 'Mechanic name is required').max(150),
  mobileNo: z.string().trim().max(20).optional().or(z.literal('')),
  category: z.enum(['mechanical', 'body-shop']),
  specialization: z.string().trim().max(150).optional().or(z.literal('')),
  locationId: z.string().optional().or(z.literal('')),
  maxVehicleLimit: z.coerce.number().int().min(1, 'Min 1').max(20, 'Max 20'),
  statsYear: z.coerce.number().int().min(2000).max(2100),
  openingMonthlyCount: z.coerce.number().int().min(0),
  openingYearlyCount: z.coerce.number().int().min(0),
  totalCompletedCount: z.coerce.number().int().min(0),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  isActive: z.boolean(),
});

export default function MechanicForm() {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const methods = useForm({
    resolver: zodResolver(mechanicSchema),
    defaultValues: {
      employeeCode: '',
      fullName: '',
      mobileNo: '',
      category: 'mechanical',
      specialization: '',
      locationId: '',
      maxVehicleLimit: 3,
      statsYear: currentYear,
      openingMonthlyCount: 0,
      openingYearlyCount: 0,
      totalCompletedCount: 0,
      notes: '',
      isActive: true,
    },
  });
  const { control, handleSubmit, reset, formState: { isSubmitting } } = methods;

  const { data: locationsRes } = useQuery({
    queryKey: ['admin-locations-filter'],
    queryFn: () => getLocationsApi({ page: 1, limit: 100 }),
    staleTime: 300000,
  });
  const locations = locationsRes?.data?.locations || locationsRes?.data || [];

  const { data: detailRes, isLoading } = useQuery({
    queryKey: ['admin-mechanic-detail', id],
    queryFn: () => getAdminMechanicApi(id),
    enabled: isEditMode,
  });

  useEffect(() => {
    const mechanic = detailRes?.data?.mechanic;
    if (!mechanic) return;
    reset({
      employeeCode: mechanic.employeeCode || '',
      fullName: mechanic.fullName || '',
      mobileNo: mechanic.mobileNo || '',
      category: mechanic.category === 'body-shop' ? 'body-shop' : 'mechanical',
      specialization: mechanic.specialization || '',
      locationId: mechanic.locationId ? String(mechanic.locationId) : '',
      maxVehicleLimit: mechanic.maxVehicleLimit ?? 3,
      statsYear: mechanic.statsYear ?? currentYear,
      openingMonthlyCount: mechanic.openingMonthlyCount ?? 0,
      openingYearlyCount: mechanic.openingYearlyCount ?? 0,
      totalCompletedCount: Math.max(0, Number(mechanic.totalCompletedCount || 0) - Number(mechanic.liveCompletedCount || 0)),
      notes: mechanic.notes || '',
      isActive: Boolean(mechanic.isActive),
    });
  }, [detailRes, reset]);

  const onSubmit = async (values) => {
    try {
      const payload = {
        ...values,
        locationId: values.locationId ? Number(values.locationId) : null,
      };
      if (isEditMode) {
        await updateAdminMechanicApi(id, payload);
        toastSuccess('Mechanic updated successfully');
      } else {
        await createAdminMechanicApi(payload);
        toastSuccess('Mechanic created successfully');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-mechanics'] }),
        queryClient.invalidateQueries({ queryKey: ['mechanics-dropdown'] }),
        queryClient.invalidateQueries({ queryKey: ['job-card-edit-mechanics'] }),
      ]);
      navigate(ROUTES.ADMIN_MASTER_MECHANICS);
    } catch (error) {
      toastError(error?.message || 'Failed to save mechanic');
    }
  };

  if (isEditMode && isLoading) {
    return (
      <Box sx={{ p: 4 }}>
        <Loader text="Loading mechanic details..." />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: '19px' } }}>
      <PageHeader
        title={isEditMode ? 'Edit Mechanic' : 'Add Mechanic'}
        breadcrumbs={[
          { label: 'Masters' },
          { label: 'Mechanics', path: ROUTES.ADMIN_MASTER_MECHANICS },
          { label: isEditMode ? 'Edit' : 'Add' },
        ]}
        actions={<BackButton to={ROUTES.ADMIN_MASTER_MECHANICS} label="Back to Mechanics" />}
      />

      <Card sx={{ p: { xs: 3, md: 4 }, borderRadius: 0, border: '1px solid #E5E7EB' }}>
        <FormProvider {...methods}>
          <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <Typography variant="subtitle1" fontWeight={700} color="primary" sx={{ mb: 2 }}>
              Mechanic Details
            </Typography>
            <Grid container spacing={2.5}>
              <Grid item xs={12} md={4}>
                <RHFTextField name="employeeCode" label="Employee Code" required />
              </Grid>
              <Grid item xs={12} md={4}>
                <RHFTextField name="fullName" label="Mechanic Name" required />
              </Grid>
              <Grid item xs={12} md={4}>
                <RHFTextField name="mobileNo" label="Mobile Number" />
              </Grid>
              <Grid item xs={12} md={4}>
                <RHFSelect
                  name="category"
                  label="Category"
                  options={[
                    { value: 'mechanical', label: 'Mechanical' },
                    { value: 'body-shop', label: 'Body Shop' },
                  ]}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <RHFTextField name="specialization" label="Specialization" />
              </Grid>
              <Grid item xs={12} md={4}>
                <RHFSelect
                  name="locationId"
                  label="Location"
                  options={[
                    { value: '', label: 'All Locations' },
                    ...locations.map((loc) => ({ value: String(loc.id), label: loc.locationName })),
                  ]}
                />
              </Grid>
            </Grid>

            <Typography variant="subtitle1" fontWeight={700} color="primary" sx={{ mt: 4, mb: 2 }}>
              Capacity & Opening Annual Vehicle Counts
            </Typography>
            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={6} md={2.4}>
                <RHFTextField name="maxVehicleLimit" label="Max Vehicles" type="number" required />
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <RHFTextField name="statsYear" label="Stats Year" type="number" required />
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <RHFTextField name="openingMonthlyCount" label="Opening Month Count" type="number" />
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <RHFTextField name="openingYearlyCount" label="Opening Year Count" type="number" />
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <RHFTextField name="totalCompletedCount" label="Opening Total Completed" type="number" />
              </Grid>
              <Grid item xs={12}>
                <RHFTextField name="notes" label="Notes" multiline rows={2} />
              </Grid>
              <Grid item xs={12}>
                <Controller
                  name="isActive"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} color="success" />}
                      label={field.value ? 'Active' : 'Inactive'}
                    />
                  )}
                />
              </Grid>
            </Grid>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 4 }}>
              <Button variant="outline" onClick={() => navigate(ROUTES.ADMIN_MASTER_MECHANICS)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                {isEditMode ? 'Update Mechanic' : 'Create Mechanic'}
              </Button>
            </Box>
          </Box>
        </FormProvider>
      </Card>
    </Box>
  );
}
