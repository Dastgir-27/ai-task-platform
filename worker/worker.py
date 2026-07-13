"""Background worker: consumes tasks from a Redis Stream and processes them.

Reliability model:
- Tasks are read through a consumer group (XREADGROUP), so each message is
  delivered to exactly one worker and stays in the pending entries list (PEL)
  until acknowledged.
- A message is XACKed only after its final status (success/failed) has been
  persisted to MongoDB. If a worker crashes mid-task, XAUTOCLAIM re-delivers
  the stale message to a live worker.
- A heartbeat file is touched on every loop iteration; the Kubernetes
  liveness probe checks its freshness.
"""

import logging
import os
import signal
import socket
import time
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

import redis
from bson import ObjectId
from bson.errors import InvalidId
from pymongo import MongoClient
from redis.exceptions import ResponseError

from operations import OPERATIONS

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017/ai-task-platform")
STREAM_KEY = os.environ.get("TASK_STREAM", "tasks:stream")
GROUP_NAME = os.environ.get("TASK_GROUP", "task-workers")
CONSUMER_NAME = f"{socket.gethostname()}-{os.getpid()}"
BLOCK_MS = int(os.environ.get("BLOCK_MS", "5000"))
CLAIM_IDLE_MS = int(os.environ.get("CLAIM_IDLE_MS", "60000"))
HEARTBEAT_FILE = Path(os.environ.get("HEARTBEAT_FILE", "/tmp/worker-heartbeat"))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger("worker")

running = True


def handle_signal(signum, _frame):
    global running
    log.info("received signal %s, finishing current task then exiting", signum)
    running = False


def now() -> datetime:
    return datetime.now(timezone.utc)


def heartbeat() -> None:
    try:
        HEARTBEAT_FILE.touch()
    except OSError:
        pass


def ensure_group(r: redis.Redis) -> None:
    try:
        r.xgroup_create(STREAM_KEY, GROUP_NAME, id="0", mkstream=True)
        log.info("created consumer group %s on %s", GROUP_NAME, STREAM_KEY)
    except ResponseError as exc:
        if "BUSYGROUP" not in str(exc):
            raise


def append_log(tasks, task_id: ObjectId, message: str) -> None:
    tasks.update_one(
        {"_id": task_id},
        {"$push": {"logs": {"ts": now(), "message": message}}},
    )


def process_message(tasks, entry_id: str, fields: dict) -> None:
    raw_id = fields.get("taskId")
    try:
        task_id = ObjectId(raw_id)
    except (InvalidId, TypeError):
        log.warning("dropping message %s with invalid taskId %r", entry_id, raw_id)
        return

    task = tasks.find_one({"_id": task_id})
    if task is None:
        log.warning("task %s no longer exists, dropping message %s", raw_id, entry_id)
        return

    log.info("processing task %s (%s)", raw_id, task.get("operation"))
    tasks.update_one(
        {"_id": task_id},
        {"$set": {"status": "running", "startedAt": now(), "updatedAt": now()}},
    )
    append_log(tasks, task_id, f"Picked up by worker {CONSUMER_NAME}")

    try:
        operation = task.get("operation")
        handler = OPERATIONS.get(operation)
        if handler is None:
            raise ValueError(f"Unsupported operation: {operation}")

        append_log(tasks, task_id, f"Executing operation '{operation}'")
        started = perf_counter()
        result = handler(task.get("inputText", ""))
        duration_ms = (perf_counter() - started) * 1000

        tasks.update_one(
            {"_id": task_id},
            {"$set": {
                "status": "success",
                "result": result,
                "error": None,
                "finishedAt": now(),
                "updatedAt": now(),
            }},
        )
        append_log(tasks, task_id, f"Completed successfully in {duration_ms:.2f} ms")
        log.info("task %s completed in %.2f ms", raw_id, duration_ms)
    except Exception as exc:  # noqa: BLE001 - any failure marks the task failed
        tasks.update_one(
            {"_id": task_id},
            {"$set": {
                "status": "failed",
                "error": str(exc),
                "finishedAt": now(),
                "updatedAt": now(),
            }},
        )
        append_log(tasks, task_id, f"Failed: {exc}")
        log.exception("task %s failed", raw_id)


def main() -> None:
    signal.signal(signal.SIGTERM, handle_signal)
    signal.signal(signal.SIGINT, handle_signal)

    r = redis.from_url(REDIS_URL, decode_responses=True)
    mongo = MongoClient(MONGO_URI)
    db = mongo.get_default_database("ai-task-platform")
    tasks = db.tasks

    ensure_group(r)
    log.info("worker %s consuming stream=%s group=%s", CONSUMER_NAME, STREAM_KEY, GROUP_NAME)

    while running:
        heartbeat()
        try:
            # Recover messages stuck in another (dead) consumer's PEL.
            claimed = r.xautoclaim(
                STREAM_KEY, GROUP_NAME, CONSUMER_NAME,
                min_idle_time=CLAIM_IDLE_MS, start_id="0-0", count=10,
            )
            for entry_id, fields in claimed[1]:
                log.info("reclaimed stale message %s", entry_id)
                process_message(tasks, entry_id, fields)
                r.xack(STREAM_KEY, GROUP_NAME, entry_id)

            response = r.xreadgroup(
                GROUP_NAME, CONSUMER_NAME, {STREAM_KEY: ">"},
                count=1, block=BLOCK_MS,
            )
            for _stream, entries in response or []:
                for entry_id, fields in entries:
                    process_message(tasks, entry_id, fields)
                    r.xack(STREAM_KEY, GROUP_NAME, entry_id)
        except redis.exceptions.ConnectionError as exc:
            log.error("redis unavailable (%s), retrying in 5s", exc)
            time.sleep(5)

    log.info("worker %s stopped", CONSUMER_NAME)


if __name__ == "__main__":
    main()
