import sys,os
src=open('/home/user/hamletshortlets/motion/remotion/scripts/make-score.py').read().split('\n')
__file__='/home/user/hamletshortlets/motion/remotion/scripts/make-score.py'
exec('\n'.join(src[:52-1]))
D=6.0; B=Bus(D)
def pluck(m,d=.5): t=tt(d); f=mtof(m); return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*2.01*f*t)+.15*np.sin(2*np.pi*3*f*t))*np.exp(-t*7)*np.minimum(1,t*500)*.5
def whoosh(d=.35):
    t=tt(d); x=hp(lp(rng.standard_normal(len(t)),5000),600)*np.sin(np.pi*t/d)**1.5; return x*.18
def thud(): return sub(40,.35,9)*.9
def chime(m,d=1.2): t=tt(d); f=mtof(m); return (np.sin(2*np.pi*f*t)+.3*np.sin(2*np.pi*2.76*f*t))*np.exp(-t*3.2)*np.minimum(1,t*600)*.4
# beat 1: slightly uneasy, A minor add9, soft piano
B.add(pad(chord(45,[0,3,7,14]),1.6,1200,.4),0.0,g=.5)
for i,(m,a) in enumerate([(57,0.0),(64,0.28),(67,0.56),(71,0.9)]): B.add(piano(m,1.6,.55),a,pan=-.2+.15*i,g=.9)
B.add(thud(),0.3,g=.5); B.add(chime(88,.7),0.75,g=.35,pan=.3)
# beat 2: tension, low pulse
B.add(whoosh(),1.18,g=1.); B.add(pad(chord(43,[0,3,7]),1.35,900,.3),1.3,g=.55)
B.add(heartbeat(),1.3,g=1.0); B.add(heartbeat(),1.62,g=.7); B.add(heartbeat(),2.0,g=.8); B.add(heartbeat(),2.32,g=.55)
B.add(pluck(69,.3),1.6,pan=-.3,g=.5); B.add(pluck(69,.3),2.02,pan=-.3,g=.4)
# beat 3: resolve to major, checklist ticks
B.add(whoosh(),2.42,g=1.2)
B.add(pad(chord(48,[0,4,7,11,14]),1.4,2200,.15),2.55,g=.8)
for i,m in enumerate([60,64,67,71]): B.add(piano(m,1.8,.7),2.55+.08*i,pan=-.3+.2*i,g=.9)
for k,(a,m) in enumerate([(2.95,79),(3.12,83),(3.29,86)]): B.add(pluck(m,.5),a,pan=.25,g=.7); B.add(tick(),a,g=.8)
# beat 4: warm, zero naira then payoff
B.add(whoosh(),3.68,g=1.)
B.add(pad(chord(53,[0,4,7,11,14]),1.25,2400,.15),3.8,g=.8)
for i,m in enumerate([65,69,72,76]): B.add(piano(m,1.6,.65),3.8+.1*i,pan=-.2+.15*i,g=.85)
B.add(chime(84,1.0),4.05,g=.6,pan=.2); B.add(chime(91,1.0),4.4,g=.6,pan=-.2)
# beat 5: lift, button, logo
B.add(riser(.5),4.45,g=.5); B.add(whoosh(),4.85,g=1.1)
B.add(pad(chord(48,[0,7,12,16,19,23]),1.2,3400,.1),4.95,g=1.0)
for i,m in enumerate([60,67,72,76,79]): B.add(piano(m,1.5,.8),4.95+.06*i,pan=-.3+.15*i,g=.9)
B.add(chime(96,1.0),5.3,g=.5); B.add(boom()[:int(1.0*SR)]*.45,4.95)
st=reverb(B.st(),.35)[:,:int(D*SR)]
f=np.ones(st.shape[1]); n=int(.5*SR); f[-n:]=np.linspace(1,0,n)**1.5; st=st*f
write('/tmp/story6s-music.wav',st,.8); print('ok')
