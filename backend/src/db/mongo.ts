import mongoose from 'mongoose';
import { env } from '../config/env';

export async function connectMongo(): Promise<void> {
  mongoose.connection.on('error', (err) => {
    console.error('[mongo] connection error:', err.message);
  });
  await mongoose.connect(env.mongoUri);
  console.log('[mongo] connected');
}

export function mongoReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}
