import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { socket, connectSocket } from '../socket/socket';
import useAuthStore from '../store/useAuthStore';

const JOB_CARD_EVENTS = [
  'jobCardStatusChanged',
  'jobCardQueueUpdate',
  'queueUpdate',
  'stage-completed',
];

const GATE_ENTRY_EVENTS = [
  'gate-entry-assigned',
  'gate-entry-updated',
];

const ADDITIONAL_WORK_EVENTS = [
  'additional-work-updated',
];

const JOB_CARD_INVALIDATION_KEYS = [
  ['dashboard'],
  ['job-cards'],
  ['assign-mechanic-queue'],
  ['assignment-bays'],
  ['approvals'],
  ['mechanics-dropdown'],
  ['job-card-edit-mechanics'],
  ['admin-mechanics'],
];

const GATE_ENTRY_INVALIDATION_KEYS = [
  ['dashboard'],
  ['vehicles'],
  ['job-cards'],
];

const ADDITIONAL_WORK_INVALIDATION_KEYS = [
  ['dashboard'],
  ['job-cards'],
  ['approvals'],
  ['assign-mechanic-queue'],
];

export const useRealtimeSync = () => {
  const { user, isAuthenticated } = useAuthStore();
  const queryClient = useQueryClient();
  const pendingTimersRef = useRef({});

  const userId = user?.id || user?.userId || null;
  const locationId = user?.locationId || user?.location_id || user?.branchId || null;

  useEffect(() => {
    if (!isAuthenticated && !userId) return;

    connectSocket();

    const joinRooms = () => {
      if (userId) {
        socket.emit('join_user_room', userId);
      }
      if (locationId) {
        socket.emit('join_location_room', locationId);
      }
    };

    const scheduleInvalidation = (groupKey, queryKeys) => {
      if (pendingTimersRef.current[groupKey]) {
        clearTimeout(pendingTimersRef.current[groupKey]);
      }

      pendingTimersRef.current[groupKey] = setTimeout(() => {
        queryKeys.forEach((queryKey) => {
          queryClient.invalidateQueries({ queryKey });
        });
        delete pendingTimersRef.current[groupKey];
      }, 300);
    };

    const handleJobCardSync = () => scheduleInvalidation('jobCards', JOB_CARD_INVALIDATION_KEYS);
    const handleGateEntrySync = () => scheduleInvalidation('gateEntries', GATE_ENTRY_INVALIDATION_KEYS);
    const handleAdditionalWorkSync = () => scheduleInvalidation('additionalWork', ADDITIONAL_WORK_INVALIDATION_KEYS);
    const handleMechanicsSync = () => scheduleInvalidation('mechanics', [['mechanics-dropdown'], ['job-card-edit-mechanics'], ['admin-mechanics']]);

    joinRooms();
    socket.on('connect', joinRooms);
    JOB_CARD_EVENTS.forEach((event) => socket.on(event, handleJobCardSync));
    GATE_ENTRY_EVENTS.forEach((event) => socket.on(event, handleGateEntrySync));
    ADDITIONAL_WORK_EVENTS.forEach((event) => socket.on(event, handleAdditionalWorkSync));
    socket.on('mechanics-updated', handleMechanicsSync);

    return () => {
      socket.off('connect', joinRooms);
      JOB_CARD_EVENTS.forEach((event) => socket.off(event, handleJobCardSync));
      GATE_ENTRY_EVENTS.forEach((event) => socket.off(event, handleGateEntrySync));
      ADDITIONAL_WORK_EVENTS.forEach((event) => socket.off(event, handleAdditionalWorkSync));
      socket.off('mechanics-updated', handleMechanicsSync);

      Object.values(pendingTimersRef.current).forEach((timerId) => clearTimeout(timerId));
      pendingTimersRef.current = {};
    };
  }, [isAuthenticated, userId, locationId, queryClient]);
};
