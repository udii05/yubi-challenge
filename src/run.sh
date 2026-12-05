#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${PRAMAAN_IMAGE:-pramaan-2.0}-demo"

echo "Pramaan 2.0 — building the lightweight demo target from ${ROOT}"
docker build --target demo -t "${IMAGE}" "${ROOT}"

echo "Pramaan 2.0 — running the one-command proof"
docker run --rm "${IMAGE}"
