#!/usr/bin/env bash
# Превью каталога и веб-версии рендеров из renders/<model>/*.png (нужен FFmpeg).
#   bash scripts/make_previews.sh [model]
set -euo pipefail
cd "$(dirname "$0")/.."
FF="${FFMPEG:-$(command -v ffmpeg || ls -d "$LOCALAPPDATA"/Microsoft/WinGet/Packages/Gyan.FFmpeg*/ffmpeg-*/bin/ffmpeg.exe 2>/dev/null | head -1)}"
mkdir -p models/previews renders/web
for dir in renders/*/; do
  m=$(basename "$dir"); [ "$m" = web ] && continue
  [ -n "${1:-}" ] && [ "$1" != "$m" ] && continue
  mkdir -p "renders/web/$m"
  for f in "$dir"*.png; do
    b=$(basename "$f" .png)
    "$FF" -y -loglevel error -i "$f" -vf "scale=1000:-1" -c:v libwebp -quality 82 "renders/web/$m/$b.webp"
  done
  for v in white brand kraft; do
    src="$dir${v}_threequarter.png"
    [ -f "$src" ] && "$FF" -y -loglevel error -i "$src" -vf "crop=iw*0.84:ih*0.84,scale=720:720" -c:v libwebp -quality 84 "models/previews/${m}_${v}.webp"
  done
  echo "previews: $m"
done
