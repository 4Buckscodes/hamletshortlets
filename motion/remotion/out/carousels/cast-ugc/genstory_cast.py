"""6-second Story (1080x1920) of the 'palace was a printout' carousel. All motion is Web Animations so frames can be stepped exactly."""
import sys, base64
S = '/tmp/claude-0/-home-user/a29f5913-5eba-5bb8-98f1-92bc042fa2fb/scratchpad'
NAVY, IV, GOLD = '#021E35', '#FBF8EE', '#E9BF68'
def b64(p): return 'data:image/png;base64,' + base64.b64encode(open(p, 'rb').read()).decode()
LOCKUP = b64(f'{S}/logo/lockup-ivory.png')
TICK = '<svg viewBox="0 0 44 44" width="52" height="52"><circle cx="22" cy="22" r="22" fill="#E9BF68"/><path d="M12 23 L19 30 L32 15" fill="none" stroke="#021E35" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'

SCRIM = 'linear-gradient(180deg, rgba(2,30,53,.92) 0%, rgba(2,30,53,.72) 24%, rgba(2,30,53,.15) 50%, rgba(2,30,53,.5) 82%, rgba(2,30,53,.9) 100%)'
GREEN2 = 'linear-gradient(180deg, rgba(21,74,45,.9) 0%, rgba(21,74,45,.6) 26%, rgba(21,74,45,.08) 48%, rgba(21,74,45,.55) 80%, rgba(21,74,45,.88) 100%)'
GREEN = 'linear-gradient(180deg, rgba(21,74,45,.88) 0%, rgba(21,74,45,.58) 40%, rgba(21,74,45,.74) 100%)'
END = 'linear-gradient(180deg, rgba(2,30,53,.9) 0%, rgba(2,30,53,.55) 32%, rgba(2,30,53,.4) 60%, rgba(2,30,53,.92) 100%)'

# (start s, end s) per beat
B = [(0, 1.3), (1.3, 2.55), (2.55, 3.8), (3.8, 4.95), (4.95, 6.0)]
layers = []
anims = []   # (selector, keyframes, start_ms, dur_ms, easing)
def A(sel, kf, start, dur, ease='cubic-bezier(.2,.7,.2,1)'): anims.append((sel, kf, int(start * 1000), int(dur * 1000), ease))

def layer(i, photo, scrim, y, inner):
    s, e = B[i]
    if i: A(f'#L{i}', [{'opacity': 0}, {'opacity': 1}], s, 0.16, 'linear')
    A(f'#L{i} .ph', [{'transform': 'scale(1.0)'}, {'transform': 'scale(1.09)'}], s, (6.0 - s) , 'linear')
    if i: A(f'#L{i} .h1', [{'opacity': 0, 'transform': 'translateY(34px)'}, {'opacity': 1, 'transform': 'none'}], s + 0.06, 0.45)
    bg = f'<div class="ph" style="background-image:url(photos/{photo}.jpg);filter:blur(26px);margin:-60px;width:1200px;height:2040px"></div>' if y>0 else ''
    mk = 'mask-image:linear-gradient(180deg,transparent 0,#000 170px);-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 170px);' if y>0 else ''
    layers.append(f'<div class="layer" id="L{i}">{bg}<div class="ph" style="top:{y}px;background-image:url(photos/{photo}.jpg);{mk}"></div>'
                  f'<div class="sc" style="background:{scrim}"></div>{inner}</div>')

def pop(sel, start, dur=0.4, dy=30):
    A(sel, [{'opacity': 0, 'transform': f'translateY({dy}px) scale(.96)'}, {'opacity': 1, 'transform': 'none'}], start, dur)

# 1 hook
s = B[0][0]
layer(0, '35', SCRIM, 120,
  '<div class="t h1" style="top:250px">The palace was a printout.</div>'
  '<div class="polaroid" id="pol"><img src="photos/poly-skyline.jpg" alt=""><div class="cap">As seen online</div></div>'
  '<div class="glass chip" id="c1">Photos can lie.</div>')
A('#pol', [{'opacity': 0, 'transform': 'translateY(-120px) rotate(-14deg)'}, {'opacity': 1, 'transform': 'rotate(-5deg)'}], 0.3, 0.5, 'cubic-bezier(.3,1.4,.4,1)')
pop('#c1', 0.75)
# 2 message
s = B[1][0]
layer(1, '34', SCRIM, 260,
  '<div class="t h1" style="top:250px">Walk away from this message.</div>'
  '<div class="bubble" id="b1" style="left:64px;top:1070px;width:700px">Pay in full today.<br>Two others want it.</div>'
  '<div class="bubble small" id="b2" style="left:64px;top:1300px">Account details below</div>')
pop('#b1', s + 0.3); pop('#b2', s + 0.72)
# 3 look first
s = B[2][0]
items = ['Visited in person', 'Title checked', 'Allowed to let it']
rows = ''.join(f'<div class="li" id="i{k}">{TICK}<span>{t}</span></div>' for k, t in enumerate(items))
layer(2, '33', GREEN2, 250,
  '<div class="t h1" style="top:250px">We look before you book.</div>'
  f'<div class="glass card" id="card3" style="left:64px;top:1170px;width:820px">{rows}</div>')
pop('#card3', s + 0.2, 0.35)
for k in range(3): pop(f'#i{k}', s + 0.4 + k * 0.17, 0.3, 16)
# 4 pay on yes
s = B[3][0]
layer(3, '32', SCRIM, 70,
  '<div class="t h1" style="top:250px">Pay nothing until they say yes.</div>'
  f'<div class="glass light card4" id="card4" style="left:64px;top:1180px;width:952px;color:{NAVY}">'
  '<div class="row" id="r1"><span>Request sent</span><b>₦0</b></div><div class="row last" id="r2"><span>Host says yes</span><b>Now you pay</b></div></div>')
