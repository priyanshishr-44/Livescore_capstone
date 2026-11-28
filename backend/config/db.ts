import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.ts';

let memoryServer: MongoMemoryServer | null = null;

let activeDbMode: 'connecting' | 'remote' | 'local' | 'error' = 'connecting';
let lastRemoteError: string | null = null;

function redactCredentials(msg: string): string {
  return msg.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@');
}

export function getDatabaseStatus() {
  return {
    dbMode: activeDbMode,
    readyState: mongoose.connection.readyState,
    dbName: mongoose.connection.name || null,
    dbHost: mongoose.connection.host || null,
    remoteConfigured: Boolean(env.mongoUri),
    lastRemoteError,
  };
}

async function startLocalMongo(): Promise<string> {
  const dbPath = path.resolve(process.cwd(), '.mongodb-data');
  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(dbPath, { recursive: true });
  }
  memoryServer = await MongoMemoryServer.create({
    instance: {
      dbPath,
      storageEngine: 'wiredTiger',
    },
  });
  return memoryServer.getUri('livescore');
}

function extractDbNameFromUri(uri: string): string | undefined {
  const withoutQuery = uri.split('?')[0];
  const match = withoutQuery.match(/mongodb(?:\+srv)?:\/\/[^/]+\/(.+)$/i);
  const name = match?.[1]?.trim();
  return name || undefined;
}

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);

  if (env.mongoUri) {
    console.log('[DB] Connecting to configured MONGODB_URI');
    const uriDbName = extractDbNameFromUri(env.mongoUri);
    try {
      await mongoose.connect(env.mongoUri, {
        ...(uriDbName ? {} : { dbName: 'livescore' }),
        autoIndex: true,
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
      });

      // Verify read/write database name casing against Atlas cluster
      try {
        await mongoose.connection.db?.listCollections().toArray();
      } catch (dbCheckErr: unknown) {
        const msg = dbCheckErr instanceof Error ? dbCheckErr.message : String(dbCheckErr);
        const caseMatch = msg.match(/already have:\s*\[([^\]]+)\]/i);
        if (caseMatch && caseMatch[1]) {
          const existingDbName = caseMatch[1];
          await mongoose.disconnect();
          await mongoose.connect(env.mongoUri, {
            dbName: existingDbName,
            autoIndex: true,
            serverSelectionTimeoutMS: 8000,
            connectTimeoutMS: 8000,
          });
        } else {
          throw dbCheckErr;
        }
      }

      activeDbMode = 'remote';
      lastRemoteError = null;
      console.log(
        `[DB] Mongoose connected to remote cluster (${mongoose.connection.host} / ${mongoose.connection.name})`
      );
      return;
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const safeMessage = redactCredentials(rawMessage);
      activeDbMode = 'error';
      lastRemoteError = safeMessage;
      console.error(`[DB] Remote MONGODB_URI connection failed: ${safeMessage}`);
      throw new Error(safeMessage);
    }
  }

  const localUri = await startLocalMongo();
  await mongoose.connect(localUri, { autoIndex: true });
  activeDbMode = 'local';
  console.log(`[DB] Mongoose connected to persistent local MongoDB (${mongoose.connection.name})`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
