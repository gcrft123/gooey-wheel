# Cuts 20 s out of "Cat Walk": two bars before the drop and the eight after it, then the
# breakdown's first chord as the ending. Writes music_cut_raw.npy for mix.py.
import os, subprocess, numpy as np
SR = 48000
here = os.path.dirname(os.path.abspath(__file__))
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', here + '/cand/371.mp3', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
per = 60/129.998                      # one beat; the track's beats fall on multiples of it
s = lambda t: int(round(t*SR))
drop, ending = 64*per, 128*per        # 29.539 s and 59.078 s in the source
xf = s(0.006)
a = x[s(drop - 8*per):s(drop + 32*per) + xf].copy()
e = x[s(ending):s(ending) + s(20 - 40*per) + SR].copy()
w = np.linspace(0, 1, xf)[:, None]
out = np.concatenate([a[:-xf], a[-xf:]*(1-w) + e[:xf]*w, e[xf:]])[:s(20.0)]
fi = s(0.004); out[:fi] *= np.linspace(0, 1, fi)[:, None]
np.save(here + '/music_cut_raw.npy', out)
print('wrote music_cut_raw.npy', len(out)/SR, 's')
