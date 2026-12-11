"""Cinematic scores for the three product films, scored to the voice timings. Run: python3 scripts/make-score.py"""
import json, os, wave, numpy as np
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s=open(os.path.join(ROOT,'src','vo','timings.ts')).read(); T=json.loads(s[s.index('> = ')+4:s.rindex(';')])
SR=44100; rng=np.random.default_rng(7)
mtof=lambda m:440*2**((m-69)/12)
def tt(d): return np.arange(int(d*SR))/SR
def lp(x,fc): X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(f/fc)**4); return np.fft.irfft(X,len(x))
def hp(x,fc): X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(fc/np.maximum(f,1))**4); return np.fft.irfft(X,len(x))
def write(path,st,peak=0.89):
    st=st/max(1e-9,np.abs(st).max())*peak
    with wave.open(path,'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st.T*32767).astype('<i2').tobytes())
class Bus:
    def __init__(s,dur): s.n=int(dur*SR); s.L=np.zeros(s.n); s.R=np.zeros(s.n)
    def add(s,x,at,pan=0.,g=1.,haas=0.):
        i=int(at*SR)
        if i>=s.n or i<0: return
        x=x[:s.n-i]*g; s.L[i:i+len(x)]+=x*min(1,1-pan); j=min(s.n,i+int(haas*SR)); y=x[:s.n-j]; s.R[j:j+len(y)]+=y*min(1,1+pan)
    def st(s): return np.stack([s.L,s.R])
def reverb(st,mix=.25):
    out=st.copy()
    for d,g in [(.031,.5),(.047,.42),(.071,.36),(.109,.3),(.157,.24),(.223,.18),(.307,.12),(.401,.08)]:
        k=int(d*SR); out[0,k:]+=st[1,:-k]*g*mix; out[1,k:]+=st[0,:-k]*g*mix
    return out
def piano(m,d=3.0,vel=1.0):
    t=tt(d); f=mtof(m); x=np.zeros(len(t))
    for k,(a,dec) in enumerate([(1,2.2),(.45,3.2),(.22,4.4),(.12,6),(.06,8)],1):
        x+=a*np.sin(2*np.pi*f*k*t*(1+0.0004*k*k))*np.exp(-t*dec*(0.6+0.4*k/3))
    ham=hp(rng.standard_normal(len(t)),2000)*np.exp(-t*90)*.05
    return (x+ham)*np.minimum(1,t*400)*vel*.5
def pad(ch,d,cut=1800,att=1.2):
    t=tt(d); x=np.zeros(len(t))
    for m in ch:
        for det in (-.1,.1): x+=np.sin(2*np.pi*mtof(m)*2**(det/100)*t+rng.uniform(0,6))+.25*np.sin(2*np.pi*2*mtof(m)*t)
    e=np.ones(len(t)); a=min(len(t)//2,int(att*SR)); e[:a]=np.linspace(0,1,a)**2; r=min(len(t)//2,int(1.5*SR)); e[-r:]*=np.linspace(1,0,r)**2
    return lp(x,cut)*e/len(ch)
def sub(m,d,dec=1.2): t=tt(d); return np.sin(2*np.pi*mtof(m)*t)*np.exp(-t*dec)*np.minimum(1,t*200)
def boom(): t=tt(2.2); return np.tanh(np.sin(2*np.pi*np.cumsum(32+60*np.exp(-t*6))/SR)*np.exp(-t*1.6)*2.2)*.8
def kick(): t=tt(.4); f=46+100*np.exp(-t*30); return np.tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*8)*2)*.7
def shaker(): t=tt(.08); return hp(rng.standard_normal(len(t)),6500)*np.exp(-t*70)*.35
def clap():
    t=tt(.3); x=hp(rng.standard_normal(len(t)),900)*np.exp(-t*20)
    for d in (.01,.022): k=int(d*SR); x[k:]+=x[:-k]*.5
    return lp(x,6000)*.5
