"""Scores for the five use-case films (src/uses). Run: python3 scripts/make-score-uses.py [useShoot useRest ...]
Borrows the instruments of make-audio-pro.py (log drum, congas, pads) and make-score.py (piano, soft pads) without re-rendering their films."""
import os, sys, json, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__))
def borrow(name, stop):
    src=open(os.path.join(HERE,name)).read(); ns={'__file__':os.path.join(HERE,name)}
    exec(compile(src[:src.index(stop)],name,'exec'),ns); return ns
P=borrow('make-audio-pro.py',"produce('agentEarn'"); S=borrow('make-score.py','# ---------- 1. Story')
WARM=[([56,60,63,67,70],44),([53,56,60,63,67],41),([49,53,56,60,63],37),([51,55,58,63],39)]
T=S['T']; SR=44100; tt=S['tt']; out_dir=os.path.join(os.path.dirname(HERE),'public','audio')
def w(v,i,word,n=0):
    l=T[v]['lines'][i]; h=[x for x in l['words'] if ''.join(c for c in x['w'].lower() if c.isalnum()).startswith(word)]
    return l['start']+h[n]['s']
def finish(vid,B,rv=.35,tail=2.0):
    o=S['reverb'](B.st(),rv); n=o.shape[1]; fo=np.ones(n); f=int(tail*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    S['write'](os.path.join(out_dir,f'{vid}-music.wav'),o*fo)
def talking_drum(m,bend=5,d=.42):
    t=tt(d); f=S['mtof'](m)*2**((bend*np.sin(np.pi*np.clip(t/d,0,1))**1.4)/12)
    return np.tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*7)*1.8)*.6
def noise(d,lo,hi,seed=3): r=np.random.default_rng(seed); return S['hp'](S['lp'](r.standard_normal(int(d*SR)),hi),lo)

def shoot(v):  # amapiano, heard through a wall until "set", then the room opens up
    P['produce'](v,112,WARM,2,[(0,79),(3,84),(6,82),(8,80),(11,87)])
def wedding(v):  # owambe: a talking drum answers every line
    P['produce'](v,116,[([53,57,60,64],41),([58,62,65,69],46),([55,58,62,65],43),([60,64,67,70],36)],2,[(0,77),(2,81),(4,84),(7,81),(10,86),(12,84)])
    path=os.path.join(out_dir,f'{v}-music.wav'); import wave
    with wave.open(path) as f: x=np.frombuffer(f.readframes(f.getnframes()),'<i2').reshape(-1,2).T/32768
    B=S['Bus'](x.shape[1]/SR); L=T[v]['lines']
    for l in L[2:]:
        e=l['start']+l['dur']+.02
        for k,(dt,m,b) in enumerate([(0,57,6),(.17,57,3),(.30,62,-5),(.52,55,7)]): B.add(talking_drum(m,b),e+dt,(-.35,.3)[k%2],.55)
    y=B.st()[:,:x.shape[1]]; o=x*.85+np.pad(y,((0,0),(0,x.shape[1]-y.shape[1]))); S['write'](path,o)
def rest(v):  # almost nothing: night air, a few piano notes, one long exhale
    L=T[v]['lines']; dur=T[v]['total']; B=S['Bus'](dur); piano,pad=S['piano'],S['pad']
    air=noise(dur,300,1400)*.05*(.6+.4*np.sin(2*np.pi*tt(dur)[:int(dur*SR)]/9)); B.add(air,0,0,.7)
    r=np.random.default_rng(5); t0=L[2]['start']
    while t0<L[4]['start']:  # crickets, once we are out of the house
        for j in range(4): x=np.sin(2*np.pi*4300*tt(.035))*np.hanning(int(.035*SR)); B.add(x,t0+j*.055,.6,.035)
        t0+=.75+r.uniform(0,.35)
    for k,(at,ch) in enumerate([(0,[45,52,57,60]),(L[2]['start']-.2,[41,48,57,60,64]),(L[3]['start'],[48,55,60,64,67]),(L[4]['start'],[45,52,60,64,67]),(L[5]['start'],[41,48,57,60,64]),(L[6]['start']-.2,[48,55,60,64,67,72])]):
        B.add(pad(ch,6.5,900 if k<2 else 1500,1.4),at,0,.6)
    seq=[76,72,79,74,72,69,76,81,79,76,72,74]; t0=.8; k=0
    while t0<dur-2.5:
        g=.32 if L[1]['start']<t0<L[2]['start'] else .6
        B.add(piano(seq[k%12],3.8,.42),t0,(-.35,.35)[k%2],g); t0+=1.7 if k%3 else 2.3; k+=1
    for q in ('dishes','gate','email'): B.add(S['tick'](),w(v,1,q),.2,.4)
    for j,n in enumerate([60,64,67,72,76]): B.add(piano(n,5.5,.7),L[6]['start']+w(v,6,'name')-L[6]['start']+j*.13,0,.75)
    finish(v,B,.5,2.6)
