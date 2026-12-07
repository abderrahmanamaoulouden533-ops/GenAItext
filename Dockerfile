# syntax=docker/dockerfile:1.7

FROM python:3.11-slim

WORKDIR /app

# Dépendances système minimales (curl pour le healthcheck, build-essential pour certaines wheels)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# --- PyTorch CPU en premier (gros paquet, timeout très large) ---
# On utilise un cache BuildKit pour éviter de re-télécharger à chaque rebuild.
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --no-cache-dir \
    --timeout 1800 \
    --retries 20 \
    torch --index-url https://download.pytorch.org/whl/cpu

# --- Reste des dépendances ---
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --no-cache-dir \
    --timeout 600 \
    --retries 10 \
    -r requirements.txt

# --- Code applicatif ---
COPY . .

EXPOSE 8000

# Utilisateur non-root (bonne pratique sécurité)
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER appuser

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]