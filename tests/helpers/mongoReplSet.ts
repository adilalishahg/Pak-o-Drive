import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let replSet: MongoMemoryReplSet | null = null;

/**
 * Starts an ephemeral single-node MongoDB replica set so multi-document ACID
 * transactions work identically to MongoDB Atlas during integration tests.
 * Never reads or connects to process.env.MONGODB_URI from .env.
 */
export async function startTestReplicaSet(): Promise<string> {
  if (!replSet) {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
  }
  const uri = replSet.getUri('pakodrive_phase1_test');
  process.env.MONGODB_URI = uri;

  if (global.mongoose) {
    global.mongoose.conn = null;
    global.mongoose.promise = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  await mongoose.connect(uri);
  return uri;
}

export async function clearTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 1) return;
  const collections = await mongoose.connection.db!.collections();
  for (const col of collections) {
    await col.deleteMany({});
  }
}

export async function stopTestReplicaSet(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (global.mongoose) {
    global.mongoose.conn = null;
    global.mongoose.promise = null;
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