def heartbeat(): return sub(31,.5,7)*1.0
def tick(): t=tt(.04); return np.sin(2*np.pi*3200*t)*np.exp(-t*160)*.3
def riser(d=1.6):
    t=tt(d); x=hp(rng.standard_normal(len(t)),1200)*(t/d)**2.4*.6+np.sin(2*np.pi*np.cumsum(150+1500*(t/d)**2)/SR)*(t/d)**2*.2
    return x*np.minimum(1,(d-t)*40)
def chord(m0,q): return [m0+i for i in q]
MAJ9=[0,4,7,11,14]; MIN9=[0,3,7,10,14]; SUS=[0,5,7,12]
os.makedirs(os.path.join(ROOT,'public','audio'),exist_ok=True)

# ---------- 1. Story ----------
if 'filmStory' in T:
    v=T['filmStory']; L=v['lines']; B=Bus(v['total'])
    A1,dead,rew,win,door,end=L[0]['start'],L[3]['start'],L[6]['start'],L[7]['start'],L[11]['start'],L[12]['start']
    # act 1: gentle, slightly uneasy piano (A minor add9 / F maj7)
    seq=[(57,MIN9),(53,MAJ9),(57,MIN9),(52,SUS)]
    t0=0.0; k=0
    while t0<dead-0.2:
        r,q=seq[k%4]
        for j,n in enumerate(chord(r,q)[:4]): B.add(piano(n+12,3,.8),t0+j*.18,-.2+j*.13,.9)
        B.add(pad(chord(r-12,q[:3]),2.6,1400),t0,0,.5)
        t0+=2.4; k+=1
    B.add(piano(81,3,.6),L[2]['start']+.1,.2,.7)            # a single high note on "Send a deposit"
    # "So she does": everything drops; one low note
    B.add(piano(45,4,.9),dead+.05,0,1)
    # act 2: dread: low drone, heartbeat, dissonant cluster
    dread_end=rew-0.3
    B.add(pad([33,34,40],dread_end-L[4]['start']+.5,600,.6),L[4]['start'],0,1.1)
    hb=L[4]['start']
    while hb<L[5]['start']+L[5]['dur']: B.add(heartbeat(),hb,0,1.2); B.add(heartbeat(),hb+.24,0,.7); hb+=0.95
    B.add(boom(),L[5]['start']-.05,0,.9)
    # rewind: reversed swell into act 3
    rw=riser(1.0)[::-1]; B.add(rw,rew-1.05,0,.6)
    # act 3: hopeful major, building (C maj9 / G / Am / F)
    seq=[(60,MAJ9),(55,MAJ9),(57,MIN9),(53,MAJ9)]
    t0=rew; k=0
    while t0<v['total']-1.0:
        r,q=seq[k%4]; vel=.7+min(.3,(t0-rew)/20)
        for j,n in enumerate(chord(r,q)):
            B.add(piano(n+12 if j<3 else n,2.6,vel),t0+j*.15,-.3+j*.15,.85)
        B.add(pad(chord(r-12,q[:3]),2.6,2200),t0,0,.55)
        if t0>=win+2:
            for b in range(4): B.add(kick(),t0+b*.6,0,.35); B.add(shaker(),t0+b*.6+.3,.3,.5)
        t0+=2.4; k+=1
    B.add(riser(1.4),door-1.4,0,.45); B.add(boom(),door,0,.5)
    for j,n in enumerate([72,76,79,84]): B.add(piano(n,4,.9),door+.1+j*.12,0,.9)
    out=reverb(B.st(),.35); n=out.shape[1]; fo=np.ones(n); f=int(1.6*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmStory-music.wav'),out*fo)

# ---------- 2. Money ----------
if 'filmMoney' in T:
    v=T['filmMoney']; L=v['lines']; B=Bus(v['total'])
    bpm=92; q=60/bpm/4
    t=0.0; i=0
    while t<v['total']-1.2:
        sec=t
        if not (L[3]['start']+1.5<sec<L[3]['start']+L[3]['dur']+.6) and not (L[8]['start']<sec<L[8]['start']+L[8]['dur']+.6):
            B.add(tick(),t,.35 if i%2 else -.35,.9 if i%4==0 else .5)
        t+=q; i+=1
    prog=[(50,MIN9),(46,MAJ9),(53,MAJ9),(48,SUS)]
    t0=0.0; k=0
    while t0<v['total']-1.2:
        r,qq=prog[k%4]; B.add(pad(chord(r,qq[:4]),2.8,1600),t0,0,.45); t0+=60/bpm*4; k+=1
    for idx,m in [(0,50),(2,46),(4,53)]:
        B.add(boom(),L[idx]['start']-.02,0,.55); B.add(piano(m+24,3,.9),L[idx]['start'],0,.8)
    for idx in (5,6,7):
        B.add(piano(74+idx,2.4,.6),L[idx]['start'],.2,.6)
    B.add(riser(1.2),L[8]['start']-1.2,0,.35)
    for j,n in enumerate([62,66,69,74,78]): B.add(piano(n,4.5,.9),L[8]['start']+.05+j*.14,0,.9)
    B.add(pad([50,57,62,66,69],v['total']-L[9]['start'],2400),L[9]['start'],0,.6)
    out=reverb(B.st(),.3); n=out.shape[1]; fo=np.ones(n); f=int(1.5*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmMoney-music.wav'),out*fo)

# ---------- 3. Myths ----------
if 'filmMyths' in T:
    v=T['filmMyths']; L=v['lines']; dur=v['total']; B=Bus(dur)
    bpm=100; q=60/bpm/4
    t=0.0; i=0
    while t<dur-1.2:
        s16=i%16
        if s16 in (0,8): B.add(kick(),t,0,.8)
        if s16 in (4,12): B.add(clap(),t,0,.45)
        if s16%2==0: B.add(shaker(),t+(q*.12 if s16%4 else 0),.3,.6)
        if s16 in (0,3,6,10,13): B.add(sub(38 if (i//16)%2==0 else 41,q*2.5,3),t,0,.45)
        t+=q; i+=1
    prog=[(62,MAJ9),(57,MAJ9),(59,MIN9),(55,MAJ9)]
    t0=0.0; k=0
    while t0<dur-1.2:
        r,qq=prog[k%4]
        for j,n in enumerate(chord(r,qq)[:4]): B.add(piano(n,2.2,.6),t0+j*.08,-.2+j*.12,.6)
        t0+=60/bpm*4; k+=1
    full=B.st()
    filt=np.stack([lp(full[0],650),lp(full[1],650)])*.8
    x=np.arange(full.shape[1])/SR; w=np.ones(full.shape[1])
    for mi in (1,3,5,7,9):           # myth lines: muffled
        a,b=L[mi]['start']-.15,L[mi+1]['start']-.05
        w=np.where((x>a)&(x<b),0.0,w)
    sm=np.convolve(w,np.ones(int(.08*SR))/int(.08*SR),'same')
    out=filt*(1-sm)+full*sm
    hits=Bus(dur)
    for fi in (2,4,6,8,10): hits.add(boom(),L[fi]['start']-.03,0,.6); hits.add(piano(86,2.5,.8),L[fi]['start'],.2,.5)
    hits.add(boom(),L[11]['start'],0,.6)
    out=reverb(out+hits.st(),.22); n=out.shape[1]; fo=np.ones(n); f=int(1.5*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmMyths-music.wav'),out*fo)

# ---------- shared film SFX ----------
def sfx(name,x): write(os.path.join(ROOT,'public','audio',f'sfx-{name}.wav'),np.stack([x,x]),.85)
t=tt(1.0); n=lp(rng.standard_normal(len(t)),3000)*np.sin(np.pi*t)**2; sfx('rewind',(n*np.sin(2*np.pi*np.cumsum(900-700*t)/SR*0.3+0))[::-1])
t=tt(1.2); sfx('glass',sum(a*np.sin(2*np.pi*f*t)*np.exp(-t*d) for f,a,d in [(2093,1,3),(4186,.4,5),(6272,.2,7),(3135,.3,4)]))
sfx('boom',boom())
t=tt(.6); sfx('page',hp(rng.standard_normal(len(t)),2500)*np.exp(-((t-.12)/.08)**2)*.8+lp(rng.standard_normal(len(t)),800)*np.exp(-t*12)*.3)
t=tt(.9); sfx('door',lp(rng.standard_normal(len(t)),500)*np.exp(-t*5)*.6+np.sin(2*np.pi*np.cumsum(180-80*t)/SR)*np.exp(-t*6)*.4)
t=tt(.5); sfx('typewriter',np.concatenate([hp(rng.standard_normal(int(.02*SR)),3000)*np.exp(-np.arange(int(.02*SR))/SR*200)*.7 for _ in range(1)]+[np.zeros(len(t)-int(.02*SR))]))
print('scores ok')

# ---------- 4. Glow-up ----------
def pluck(m,d=.35): t=tt(d); f=mtof(m); return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*2.01*f*t))*np.exp(-t*14)*.5
if 'filmGlow' in T:
    v=T['filmGlow']; L=v['lines']; B=Bus(v['total'])
    stop=L[2]['start']-0.05
    t=0.0; i=0
    while t<stop:   # chaos: jittery off-grid plucks, pings, clicks
        B.add(pluck(60+int(rng.integers(0,14))),t,float(rng.uniform(-.6,.6)),.5)
        if i%3==0: B.add(tick(),t+.05,float(rng.uniform(-.5,.5)),1.2)
        t+=float(rng.uniform(.09,.22)); i+=1
    for k in range(6): B.add(piano(66+k,1.2,.35),.3+k*1.2,0,.4)
    B.add(pad([36,37,43],stop,500),0,0,.6)
    start=L[3]['start']-0.1
    seq=[(60,MAJ9),(57,MIN9),(53,MAJ9),(55,MAJ9)]
    t0=start; k=0
    while t0<v['total']-1.0:
        r,q=seq[k%4]
        for j,n in enumerate(chord(r,q)[:4]): B.add(piano(n+12,2.4,.75),t0+j*.12,-.2+j*.13,.75)
        B.add(pad(chord(r-12,q[:3]),2.4,2000),t0,0,.5)
        if t0>=L[4]['start']:
            for b in range(4): B.add(kick(),t0+b*.6,0,.4); B.add(shaker(),t0+b*.6+.3,.3,.5)
        t0+=2.4; k+=1
    for w in L[5].get('words',[]): B.add(piano(79,1.4,1.0),L[5]['start']+w['s'],0,.8); B.add(sub(43,.5,5),L[5]['start']+w['s'],0,.5)
    B.add(riser(1.2),L[9]['start']-1.2,0,.35)
    for j,n in enumerate([72,76,79,84]): B.add(piano(n,4,.9),L[10]['start']+j*.12,0,.85)
    out=reverb(B.st(),.3); n=out.shape[1]; fo=np.ones(n); f=int(1.5*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmGlow-music.wav'),out*fo)

# ---------- 5. Brand anthem ----------
if 'filmBrand' in T:
    v=T['filmBrand']; L=v['lines']; B=Bus(v['total'])
    B.add(pad([33,40,45],L[2]['start']+1.0,700,2.5),0,0,.9)
    for k,m in enumerate([69,64,72,67]): B.add(piano(m,3.5,.55),.4+k*1.6,(-.3,.3)[k%2],.7)
    B.add(boom(),L[2]['start']-.1,0,.35)
    q=L[3]['start']-0.15
    seq=[(57,MIN9),(53,MAJ9),(60,MAJ9),(55,SUS)]
    t0=q; k=0
    while t0<v['total']-1.0:
        r,qq=seq[k%4]; vel=.6+min(.4,(t0-q)/14)
        for j,n in enumerate(chord(r,qq)): B.add(piano(n+12 if j<3 else n,3,vel),t0+j*.17,-.3+j*.15,.8)
        B.add(pad(chord(r-12,qq[:3]),3.2,1500+600*min(1,(t0-q)/12)),t0,0,.6)
        if t0>=L[5]['start']:
            for b in range(4): B.add(kick(),t0+b*.75,0,.3)
        t0+=3.0; k+=1
    B.add(riser(1.8),L[7]['start']-1.8,0,.4); B.add(boom(),L[7]['start'],0,.45)
    B.add(boom(),L[8]['start']-.05,0,.5)
    for j,n in enumerate([60,64,67,72,76]): B.add(piano(n,5,.95),L[8]['start']+j*.14,0,.9)
    out=reverb(B.st(),.42); n=out.shape[1]; fo=np.ones(n); f=int(1.8*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmBrand-music.wav'),out*fo)

# ---------- 6. Checklist ----------
if 'filmChecklist' in T:
    v=T['filmChecklist']; L=v['lines']; dur=v['total']; B=Bus(dur)
    bpm=104; q=60/bpm/4; t=0.0; i=0
    while t<dur-1.2:
        s16=i%16
        if s16 in (0,8): B.add(kick(),t,0,.6)
        if s16 in (4,12): B.add(clap(),t,0,.35)
        if s16%2==0: B.add(shaker(),t+(q*.12 if s16%4 else 0),.3,.55)
        if s16 in (0,6,10): B.add(sub(41 if (i//16)%2==0 else 45,q*2.5,3),t,0,.4)
        if s16 in (2,7,11,14): B.add(pluck(77+[0,2,4,7][s16%4]),t,.4,.35)
        t+=q; i+=1
    prog=[(65,MAJ9),(60,MAJ9),(62,MIN9),(58,MAJ9)]
    t0=0.0; k=0
    while t0<dur-1.2:
        r,qq=prog[k%4]
        for j,n in enumerate(chord(r,qq)[:4]): B.add(piano(n,2.2,.55),t0+j*.08,-.2+j*.12,.55)
        t0+=60/bpm*4; k+=1
    full=B.st(); filt=np.stack([hp(full[0],500),hp(full[1],500)])*.7
    x=np.arange(full.shape[1])/SR; w=np.ones(full.shape[1])
    for qi in (1,3,5,7,9): w=np.where((x>L[qi]['start']-.1)&(x<L[qi+1]['start']-.05),0.0,w)
    sm=np.convolve(w,np.ones(int(.08*SR))/int(.08*SR),'same'); out=filt*(1-sm)+full*sm
    hits=Bus(dur)
    for ai in (2,4,6,8,10): hits.add(piano(84,2.2,.8),L[ai]['start'],.2,.5); hits.add(sub(41,.6,4),L[ai]['start'],0,.4)
    out=reverb(out+hits.st(),.2); n=out.shape[1]; fo=np.ones(n); f=int(1.5*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmChecklist-music.wav'),out*fo)
print('new scores ok')

# ---------- 7. Q&A ----------
if 'filmQA' in T:
    v=T['filmQA']; L=v['lines']; dur=v['total']; B=Bus(dur)
    bpm=96; q=60/bpm/4; t=0.0; i=0
    while t<dur-1.2:
        s16=i%16
        if s16 in (0,10): B.add(kick(),t,0,.55)
        if s16 in (4,12): B.add(clap(),t,0,.3)
        if s16%2==0: B.add(shaker(),t+(q*.14 if s16%4 else 0),.3,.5)
        if s16 in (0,7,10): B.add(sub(43 if (i//16)%2==0 else 38,q*2.5,3),t,0,.4)
        t+=q; i+=1
    prog=[(67,MAJ9),(64,MIN9),(60,MAJ9),(62,SUS)]
    t0=0.0; k=0
    while t0<dur-1.2:
        r,qq=prog[k%4]
        for j,n in enumerate(chord(r,qq)[:4]): B.add(piano(n,2.4,.55),t0+j*.1,-.2+j*.12,.55)
        t0+=60/bpm*4; k+=1
    full=B.st(); filt=np.stack([lp(full[0],800),lp(full[1],800)])*.75
    x=np.arange(full.shape[1])/SR; w=np.ones(full.shape[1])
    for qi in (1,3,5,7): w=np.where((x>L[qi]['start']-.1)&(x<L[qi+1]['start']-.05),0.0,w)
    sm=np.convolve(w,np.ones(int(.08*SR))/int(.08*SR),'same'); out=filt*(1-sm)+full*sm
    hits=Bus(dur)
    for ai in (2,4,6,8): hits.add(piano(86,2.2,.8),L[ai]['start'],.2,.45)
    out=reverb(out+hits.st(),.22); n=out.shape[1]; fo=np.ones(n); f=int(1.5*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmQA-music.wav'),out*fo)
print('qa score ok')

# ---------- 8. Hero film ----------
if 'filmHero' in T:
    v=T['filmHero']; L=v['lines']; dur=v['total']; B=Bus(dur)
    # dusk ambience: distant city hum + low pad
    t=tt(L[4]['start']); hum=lp(rng.standard_normal(len(t)),220)*.25
    B.add(hum*np.minimum(1,t/2)*np.clip((L[4]['start']-t)/2,0,1),0,0,.8)
    B.add(pad([40,47,52,56],L[2]['start']+1.2,900,2.5),0,0,.9)
    for k,m in enumerate([76,71,79,74,83]): B.add(piano(m,3.6,.5),.8+k*1.9,(-.35,.35)[k%2],.65)
    # the turn: thin, then one warm chord on "A home they can trust"
    B.add(pad([52,59,64,68,71],3.2,1600,0.6),L[3]['start']-.05,0,.7)
    for j,n in enumerate([64,68,71,76]): B.add(piano(n,4,.75),L[3]['start']+j*.16,0,.8)
    # the standard: pulse and build
    b0=L[4]['start']; seq=[(52,MAJ9),(57,MAJ9),(49,MIN9),(54,SUS)]
    t0=b0; k=0
    while t0<L[8]['start']-0.3:
        r,qq=seq[k%4]; vel=.6+min(.35,(t0-b0)/16)
        for j,n in enumerate(chord(r,qq)): B.add(piano(n+12 if j<3 else n,2.6,vel),t0+j*.14,-.3+j*.15,.8)
        B.add(pad(chord(r-12,qq[:3]),2.8,1300+900*min(1,(t0-b0)/14)),t0,0,.55)
        for bt in range(4):
            B.add(kick(),t0+bt*.62,0,.35 if t0>=L[5]['start'] else .2)
            if t0>=L[6]['start']: B.add(shaker(),t0+bt*.62+.31,.3,.45)
        t0+=2.48; k+=1
    # the door: riser, boom, bright swell
    d=L[8]['start']+L[8]['words'][-2]['s'] if L[8].get('words') else L[8]['start']+1.9
    B.add(riser(2.0),d-2.0,0,.45); B.add(boom(),d,0,.6)
    for j,n in enumerate([64,68,71,76,80,83]): B.add(piano(n,5,.95),d+.05+j*.12,0,.9)
    B.add(pad([52,59,64,68,71,76],dur-d,2600,0.4),d,0,.7)
    B.add(boom(),L[9]['start']-.03,0,.45)
    B.add(boom(),L[10]['start']-.03,0,.5)
    for j,n in enumerate([64,71,76,80,88]): B.add(piano(n,5,.85),L[10]['start']+.4+j*.15,0,.75)
    out=reverb(B.st(),.4); n=out.shape[1]; fo=np.ones(n); f=int(2.2*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','filmHero-music.wav'),out*fo)
print('hero score ok')

# ---------- 9. Viral: the ring light (UGC storytime) ----------
if 'viralRingLight' in T:
    v=T['viralRingLight']; L=v['lines']; dur=v['total']; B=Bus(dur)
    turn=L[3]['start']+L[3]['words'][3]['s'] if L[3].get('words') else L[3]['start']+1.0  # "It wasn't funny"
    # act 1: light, playful afro-pop groove under the UGC bit
    bpm=104; q=60/bpm/4; t=0.0; i=0
    while t<turn-0.15:
        s16=i%16
        if s16 in (0,6,10): B.add(kick(),t,0,.45)
        if s16 in (4,12): B.add(clap(),t,0,.28)
        if s16%2==0 or s16 in (3,11): B.add(shaker(),t+(q*.12 if s16%4 else 0),.35,.45)
        if s16 in (0,3,10): B.add(sub(45 if (i//16)%2==0 else 41,q*2.2,3),t,0,.35)
        t+=q; i+=1
    for k,(r,qq) in enumerate([(69,MAJ9),(65,MAJ9),(69,MAJ9),(67,SUS)]):
        t0=k*60/bpm*4
        if t0>turn-0.4: break
        for j,n in enumerate(chord(r,qq)[:4]): B.add(piano(n,1.6,.45),t0+j*.08,-.2+j*.12,.5)
    # the reveal sting on "sent me" and the thumb
    B.add(piano(88,1.2,.7),L[1]['start']+L[1]['dur']+.05,.2,.5); B.add(piano(93,1.2,.6),L[1]['start']+L[1]['dur']+.18,-.2,.45)
    # the turn: groove cuts dead, one low note and a heartbeat
    B.add(boom(),turn-.02,0,.35)
    B.add(pad([45,52,57,60],L[6]['start']-turn+.4,700,1.8),turn+.1,0,.75)
    hb=turn+.6
    while hb<L[6]['start']-.3: B.add(heartbeat(),hb,0,.55); B.add(heartbeat(),hb+.28,0,.35); hb+=1.25
    for k,m in enumerate([69,72,64,67]): B.add(piano(m,3.2,.4),L[4]['start']+k*1.6,(-.3,.3)[k%2],.45)
    # the answer: warm chords and a gentle pulse that builds to the close
    b0=L[6]['start']; seq=[(57,MAJ9),(53,MAJ9),(60,MAJ9),(55,SUS)]; t0=b0; k=0
    while t0<dur-1.5:
        r,qq=seq[k%4]; vel=.5+min(.35,(t0-b0)/14)
        for j,n in enumerate(chord(r,qq)): B.add(piano(n+12 if j<3 else n,2.4,vel),t0+j*.12,-.3+j*.15,.7)
        B.add(pad(chord(r-12,qq[:3]),2.6,1200+900*min(1,(t0-b0)/12)),t0,0,.5)
        if t0>=L[7]['start']-.1:
            for bt in range(4): B.add(kick(),t0+bt*.577,0,.3); B.add(shaker(),t0+bt*.577+.29,.3,.4)
        t0+=2.31; k+=1
    e=L[9]['start']
    B.add(riser(1.6),e-1.6,0,.35); B.add(boom(),e,0,.45)
    for j,n in enumerate([69,73,76,81,85]): B.add(piano(n,4.5,.85),e+.05+j*.12,0,.75)
    out=reverb(B.st(),.3); n=out.shape[1]; fo=np.ones(n); f=int(2.0*SR); fo[-f:]=np.linspace(1,0,f)**1.5
    write(os.path.join(ROOT,'public','audio','viralRingLight-music.wav'),out*fo)
print('ring light score ok')
