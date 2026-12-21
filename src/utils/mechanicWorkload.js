export const DEFAULT_MAX_MECHANIC_VEHICLES = 3;

export const getMechanicWorkloadMeta = (mechanic, { allowCurrent = false } = {}) => {
  const activeCount = Number(mechanic?.activeJobCount || 0);
  const maxLimit = Number(mechanic?.maxVehicleLimit || DEFAULT_MAX_MECHANIC_VEHICLES);
  const rawIsFull = Boolean(mechanic?.isAtCapacity) || activeCount >= maxLimit;
  const isFull = !allowCurrent && rawIsFull;
  const isBusy = activeCount > 0 && !rawIsFull;

  const statusText = mechanic?.availabilityLabel || (
    rawIsFull
      ? `Full (${activeCount}/${maxLimit})`
      : activeCount > 0
        ? `${activeCount}/${maxLimit} vehicles`
        : `Available (0/${maxLimit})`
  );

  const chipColors = rawIsFull
    ? { bgcolor: '#FEE2E2', color: '#B91C1C', borderColor: '#FCA5A5' }
    : isBusy
      ? { bgcolor: '#FEF3C7', color: '#B45309', borderColor: '#FCD34D' }
      : { bgcolor: '#DCFCE7', color: '#15803D', borderColor: '#86EFAC' };

  const monthlyCount = Number(mechanic?.monthlyVehicleCount ?? 0);
  const yearlyCount = Number(mechanic?.yearlyVehicleCount ?? 0);
  const periodSummary = `Month: ${monthlyCount} · Year: ${yearlyCount}`;

  return {
    activeCount,
    maxLimit,
    rawIsFull,
    isFull,
    isBusy,
    statusText,
    chipColors,
    monthlyCount,
    yearlyCount,
    periodSummary,
  };
};
