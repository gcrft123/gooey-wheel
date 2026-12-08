#!/bin/bash
# Downloads the Mixkit music track and sound effects that mix.py uses, then cuts the music.
set -e
cd "$(dirname "$0")"
mkdir -p cand sfx/mixkit
[ -f cand/371.mp3 ] || curl -fsSL "https://assets.mixkit.co/music/371/371.mp3" -o cand/371.mp3
for id in 2997 3000 732 1461 1464 168 1471 1489 1492 1490 2608 166; do
  [ -f sfx/mixkit/$id.mp3 ] || curl -fsSL "https://assets.mixkit.co/active_storage/sfx/$id/$id-preview.mp3" -o sfx/mixkit/$id.mp3
done
python3 cut_music.py
