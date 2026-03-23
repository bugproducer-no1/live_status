FROM node:20-alpine AS frontend-builder

LABEL stage="frontend-builder"

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci --only=production=false

COPY frontend/ ./
RUN npm run build && \
    rm -rf node_modules

FROM python:3.12-alpine AS backend-builder

LABEL stage="backend-builder"

WORKDIR /app

RUN apk add --no-cache \
    gcc \
    musl-dev \
    libffi-dev

COPY requirements.txt ./
RUN pip install --no-cache-dir --target=/app/deps -r requirements.txt

FROM python:3.12-alpine

LABEL maintainer="VPN Live Team"
LABEL description="VPN Node Management System"
LABEL version="1.0.0"

WORKDIR /app

RUN apk add --no-cache curl && \
    adduser -D -u 1000 appuser

COPY --from=backend-builder /app/deps /usr/local/lib/python3.12/site-packages

RUN mkdir -p /app/backend && \
    touch /app/backend/__init__.py

COPY backend/main.py ./backend/
COPY init.sql ./

COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV DB_PATH=/data/vpn.db

RUN mkdir -p /data && chown -R appuser:appuser /app /data

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/api/nodes?page=1&page_size=1 || exit 1

CMD ["python", "-m", "uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
