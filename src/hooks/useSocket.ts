import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Match, NotificationItem, Tournament } from '../types/index.ts';

let sharedSocket: Socket | null = null;

function getSharedSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io('/', {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
    });
  }
  return sharedSocket;
}

export function useMatchSocket(
  matchId: string | undefined,
  onMatchUpdate: (updatedMatch: Match) => void,
  onMatchDeleted?: () => void
) {
  const [connected, setConnected] = useState(false);
  const callbackRef = useRef(onMatchUpdate);
  const deleteRef = useRef(onMatchDeleted);
  callbackRef.current = onMatchUpdate;
  deleteRef.current = onMatchDeleted;

  useEffect(() => {
    const socket = getSharedSocket();

    const handleConnect = () => {
      setConnected(true);
      if (matchId) {
        socket.emit('match:join', matchId);
      }
    };
    const handleDisconnect = () => setConnected(false);
    const handleUpdate = (payload: Match) => {
      if (!matchId || payload._id === matchId) {
        callbackRef.current(payload);
      }
    };
    const handleDeleted = (payload: { matchId: string }) => {
      if (!matchId || payload?.matchId === matchId) {
        deleteRef.current?.();
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('match:updated', handleUpdate);
    socket.on('match:deleted', handleDeleted);

    if (socket.connected) {
      setConnected(true);
      if (matchId) socket.emit('match:join', matchId);
    }

    return () => {
      if (matchId) {
        socket.emit('match:leave', matchId);
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('match:updated', handleUpdate);
      socket.off('match:deleted', handleDeleted);
    };
  }, [matchId]);

  return { connected };
}

export function useDashboardSocket(
  onMatchUpdated: (match: Match) => void,
  onNotification?: (note: NotificationItem) => void,
  onMatchDeleted?: (matchId: string) => void,
  onTournamentUpdated?: (tournament: Tournament) => void
) {
  const matchCbRef = useRef(onMatchUpdated);
  const noteCbRef = useRef(onNotification);
  const deleteCbRef = useRef(onMatchDeleted);
  const tournamentCbRef = useRef(onTournamentUpdated);
  matchCbRef.current = onMatchUpdated;
  noteCbRef.current = onNotification;
  deleteCbRef.current = onMatchDeleted;
  tournamentCbRef.current = onTournamentUpdated;

  useEffect(() => {
    const socket = getSharedSocket();
    const handleMatch = (m: Match) => matchCbRef.current(m);
    const handleNote = (n: NotificationItem) => noteCbRef.current?.(n);
    const handleDeleted = (payload: { matchId: string }) => {
      if (payload?.matchId) deleteCbRef.current?.(payload.matchId);
    };
    const handleTournament = (t: Tournament) => tournamentCbRef.current?.(t);

    socket.on('dashboard:match_updated', handleMatch);
    socket.on('notification:new', handleNote);
    socket.on('dashboard:match_deleted', handleDeleted);
    socket.on('dashboard:tournament_updated', handleTournament);

    return () => {
      socket.off('dashboard:match_updated', handleMatch);
      socket.off('notification:new', handleNote);
      socket.off('dashboard:match_deleted', handleDeleted);
      socket.off('dashboard:tournament_updated', handleTournament);
    };
  }, []);
}
