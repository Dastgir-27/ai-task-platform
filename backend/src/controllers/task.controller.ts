import { Request, Response } from 'express';
import { z } from 'zod';
import { Task, OPERATIONS, TASK_STATUSES } from '../models/Task';
import { enqueueTask } from '../services/queue';
import { ApiError } from '../middleware/errorHandler';

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  inputText: z.string().min(1).max(10000),
  operation: z.enum(OPERATIONS),
});

const listQuerySchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function createTask(req: Request, res: Response): Promise<void> {
  const data = createTaskSchema.parse(req.body);

  const task = await Task.create({
    ...data,
    user: req.userId,
    status: 'pending',
    logs: [{ ts: new Date(), message: 'Task created' }],
  });

  res.status(201).json(task);
}

export async function listTasks(req: Request, res: Response): Promise<void> {
  const { status, page, limit } = listQuerySchema.parse(req.query);

  const filter: Record<string, unknown> = { user: req.userId };
  if (status) filter.status = status;

  const [items, total] = await Promise.all([
    Task.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Task.countDocuments(filter),
  ]);

  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}

export async function getTask(req: Request, res: Response): Promise<void> {
  const task = await Task.findOne({ _id: req.params.id, user: req.userId });
  if (!task) {
    throw new ApiError(404, 'Task not found');
  }
  res.json(task);
}

export async function runTask(req: Request, res: Response): Promise<void> {
  const task = await Task.findOne({ _id: req.params.id, user: req.userId });
  if (!task) {
    throw new ApiError(404, 'Task not found');
  }
  if (task.status === 'running') {
    throw new ApiError(409, 'Task is already running');
  }

  task.status = 'pending';
  task.result = null;
  task.error = null;
  task.startedAt = null;
  task.finishedAt = null;
  task.queuedAt = new Date();
  task.logs.push({ ts: new Date(), message: 'Task queued for execution' });
  await task.save();

  await enqueueTask(task.id);

  res.status(202).json(task);
}

export async function deleteTask(req: Request, res: Response): Promise<void> {
  const task = await Task.findOne({ _id: req.params.id, user: req.userId });
  if (!task) {
    throw new ApiError(404, 'Task not found');
  }
  if (task.status === 'running') {
    throw new ApiError(409, 'Cannot delete a running task');
  }
  await task.deleteOne();
  res.status(204).send();
}