def light(v):  # room tone dies with the power; a lone bass in the dark; the groove returns with the light
    L=T[v]['lines']; dur=T[v]['total']; B=S['Bus'](dur); off=w(v,0,'taken'); on=w(v,3,'power'); piano,pad=S['piano'],S['pad']
    for m,k in ((67,0),(71,.2),(74,.4),(79,.6)): B.add(piano(m,1.4,.5),.05+k*.9,0,.5)   # something was playing
    hum=np.sin(2*np.pi*100*tt(off))*.05+np.sin(2*np.pi*200*tt(off))*.02; B.add(hum,0,0,.8)
    d=tt(.7); B.add(np.sin(2*np.pi*np.cumsum(190*np.exp(-d*4))/SR)*np.exp(-d*3)*.4,off,0,.9)       # power winding down
    t0=off+1.0; k=0
    while t0<on-.5:
        B.add(S['sub'](33 if k%4<2 else 36,.9,2.2),t0,0,.5); B.add(S['tick'](),t0+.42,.4,.35)
        if k%2: B.add(S['kick'](),t0+.42,0,.22)
        t0+=.84; k+=1
    B.add(noise(on-L[3]['start'],800,6000)*np.linspace(0,1,int((on-L[3]['start'])*SR))**2.5*.25,L[3]['start'],0,.8); B.add(S['boom'](),on,0,.4)
    q=60/104/4; t0=on; i=0; prog=[(57,S['MAJ9']),(54,S['MIN9']),(50,S['MAJ9']),(52,S['SUS'])]
    while t0<dur-.6:
        s=i%16; root,sh=prog[(i//16)%4]
        if s==0: B.add(pad(S['chord'](root,sh[:4]),q*17,1900,.15),t0,0,.6)
        if s in (0,3,6,10,13): B.add(piano(S['chord'](root+12,sh)[(i*3)%len(sh)],1.8,.6),t0,(-.3,.3)[i%2],.5)
        if s in (0,8): B.add(P['kick'](),t0,0,.38)
        if s in (4,12): B.add(P['clap'](),t0,0,.2)
        if s in (0,6,10): B.add(P['logdrum'](root-12),t0,0,.3)
        if s%2==0: B.add(P['shaker'](s%4==2),t0,.3,.16)
        t0+=q; i+=1
    finish(v,B,.28)
def work(v):  # plucked and exact, like a plan being drawn; bass arrives with the house
    L=T[v]['lines']; dur=T[v]['total']; B=S['Bus'](dur); home=w(v,2,'home'); q=60/108/4; r=np.random.default_rng(11)
    def pluck(m,d=.5): t=tt(d); f=S['mtof'](m); return (np.sin(2*np.pi*f*t)+.45*np.sin(2*np.pi*2*f*t)*np.exp(-t*9)+.2*np.sin(2*np.pi*3.01*f*t)*np.exp(-t*16))*np.exp(-t*9)*np.minimum(1,t*900)*.5
    prog=[(50,S['MAJ9']),(47,S['MIN9']),(43,S['MAJ9']),(45,S['SUS'])]; t0=0; i=0
    while t0<dur-.5:
        s=i%16; root,sh=prog[(i//16)%4]; full=t0>=home; ch=S['chord'](root+12,sh)
        if s in (0,3,6,8,11,14): B.add(pluck(ch[(i*2+i//16)%len(ch)]+(12 if s in (6,14) else 0)),t0,(-.4,.4)[i%2],.55 if full else .4)
        if L[1]['start']<t0<L[2]['start'] and s%2==0: B.add(P['kick'](),t0,0,.3); B.add(P['hat_open'](),t0+q,.3,.12)   # the hotel playlist next door
        if full:
            if s==0: B.add(S['pad'](S['chord'](root,sh[:4]),q*17,1700,.12),t0,0,.45)
            if s in (0,8): B.add(P['kick'](),t0,0,.36)
            if s in (4,12): B.add(P['rim'](),t0,.3,.35)
            if s in (0,6,10): B.add(S['sub'](root-12,q*3,2.5),t0,0,.5)
            if s%4==2: B.add(P['shaker'](True),t0,-.3,.16)
        t0+=q; i+=1
    B.add(S['boom'](),home,0,.35)
    for j,n in enumerate([62,66,69,74,78]): B.add(S['piano'](n,4.5,.8),w(v,7,'room')+j*.11,0,.7)
    finish(v,B,.25)
def tech(v):  # keys and a square-wave arp; it chokes when the upload does, and comes back wide on "workspace"
    L=T[v]['lines']; dur=T[v]['total']; B=S['Bus'](dur); off=w(v,1,'goes'); on=w(v,3,'workspace'); q=60/118/4
    def arp(m,d=.2): t=tt(d); f=S['mtof'](m); return S['lp'](np.sign(np.sin(2*np.pi*f*t)),2600)*np.exp(-t*16)*np.minimum(1,t*600)*.22
    prog=[(57,S['MIN9']),(53,S['MAJ9']),(48,S['MAJ9']),(55,S['SUS'])]; r=np.random.default_rng(2); t0=0; i=0
    while t0<dur-.6:
        s=i%16; root,sh=prog[(i//16)%4]; ch=S['chord'](root+12,sh); full=t0>=on; dead=off<=t0<on
        if not dead: B.add(arp(ch[[0,2,1,3,4,2,3,1][i%8]%len(ch)]+(12 if i%8==4 else 0)),t0,(-.45,.45)[i%2],.75 if full else .6)
        if t0<L[1]['start'] and r.random()<.5: B.add(S['tick'](),t0,.5,.14)
        if not dead and s in (0,8): B.add(P['kick'](),t0,0,.36)
        if full:
            if s==0: B.add(S['pad'](S['chord'](root,sh[:4]),q*17,2200,.1),t0,0,.6)
            if s in (4,12): B.add(P['clap'](),t0,0,.2)
            if s in (0,3,8,11): B.add(S['sub'](root-24,q*2.6,2),t0,0,.6)
            if s%4==2: B.add(P['hat_open'](),t0,.3,.14)
        t0+=q; i+=1
    d=tt(.6); B.add(np.sin(2*np.pi*np.cumsum(420*np.exp(-d*5))/SR)*np.exp(-d*4)*.4,off,0,.8)
    B.add(S['pad']([45,46,52],on-off,520,1.0),off,0,.55); t0=off+1.1
    while t0<on-.5: B.add(S['heartbeat'](),t0,0,.6); B.add(S['heartbeat'](),t0+.26,0,.35); t0+=1.15
    B.add(S['riser'](1.5),on-1.5,0,.3); B.add(S['boom'](),on,0,.4); finish(v,B,.25)
FILMS=dict(useTech=tech,useShoot=shoot,useRest=rest,useWedding=wedding,useLight=light,useWork=work)
def run(v): FILMS[v](v); return v
if __name__=='__main__':
    pick=sys.argv[1:] or list(FILMS)
    with ProcessPoolExecutor(3) as ex: print('scored',*ex.map(run,pick))
