#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if [ ! -f "client/dist/index.html" ]; then
  echo "[1/2] Building React frontend..."
  npm --prefix client run build
fi

echo "[2/2] Starting GB HotDog server on 0.0.0.0:${PORT:-3005}..."
NODE_ENV=production node server/src/index.js
