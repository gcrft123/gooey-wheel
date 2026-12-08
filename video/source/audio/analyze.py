import sys, subprocess, numpy as np, glob, os
from scipy.signal import stft
SR=22050
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32)
def onset_env(x,hop=256,n=1024):
    f,t,Z=stft(x,SR,nperseg=n,noverlap=n-hop,padded=False,boundary=None)
    M=np.log1p(100*np.abs(Z))
    flux=np.maximum(0,np.diff(M,axis=1)).sum(0)
    flux=flux-np.convolve(flux,np.ones(43)/43,'same')
    return np.maximum(flux,0), SR/hop, M, f
def tempo(env,fps):
    e=env-env.mean()
    ac=np.correlate(e,e,'full')[len(e)-1:]
    best=None
    res=[]
    for bpm in np.arange(70,180,0.25):
        lag=60/bpm*fps
        s=0
        for k,w in ((1,1),(2,0.6),(4,0.4),(0.5,0.3)):
            l=lag*k; i=int(l); fr=l-i
            if i+1<len(ac): s+=w*((1-fr)*ac[i]+fr*ac[i+1])
        # prior around 120
        s*=np.exp(-0.5*(np.log2(bpm/120)/0.6)**2)
        res.append((s,bpm))
    res.sort(reverse=True)
    return res[0][1], res[:3]
if __name__=='__main__':
    for p in sorted(glob.glob(sys.argv[1]), key=lambda s:int(os.path.basename(s).split('.')[0])):
        x=load(p)
        env,fps,M,f=onset_env(x)
        bpm,top=tempo(env,fps)
        S=np.exp(M)-1
        P=(S**2).mean(1)
        cen=(f*P).sum()/P.sum()
        low=P[f<150].sum()/P.sum()
        hi=P[f>6000].sum()/P.sum()
        rms=np.sqrt((x**2).mean())
        # onset density: peaks/sec
        thr=env.mean()+env.std()
        pk=((env[1:-1]>env[:-2])&(env[1:-1]>=env[2:])&(env[1:-1]>thr)).sum()/(len(x)/SR)
        print(f"{os.path.basename(p):>9} dur={len(x)/SR:6.1f} bpm={bpm:6.2f} alt={top[1][1]:6.2f},{top[2][1]:6.2f} cen={cen:5.0f} low={low:.2f} hi={hi:.3f} rms={rms:.3f} ons/s={pk:.1f}")
