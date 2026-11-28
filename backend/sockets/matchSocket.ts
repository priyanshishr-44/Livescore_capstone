import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function initializeSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    socket.join('dashboard:live');

    socket.on('match:join', (matchId: string) => {
      if (typeof matchId === 'string' && /^[a-f\d]{24}$/i.test(matchId)) {
        socket.join(`match:${matchId}`);
      }
    });

    socket.on('match:leave', (matchId: string) => {
      if (typeof matchId === 'string' && /^[a-f\d]{24}$/i.test(matchId)) {
        socket.leave(`match:${matchId}`);
      }
    });
  });

  ioInstance = io;
  return io;
}

export function getSocketIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitMatchUpdate(matchId: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('match:updated', payload);
  ioInstance.to('dashboard:live').emit('dashboard:match_updated', payload);
}

export function emitMatchDeleted(matchId: string): void {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('match:deleted', { matchId });
  ioInstance.to('dashboard:live').emit('dashboard:match_deleted', { matchId });
}

export function emitTournamentUpdated(payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to('dashboard:live').emit('dashboard:tournament_updated', payload);
}

export function emitNotificationEvent(payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to('dashboard:live').emit('notification:new', payload);
}
