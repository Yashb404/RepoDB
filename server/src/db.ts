import mongoose from 'mongoose';

// On serverless, one module instance can serve many requests. Cache the connection
// promise so we connect once per instance, and clear it on failure so the next request retries.
let connecting: Promise<typeof mongoose> | null = null;

export function connectDb(uri: string): Promise<typeof mongoose> {
  if (!connecting) {
    connecting = mongoose
      .connect(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5_000 })
      .catch((err: unknown) => {
        connecting = null;
        throw err;
      });
  }
  return connecting;
}

export async function pingDb(): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Not connected');
  await db.admin().ping();
}

export async function disconnectDb(): Promise<void> {
  connecting = null;
  await mongoose.disconnect();
}
