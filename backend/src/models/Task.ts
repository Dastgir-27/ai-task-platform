import { Schema, model, Document, Types } from 'mongoose';

export const OPERATIONS = ['uppercase', 'lowercase', 'reverse', 'wordcount'] as const;
export type Operation = (typeof OPERATIONS)[number];

export const TASK_STATUSES = ['pending', 'running', 'success', 'failed'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface ITaskLog {
  ts: Date;
  message: string;
}

export interface ITask extends Document {
  id: string;
  user: Types.ObjectId;
  title: string;
  inputText: string;
  operation: Operation;
  status: TaskStatus;
  result: string | null;
  error: string | null;
  logs: ITaskLog[];
  queuedAt: Date | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const taskLogSchema = new Schema<ITaskLog>(
  {
    ts: { type: Date, required: true },
    message: { type: String, required: true },
  },
  { _id: false },
);

const taskSchema = new Schema<ITask>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    inputText: { type: String, required: true, maxlength: 10000 },
    operation: { type: String, enum: OPERATIONS, required: true },
    status: { type: String, enum: TASK_STATUSES, default: 'pending' },
    result: { type: String, default: null },
    error: { type: String, default: null },
    logs: { type: [taskLogSchema], default: [] },
    queuedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Dashboard queries: a user's tasks newest-first, optionally filtered by status.
taskSchema.index({ user: 1, createdAt: -1 });
taskSchema.index({ user: 1, status: 1, createdAt: -1 });

export const Task = model<ITask>('Task', taskSchema);
