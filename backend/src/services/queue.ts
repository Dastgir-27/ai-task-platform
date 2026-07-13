import { redis } from '../db/redis';
import { env } from '../config/env';

// Tasks are published to a Redis Stream and consumed by the Python worker
// through a consumer group, which gives us acknowledgements and re-delivery
// of tasks whose worker died mid-processing.
export async function enqueueTask(taskId: string): Promise<void> {
  await redis.xadd(env.taskStream, '*', 'taskId', taskId);
}
