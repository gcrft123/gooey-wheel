# Gooey film source

Renders `gooey-20s-*.mp4`: a 20-second, 3840 × 2160, 60 fps film with a stereo soundtrack.

## Layout

| Path | Contents |
| --- | --- |
| `film/scene.js` | The film as a function of time. Every cue is on the music's beat grid: `B(n)` is beat n at 130 BPM, the drop is beat 8, the final hit is beat 40 |
| `film/engine.js` | WebGL2 renderer: goo layers (a port of the shader in `Sources/GooeyWheel/GooRenderer.swift`), sprites, backgrounds, motion blur by averaging subframes |
| `film/lib.js` | Easing, closed-form springs, the frame builder |
| `film/render.mjs` | Drives a headless Chrome and writes stills or pipes frames to ffmpeg |
| `film/tools/export_assets.swift` | Writes SF Symbols and SF Rounded text glyphs as PNGs, listed in `film/assets_spec.json` |
| `audio/mix.py` | Places the sound effects on the cues and mixes them with the music cut |
| `audio/fetch_audio.sh` | Downloads the Mixkit track and effects, which aren't in the repository, and runs `cut_music.py` |
| `audio/cut_music.py` | Cuts the 20 s of music that `mix.py` reads |

## Rendering

```sh
cd film
npm install
swiftc -O tools/export_assets.swift -o tools/export_assets
mkdir -p assets out/v && ./tools/export_assets assets_spec.json assets

./sheet.sh overview 0 20 0.25 8 480 270 4     # contact sheet in out/overview.jpg
./strip.sh drop 3.5 4.5                       # every 30 fps frame of a stretch

FFARGS="-c:v libx264 -preset ultrafast -crf 6 -pix_fmt yuv444p" \
  node render.mjs video out/v/master.mkv 3840 2160 60 12 0 20   # about 20 minutes on an M2 Max

(cd ../audio && ./fetch_audio.sh && python3 mix.py && ffmpeg -y -i mix_pre.wav \
  -af "volume=1.5dB,alimiter=limit=0.80:attack=3:release=50:level=disabled" -c:a pcm_s24le soundtrack.wav)
./encode.sh out/v/master.mkv ../audio/soundtrack.wav out/v/gooey.mp4 20
```

`render.mjs` uses `/Applications/Google Chrome.app` with its own profile folder. Set `CHROME` to use another build.

## Music cut

`audio/cut_music.py` writes `audio/music_cut_raw.npy`, 20 s of `audio/cand/371.mp3` at 48 kHz: source 25.847 s to 44.308 s (two bars before the drop and the eight after it), then source 59.078 s onward for the closing chord, joined with a 6 ms crossfade.

## Credits

- Music: "Cat Walk" by Arulo, from Mixkit, under the Mixkit Stock Music Free License.
- Sound effects: Mixkit, under the Mixkit Sound Effects Free License, and Kenney's Interface Sounds, CC0 (in `audio/sfx/kenney`).

The Mixkit files are downloaded, not committed: the Mixkit licenses cover use inside a video, not handing out the files themselves.
