# Builds the film's soundtrack: the 20 s music cut plus sound effects placed on the animation's cues.
import subprocess, numpy as np, wave, os
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000
BEAT = 60/129.998
B = lambda n: n*BEAT
here = os.path.dirname(os.path.abspath(__file__))
MK = here + '/sfx/mixkit/%s.mp3'; KN = here + '/sfx/kenney/Audio/%s.ogg'
cache = {}
def load(path):
    if path not in cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
        x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
        env = np.abs(x).max(1); pk = env.max(); x = x/pk; env = env/pk
        idx = np.nonzero(env > 10**(-34/20))[0]
        x = x[idx[0]:idx[-1]+1]; env = env[idx[0]:idx[-1]+1]
        sm = np.convolve(env, np.ones(480)/480, 'same')
        cache[path] = (x, sm.argmax()/SR)
    return cache[path]
def pitch(x, st):
    if st == 0: return x
    r = 2**(st/12); n = int(len(x)/r); i = np.arange(n)*r
    return np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in range(2)], 1)
def filt(x, kind, hz, order=2):
    return sosfilt(butter(order, hz, kind, fs=SR, output='sos'), x, axis=0)
def fade(x, a=0.002, b=0.01):
    x = x.copy(); na, nb = min(int(a*SR), len(x)//2), min(int(b*SR), len(x)//2)
    if na: x[:na] *= np.linspace(0, 1, na)[:, None]
    if nb: x[-nb:] *= np.linspace(1, 0, nb)[:, None]
    return x
N = 20*SR
sfx = np.zeros((N + SR, 2)); cues = []
def put(src, t, db, st=0, pan=0.0, align='onset', rev=False, hp=None, lp=None, cut=None, fin=0.002, fout=0.012, note=''):
    x, pk = load(src)
    if rev: x = x[::-1]; pk = len(x)/SR - pk
    st = st + TUNE.get(src, 0)
    x = pitch(x, st); pk = pk/2**(st/12)
    if cut: x = x[:int(cut*SR)]
    if hp: x = filt(x, 'highpass', hp)
    if lp: x = filt(x, 'lowpass', lp)
    x = fade(x, fin, fout)*10**(db/20)
    l, r = np.cos((pan+1)*np.pi/4)*np.sqrt(2), np.sin((pan+1)*np.pi/4)*np.sqrt(2)
    x = x*np.array([l, r])
    start = t - (pk if align == 'peak' else 0)
    i = int(round(start*SR))
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), len(sfx)-i)
    sfx[i:i+n] += x[:n]
    cues.append((t, os.path.basename(src), db, note))

CLICK = MK % 2997; BUB = MK % 3000; POPS = MK % 732
P2, P3, P4 = KN % 'drop_002', KN % 'drop_003', KN % 'drop_004'
BONG = KN % 'bong_001'; TICK = KN % 'select_002'; GLASS = KN % 'glass_006'; SNAP = KN % 'maximize_008'; SW = KN % 'switch_002'
W_SHORT, W_QUICK, W_AIR, W_WIND, W_LONG = MK % 1461, MK % 1464, MK % 168, MK % 1471, MK % 1489
RISE, RISE2, VAC, SWEEP = MK % 1492, MK % 1490, MK % 2608, MK % 166
SCALE = [0, 2, 4, 7, 9, 12, 14, 16]       # G major pentatonic, the same notes as the track's E minor
SCALE_D = [0, 2, 5, 7, 9, 12, 14, 17]     # those notes counted from D
# Each pitched effect is moved onto a note of the track's key (E minor), so offsets below stay in key.
st_to = lambda hz, target: 12*np.log2(target/hz)
TUNE = {BUB: st_to(203, 196.0), BONG: st_to(234, 196.0), P2: st_to(788, 784.0), P3: st_to(736, 784.0), P4: st_to(908, 784.0),
        TICK: st_to(617, 587.33), GLASS: st_to(1430, 1318.5), SNAP: st_to(352, 329.63)}
ring_pan = lambda i, n=8: 0.55*np.cos(-np.pi/2 + i*2*np.pi/n)

