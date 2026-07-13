# ---- build: install dependencies into an isolated prefix ----
FROM python:3.13-slim AS build
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# ---- runtime ----
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY --from=build /install /usr/local
COPY worker.py operations.py ./
RUN useradd --create-home --uid 10001 worker
USER worker
CMD ["python", "worker.py"]
