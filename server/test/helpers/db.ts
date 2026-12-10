import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/db.js';

// A real mongod process per test file, not a mock.
let mongo: MongoMemoryServer | null = null;

export async function startDb(): Promise<string> {
  mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri();
  await connectDb(uri);
  return uri;
}

export async function stopDb(): Promise<void> {
  await disconnectDb();
  await mongo?.stop();
  mongo = null;
}

/** Empty every collection but keep indexes, so each test starts clean. */
export async function clearDb(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