pop('#card4', s + 0.1, 0.3); pop('#r1', s + 0.25, 0.3, 12); pop('#r2', s + 0.6, 0.3, 12)
# 5 end
s = B[4][0]
layer(4, '29', END, 60,
  '<div class="t h1" style="top:250px">Book Lagos<br><span class="hl">without the gamble.</span></div>'
  '<div class="btn" id="btn" style="left:64px;top:1130px">Find your stay · hamlet.rest</div>'
  f'<img id="lock" src="{LOCKUP}" alt="HAMLET" style="position:absolute;left:64px;top:1330px;width:480px;z-index:4">')
pop('#btn', s + 0.35, 0.4); pop('#lock', s + 0.2, 0.4, 14)

CSS = f'''
.urlbug {{ position:absolute; right:64px; top:1596px; z-index:60; font-family:'Jost',Arial,sans-serif; font-weight:600; font-size:42px; color:{IV}; padding:16px 34px; border-radius:999px; background:rgba(2,30,53,.72); border:2px solid rgba(233,191,104,.8); backdrop-filter:blur(10px); }}
html,body {{ margin:0; background:#000; }}
#stage {{ width:1080px; height:1920px; position:relative; overflow:hidden; background:{NAVY}; color:{IV}; isolation:isolate; }}
.layer {{ position:absolute; inset:0; overflow:hidden; isolation:isolate; }}
.ph {{ position:absolute; left:0; top:0; width:1080px; height:1920px; background-size:1080px 1920px; background-repeat:no-repeat; transform-origin:50% 40%; }}
.sc {{ position:absolute; inset:0; }}
.t {{ position:absolute; left:64px; width:952px; font-family:'Jost','Helvetica Neue',Arial,sans-serif; z-index:4; }}
.h1 {{ font-family:'Libre Caslon Display',Georgia,serif; font-size:130px; line-height:1.0; letter-spacing:-1px; text-shadow:0 4px 30px rgba(0,0,0,.35); }}
.glass {{ position:absolute; box-sizing:border-box; z-index:2; border-radius:44px; background:linear-gradient(140deg,rgba(255,255,255,.30),rgba(255,255,255,.10)); border:2px solid rgba(255,255,255,.55);
  backdrop-filter:blur(26px) saturate(1.5); box-shadow:0 40px 80px rgba(0,0,0,.28), inset 0 2px 0 rgba(255,255,255,.7); }}
.glass.light {{ background:linear-gradient(140deg,rgba(255,255,255,.93),rgba(255,255,255,.76)); border-color:rgba(255,255,255,.95); }}
.chip {{ left:64px; top:1360px; padding:24px 36px; font-family:'Jost',Arial,sans-serif; font-size:46px; font-weight:500; }}
.card {{ padding:46px 50px; }}
.card4 {{ padding:20px 50px; }}
.li {{ display:flex; align-items:center; gap:26px; font-family:'Jost',Arial,sans-serif; font-size:50px; font-weight:500; margin:0 0 30px; }} .li:last-child {{ margin-bottom:0; }}
.row {{ display:flex; justify-content:space-between; font-family:'Jost',Arial,sans-serif; font-size:44px; padding:28px 0; border-bottom:2px solid rgba(2,30,53,.14); }} .row.last {{ border-bottom:0; }} .row b {{ font-weight:600; }}
.bubble {{ position:absolute; z-index:3; background:#fff; color:{NAVY}; font-family:'Jost',Arial,sans-serif; font-size:46px; line-height:1.25; padding:30px 34px; border-radius:36px 36px 36px 8px; box-shadow:0 20px 40px rgba(0,0,0,.4); }}
.bubble.small {{ font-size:36px; padding:20px 30px; }}
.polaroid {{ position:absolute; left:560px; top:1000px; z-index:3; width:420px; background:#fff; padding:16px 16px 0; box-shadow:0 30px 60px rgba(0,0,0,.45); }}
.polaroid img {{ width:100%; display:block; }} .polaroid .cap {{ font-family:'Jost',Arial,sans-serif; font-size:34px; font-weight:600; color:{NAVY}; padding:18px 4px 24px; }}
.hl {{ background:linear-gradient(180deg,#F6D88C,#E2B254); color:{NAVY}; padding:0 16px; border-radius:14px; box-shadow:0 14px 30px rgba(233,191,104,.35); text-shadow:none; }}
.btn {{ position:absolute; z-index:4; font-family:'Jost',Arial,sans-serif; font-size:40px; font-weight:600; color:{NAVY}; padding:32px 44px; border-radius:999px; background:linear-gradient(180deg,#F8DE93,#E2B254); box-shadow:0 20px 40px rgba(233,191,104,.4), inset 0 2px 0 rgba(255,255,255,.7); }}
'''
import json
js = 'const ANIMS=' + json.dumps(anims) + ''';
window.__anims=[];
for(const [sel,kf,start,dur,ease] of ANIMS){document.querySelectorAll(sel).forEach(el=>{const a=el.animate(kf,{delay:start,duration:dur,easing:ease,fill:'both'});a.pause();window.__anims.push(a);});}
window.setT=ms=>{window.__anims.forEach(a=>a.currentTime=ms);};
setT(0);'''
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>HAMLET Story 6s: The palace was a printout</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&amp;family=Jost:wght@400;500;600&amp;display=swap"><style>{CSS}</style></head>
<body><div id="stage">{''.join(layers)}<div class="urlbug">hamlet.rest</div></div><script>{js}</script></body></html>'''
open(sys.argv[1], 'w').write(html); print('ok', len(anims))
