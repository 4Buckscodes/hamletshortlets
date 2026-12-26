#!/usr/bin/env python3
"""Mix recorded voiceover lines over the music bed, with the music ducking under the voice.

Put one recording per line in motion/voiceover/ named 01.wav ... 09.wav (wav, mp3 or m4a also fine
if ffmpeg can read it). Missing lines are skipped. Then run from the motion folder:
    python3 mix-voiceover.py            # writes remotion/public/audio/music-vo.wav, used by the OwnersDay composition
Cue times below match the on-screen captions."""
import subprocess, glob, os, wave, numpy as np
SR=44100
CUES={1:(0.5,'Lagos. Early morning.'),2:(2.6,'Your flat is empty again.'),3:(4.9,'No bookings. No income.'),
 4:(7.2,'Then your phone buzzes.'),5:(9.8,'A guest sends a request.'),6:(12.3,'They pay only after you accept.'),
 7:(14.2,'Pass four checks, and you earn our badge.'),8:(17.3,'Your nights get booked.'),
 9:(19.4,'List your Lagos stay on HAMLET. No wahala.')}
def load(p):
    tmp='/tmp/_vo.wav'; subprocess.run(['ffmpeg','-y','-loglevel','error','-i',p,'-ac','1','-ar',str(SR),'-af','loudnorm=I=-16:TP=-2,silenceremove=1:0:-50dB',tmp],check=True)
    with wave.open(tmp) as w: return np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)/32768
def music():
    with wave.open('assets/soundtrack-day2.wav') as w: a=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)/32768
    return a.reshape(-1,2)
m=music(); N=len(m); vo=np.zeros(N); used=[]
for k,(at,txt) in CUES.items():
    f=next(iter(glob.glob(f'voiceover/{k:02d}.*')),None)
    if not f: continue
    v=load(f); i=int(at*SR); 
    if i+len(v)>N: v=v[:N-i]
    vo[i:i+len(v)]+=v; used.append(k)
if not used: raise SystemExit('No recordings found in motion/voiceover/ (01.wav ... 09.wav).')
def smooth(x,sec):  # moving average ('same' length), via a running sum
    w=int(sec*SR); c=np.concatenate([[0],np.cumsum(np.pad(x,(w//2,w-1-w//2)))]); return (c[w:]-c[:-w])/w
duck=smooth(1-.6*np.clip(smooth(np.abs(vo),.25)*12,0,1),.12)
mix=m*duck[:,None]*0.9+vo[:,None]*1.0
mix=np.tanh(mix*1.1); mix/=max(1e-9,np.abs(mix).max())/.89
with wave.open('remotion/public/audio/music-vo.wav','wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes())
print('Mixed lines:',used,'-> remotion/public/audio/music-vo.wav')
