import sys, numpy as np, os
sys.path.insert(0, os.path.dirname(__file__))
from analyze import load, onset_env, tempo, SR
from scipy.signal import stft
def analyze(p):
    x=load(p)
    env,fps,M,f=onset_env(x)
    bpm0,_=tempo(env,fps)
    # refine bpm & phase: comb score
    best=(-1,0,0)
    T=len(env)
    for bpm in np.arange(bpm0-1.0,bpm0+1.0,0.01):
        per=60/bpm*fps
        nb=int(T/per)-1
        for ph in np.linspace(0,per,24,endpoint=False):
            idx=(ph+per*np.arange(nb)).astype(int)
            s=env[idx].sum()+0.5*env[np.minimum(idx+1,T-1)].sum()+0.5*env[np.maximum(idx-1,0)].sum()
            if s>best[0]: best=(s,bpm,ph)
    _,bpm,ph=best
    per=60/bpm
    t0=ph/fps
    # bands
    S=np.exp(M)-1
    lowE=(S[f<120]**2).sum(0); midE=(S[(f>=200)&(f<2000)]**2).sum(0); hiE=(S[f>=5000]**2).sum(0); tot=(S**2).sum(0)
    # downbeat phase: which of 4 beat offsets has most low-energy onsets (kick on 1?) -> use bar-level novelty instead
    nbeats=int((len(x)/SR-t0)/per)
    def seg(E,a,b):
        i0=int(a*fps); i1=max(i0+1,int(b*fps)); return E[i0:i1].mean()
    beats=[t0+k*per for k in range(nbeats)]
    print(f"\n=== {os.path.basename(p)} bpm={bpm:.2f} beat0={t0:.3f}s beats={nbeats} dur={len(x)/SR:.1f}")
    # per 4-beat group for each of 4 phase options, show novelty to guess downbeat
    bl=np.array([seg(lowE,beats[k],beats[k]+per) for k in range(nbeats)])
    bm=np.array([seg(midE,beats[k],beats[k]+per) for k in range(nbeats)])
    bh=np.array([seg(hiE,beats[k],beats[k]+per) for k in range(nbeats)])
    bt=np.array([seg(tot,beats[k],beats[k]+per) for k in range(nbeats)])
    # novelty at beat k = change of spectrum between previous 4 beats and next 4 beats
    def spec(a,b):
        i0=int(a*fps); i1=int(b*fps); return np.log1p(S[:,i0:i1].mean(1))
    nov=np.zeros(nbeats)
    for k in range(4,nbeats-4):
        A=spec(beats[k-4],beats[k]); B=spec(beats[k],beats[k+4])
        nov[k]=np.abs(A-B).mean()
    ph4=[nov[o::4].sum() for o in range(4)]
    o=int(np.argmax(ph4))
    print("downbeat phase scores",np.round(ph4,2),"-> offset",o)
    def bar(v): 
        return "".join(" .:-=+*#%@"[min(9,int(9*q))] for q in v)
    nb=(nbeats-o)//4
    L=np.array([bl[o+4*i:o+4*i+4].mean() for i in range(nb)]); Mi=np.array([bm[o+4*i:o+4*i+4].mean() for i in range(nb)]); H=np.array([bh[o+4*i:o+4*i+4].mean() for i in range(nb)]); Tt=np.array([bt[o+4*i:o+4*i+4].mean() for i in range(nb)])
    N=np.array([nov[o+4*i] for i in range(nb)])
    norm=lambda v:(v/v.max())**0.5
    print("bars:",nb," bar0 at %.3fs, bar len %.3fs"%(beats[o],4*per))
    print("low ",bar(norm(L))); print("mid ",bar(norm(Mi))); print("high",bar(norm(H))); print("tot ",bar(norm(Tt))); print("nov ",bar(N/N.max()))
    print("idx ","".join(str(i%10) for i in range(nb)))
    print("     "+"".join(str((i//10)%10) if i%10==0 else " " for i in range(nb)))
    return bpm,beats[o],4*per
for p in sys.argv[1:]: analyze(p)
