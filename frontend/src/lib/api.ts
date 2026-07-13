const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

export const OPERATIONS = ['uppercase', 'lowercase', 'reverse', 'wordcount'] as const;
export type Operation = (typeof OPERATIONS)[number];

export const OPERATION_LABELS: Record<Operation, string> = {
  uppercase: 'Uppercase',
  lowercase: 'Lowercase',
  reverse: 'Reverse String',
  wordcount: 'Word Count',
};

export type TaskStatus = 'pending' | 'running' | 'success' | 'failed';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface TaskLog {
  ts: string;
  message: string;
}

export interface Task {
  _id: string;
  title: string;
  inputText: string;
  operation: Operation;
  status: TaskStatus;
  result: string | null;
  error: string | null;
  logs: TaskLog[];
  queuedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskListResponse {
  items: Task[];
  total: number;
  page: number;
  pages: number;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  const token = localStorage.getItem('token');
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // Non-JSON response body (e.g. rate limiter text) — fall through.
  }

  if (!res.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(res.status, message);
  }

  return body as T;
}

export const api = {
  register: (data: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request<{ user: User }>('/auth/me'),
  createTask: (data: { title: string; inputText: string; operation: Operation }) =>
    request<Task>('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  listTasks: (params?: { status?: TaskStatus; page?: number }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    const qs = query.toString();
    return request<TaskListResponse>(`/tasks${qs ? `?${qs}` : ''}`);
  },
  getTask: (id: string) => request<Task>(`/tasks/${id}`),
  runTask: (id: string) => request<Task>(`/tasks/${id}/run`, { method: 'POST' }),
  deleteTask: (id: string) => request<void>(`/tasks/${id}`, { method: 'DELETE' }),
};
