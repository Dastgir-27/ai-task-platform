import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';
import { createTask, deleteTask, getTask, listTasks, runTask } from '../controllers/task.controller';

export const taskRoutes = Router();

taskRoutes.use(requireAuth);

taskRoutes.post('/', asyncHandler(createTask));
taskRoutes.get('/', asyncHandler(listTasks));
taskRoutes.get('/:id', asyncHandler(getTask));
taskRoutes.post('/:id/run', asyncHandler(runTask));
taskRoutes.delete('/:id', asyncHandler(deleteTask));