def bloom(t, db=0, n=8, gap=0.022):
    put(POPS, t, -13+db, note='bloom pops')
    put(W_QUICK, t+0.03, -14+db, align='peak', hp=250, note='bloom whoosh')
    for i in range(n): put(P3, t+0.03+gap*i, -17+db, st=SCALE[i % 8], pan=ring_pan(i, n))

# shot 1: Press.
put(W_SHORT, 0.10, -21, align='peak', hp=400, note='word rises')
put(CLICK, B(4), -9, note='click'); put(BUB, B(4)+0.012, -11, st=4, note='droplet')
put(GLASS, B(4)+0.03, -24, pan=0.2)
for j, b in enumerate([5, 6, 7]): put(BONG, B(b), -19, st=2*j, note='charge')
put(RISE, B(8), -15, align='peak', fin=0.25, note='riser into the drop')
bloom(B(8), 1)
for i in range(8): put(TICK, B(9.5)+i*BEAT/4, -25, st=SCALE_D[i], pan=ring_pan(i), note='chase')
# Flick.
put(W_SHORT, B(12)+0.09, -14, align='peak', pan=0.25, note='flick')
put(P2, B(12)+0.13, -15, st=7, pan=0.3, note='hover')
put(W_AIR, B(12)+0.2, -21, align='peak', pan=0.5, hp=500, note='word thrown in')
put(CLICK, B(14), -11, pan=0.2, note='select'); put(BUB, B(14)+0.012, -12, pan=0.2)
put(POPS, B(14)+0.02, -19, rev=True, pan=-0.3, note='ring retracts')
put(RISE2, B(16), -16, align='peak', fin=0.2, note='iris opens'); put(VAC, B(16), -17, align='peak', fin=0.1)
# volume
put(BUB, B(16), -9, st=-5, note='pill'); put(W_QUICK, B(16)+0.02, -18, align='peak', hp=300)
for j, b in enumerate([17, 18, 19]): put(P4, B(b), -12, st=[2, 4, 7][j], pan=-0.25, note='level up'); put(TICK, B(b), -22, st=12, pan=0.3)
# windows
put(W_WIND, B(20)+0.06, -16, align='peak', note='pill becomes screen'); put(BONG, B(20), -13, st=-8)
put(P2, B(21), -18, st=7, note='small wheel'); put(TICK, B(21.5)+0.06, -22, st=12, pan=-0.2)
put(SNAP, B(22)+0.03, -13, align='peak', pan=-0.35, note='snap left'); put(W_QUICK, B(22)+0.03, -21, align='peak', pan=-0.4, hp=400)
put(P2, B(22.5), -18, st=9, pan=0.15); put(TICK, B(22.75)+0.05, -22, st=14, pan=0.3)
put(SNAP, B(23)+0.03, -13, st=3, align='peak', pan=0.35, note='snap right'); put(W_QUICK, B(23)+0.03, -21, align='peak', pan=0.4, hp=400)
put(SWEEP, B(24), -13, align='peak', fin=0.1, note='into the screen')
# every action
for j, st in enumerate([0, 7, 4, 9, 7, 12, 9, 14]): put(P3, B(24)+j*BEAT/2, -13, st=st, pan=0.1*(-1)**j, note='icon swap')
for j, beat in enumerate([0.5, 1, 2, 3, 3.7]): put(POPS, B(24+beat)+0.03, -23, st=j, pan=0.4*(-1)**j, hp=500, note='bubbles bud')
put(W_AIR, B(28)+0.14, -18, align='peak', hp=600, note='wave'); put(W_AIR, B(29)+0.14, -18, st=2, align='peak', hp=600)
put(RISE, B(31.25), -15, st=-4, align='peak', fin=0.25, note='collapse'); put(BUB, B(31.3), -11, st=-8, note='merge')
# Make it yours.
bloom(B(32), -1)
for j, (b, pan) in enumerate([(33, 0.45), (33.5, 0.3), (34, 0.0)]): put(P4, B(b), -12, st=[4, 7, 12][j], pan=pan, note='color'); put(GLASS, B(b)+0.01, -25, st=[0, 3, 7][j], pan=pan)
put(SW, B(35), -15, pan=0.3, note='grab'); put(W_WIND, B(35.55), -21, align='peak', pan=0.4, hp=500, note='drag'); put(BUB, B(36), -13, st=2, pan=0.5, note='drop')
put(P2, B(36.55), -18, st=7, pan=0.4, note='hover folder')
put(POPS, B(37), -17, pan=0.3, note='folder opens'); put(W_SHORT, B(37)+0.05, -18, align='peak', hp=300)
for i in range(6): put(P3, B(37)+0.03+0.02*i, -18, st=SCALE[i], pan=0.5*np.cos(i))
put(POPS, B(38.5), -18, rev=True, note='folder closes'); put(BUB, B(38.5)+0.2, -14, st=-5)
put(VAC, B(40), -14, align='peak', fin=0.15, note='before the mark')
# the mark
bloom(B(40), 2); put(W_LONG, B(40)+0.12, -13, align='peak', note='logo whoosh'); put(BONG, B(40), -8, st=-12, fout=0.05, note='logo hit')
for i in range(5): put(TICK, B(40)+0.07+0.045*i, -23, st=SCALE_D[i], pan=-0.1+0.12*i, note='letters')
put(GLASS, B(40)+0.62, -27, st=5, pan=0.2, note='tagline')
sfx = sfx[:N]

