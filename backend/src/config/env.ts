const required = (name: string, fallback?: string): string => {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const isProduction = process.env.NODE_ENV === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(process.env.PORT ?? 5000),
  mongoUri: required('MONGO_URI', 'mongodb://localhost:27017/ai-task-platform'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),
  // In production the secret must come from the environment (K8s Secret); the
  // fallback exists only so local dev works out of the box.
  jwtSecret: required('JWT_SECRET', isProduction ? undefined : 'dev-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  taskStream: process.env.TASK_STREAM ?? 'tasks:stream',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
};
