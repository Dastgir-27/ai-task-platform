import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, OPERATION_LABELS, type Task } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';

const POLL_INTERVAL_MS = 2000;

function formatTs(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '—';
}

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      setTask(await api.getTask(id));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load task');
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Keep polling while the task is queued or executing.
  useEffect(() => {
    if (!task || (task.status !== 'pending' && task.status !== 'running')) return;
    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [task, refresh]);

  async function handleRun() {
    if (!id) return;
    setError(null);
    try {
      setTask(await api.runTask(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run task');
    }
  }

  if (error && !task) {
    return (
      <div className="space-y-4">
        <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        <Link to="/" className="text-sm font-medium text-blue-600 hover:underline">
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  if (!task) {
    return <p className="text-sm text-slate-500">Loading task…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link to="/" className="text-sm font-medium text-blue-600 hover:underline">
            ← Back to dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">{task.title}</h1>
        </div>
        <button
          onClick={handleRun}
          disabled={task.status === 'running'}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
        >
          {task.status === 'success' || task.status === 'failed' ? 'Re-run task' : 'Run task'}
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-medium uppercase tracking-wide text-slate-500">Details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge status={task.status} />
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Operation</dt>
              <dd className="font-medium text-slate-900">{OPERATION_LABELS[task.operation]}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Created</dt>
              <dd className="text-slate-700">{formatTs(task.createdAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Queued</dt>
              <dd className="text-slate-700">{formatTs(task.queuedAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Started</dt>
              <dd className="text-slate-700">{formatTs(task.startedAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Finished</dt>
              <dd className="text-slate-700">{formatTs(task.finishedAt)}</dd>
            </div>
          </dl>

          <h2 className="mt-6 text-sm font-medium uppercase tracking-wide text-slate-500">
            Input text
          </h2>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-700">
            {task.inputText}
          </pre>

          <h2 className="mt-6 text-sm font-medium uppercase tracking-wide text-slate-500">Result</h2>
          {task.status === 'failed' && task.error ? (
            <pre className="mt-2 whitespace-pre-wrap rounded-md bg-red-50 p-3 text-sm text-red-700">
              {task.error}
            </pre>
          ) : (
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-700">
              {task.result ?? 'No result yet — run the task.'}
            </pre>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-medium uppercase tracking-wide text-slate-500">
            Execution logs
          </h2>
          {task.logs.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No log entries.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {task.logs.map((entry, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="shrink-0 font-mono text-xs text-slate-400">
                    {new Date(entry.ts).toLocaleTimeString()}
                  </span>
                  <span className="text-slate-700">{entry.message}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