# a short room on the effects so they sit in the same space as the music
rng = np.random.default_rng(7); n = int(0.9*SR); ir = rng.standard_normal((n, 2))*np.exp(-np.arange(n)/(0.16*SR))[:, None]
ir = filt(ir, 'highpass', 300); ir = filt(ir, 'lowpass', 7000); ir /= np.sqrt((ir**2).sum(0))
wet = np.stack([fftconvolve(sfx[:, c], ir[:, c])[:N] for c in range(2)], 1)
sfx_bus = sfx + 0.20*wet

music = np.load(here + '/music_cut_raw.npy').astype(np.float64)[:N]
t = np.arange(N)/SR
g = np.ones(N)
g *= 1 + 0.55*np.clip((t - B(40))/0.02, 0, 1)                      # the closing chord sits a little higher
music = music*g[:, None]
# the last bar rings into the closing chord, which covers the splice
tail_src = music*np.clip((t - B(39))/0.2, 0, 1)[:, None]*np.clip((B(40)+0.01 - t)/0.01, 0, 1)[:, None]
n = int(2.2*SR); ir2 = rng.standard_normal((n, 2))*np.exp(-np.arange(n)/(0.5*SR))[:, None]; ir2 = filt(ir2, 'highpass', 250); ir2 = filt(ir2, 'lowpass', 6000); ir2 /= np.sqrt((ir2**2).sum(0))
tail = np.stack([fftconvolve(tail_src[:, c], ir2[:, c])[:N] for c in range(2)], 1)
music = music + 0.16*tail*np.clip((t - B(40))/0.05, 0, 1)[:, None]
mix = 0.80*music + 1.6*sfx_bus
out_fade = np.clip((20.0 - t)/0.45, 0, 1)**1.5
mix *= out_fade[:, None]
def wr(p, d):
    w = wave.open(p, 'wb'); w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR)
    q = (np.clip(d, -1, 1)*8388607).astype('<i4'); w.writeframes(np.ascontiguousarray(q.view(np.uint8).reshape(-1, 4)[:, :3]).tobytes()); w.close()
wr(here + '/mix_pre.wav', mix*0.7); wr(here + '/sfx_only.wav', sfx_bus)
rms = lambda x: 20*np.log10(np.sqrt((x**2).mean())+1e-12)
print('music rms %.1f dB, sfx rms %.1f dB, sfx peak %.1f dB, mix peak %.1f dB' % (rms(0.8*music), rms(sfx_bus), 20*np.log10(np.abs(sfx_bus).max()), 20*np.log10(np.abs(mix).max())))
for a, b in [(0, 3.69), (3.69, 7.38), (7.38, 11.08), (11.08, 14.77), (14.77, 18.46), (18.46, 20)]:
    i, j = int(a*SR), int(b*SR); print('  %5.2f-%5.2f  music %.1f  sfx %.1f' % (a, b, rms(0.8*music[i:j]), rms(sfx_bus[i:j])))
print(len(cues), 'cues')
