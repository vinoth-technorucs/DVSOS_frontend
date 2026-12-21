import { useEffect, useCallback, useRef } from 'react';
import { socket, connectSocket } from '../socket/socket';
import useAuthStore from '../store/useAuthStore';

const SOCKET_EVENTS = {
  VEHICLE_CREATED: 'vehicle-created',
  VEHICLE_UPDATED: 'vehicle-updated',
  VEHICLE_STATUS_UPDATED: 'vehicle-status-updated',
  JOBCARD_CREATED: 'jobcard-created',
  APPROVAL_RECEIVED: 'approval-received',
  APPROVAL_APPROVED: 'approval-approved',
  APPROVAL_REJECTED: 'approval-rejected',
  NOTIFICATION_CREATED: 'notification-created',
};

export const useSocket = (handlers = {}) => {
  const { isAuthenticated } = useAuthStore();
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!isAuthenticated) return;
    connectSocket();

    const eventNames = Object.keys(handlersRef.current);
    const wrappedHandlers = eventNames.map((event) => {
      const listener = (...args) => {
        handlersRef.current[event]?.(...args);
      };
      socket.on(event, listener);
      return [event, listener];
    });

    return () => {
      wrappedHandlers.forEach(([event, listener]) => {
        socket.off(event, listener);
      });
    };
  }, [isAuthenticated]);

  const emit = useCallback((event, data) => {
    socket.emit(event, data);
  }, []);

  return { socket, emit, SOCKET_EVENTS };
};

export { SOCKET_EVENTS };
