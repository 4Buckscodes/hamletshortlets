"""HAMLET carousel v4: short words, stock photography instead of Ade. Photos live in ./photos/crop4/."""
import sys, base64
S = '/tmp/claude-0/-home-user/a29f5913-5eba-5bb8-98f1-92bc042fa2fb/scratchpad'
NAVY, IV, GOLD = '#021E35', '#FBF8EE', '#E9BF68'

def b64(p):
    return 'data:image/png;base64,' + base64.b64encode(open(p, 'rb').read()).decode()
LOGO = {k: b64(f'{S}/logo/{k}.png') for k in ['lockup-ivory', 'mono-ivory']}

def ph(file, scrim, y=0):
    bg = f'<div class="ph" style="background-image:url(photos/{file}.jpg);background-size:1080px 1920px;filter:blur(24px);transform:scale(1.2)"></div>' if y>0 else ''
    mask = '-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 140px);mask-image:linear-gradient(180deg,transparent 0,#000 140px);' if y>0 else ''
    return (bg + f'<div class="ph" style="top:{y}px;height:1920px;background-image:url(photos/{file}.jpg);background-size:1080px 1920px;background-repeat:no-repeat;{mask}"></div>'
            f'<div class="ph" style="background:{scrim}"></div>')

SCRIM_TOP = 'linear-gradient(180deg, rgba(2,30,53,.88) 0%, rgba(2,30,53,.70) 28%, rgba(2,30,53,.18) 55%, rgba(2,30,53,.55) 85%, rgba(2,30,53,.9) 100%)'
SCRIM_ALL = 'linear-gradient(180deg, rgba(2,30,53,.9) 0%, rgba(2,30,53,.78) 40%, rgba(2,30,53,.82) 100%)'

def chrome(n, total, last=False):
    mark = '' if last else f'<img src="{LOGO["mono-ivory"]}" alt="HAMLET" style="position:absolute;left:64px;top:1240px;height:52px;z-index:5">'
    swipe = '' if last else f'<div class="t sm" style="right:64px;top:1252px">Swipe →</div>'
    return (f'<div class="t sm" style="left:64px;top:60px">@hamletrest</div><div class="t sm" style="right:64px;top:60px">{n}/{total}</div>'
            + mark + '<div class="t sm b" style="left:0;width:1080px;text-align:center;top:1252px">hamlet.rest</div>' + swipe)

TICK = '<svg viewBox="0 0 44 44" width="44" height="44"><circle cx="22" cy="22" r="22" fill="{bg}"/><path d="M12 23 L19 30 L32 15" fill="none" stroke="{fg}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
CROSS = '<svg viewBox="0 0 44 44" width="44" height="44"><circle cx="22" cy="22" r="22" fill="{bg}"/><path d="M15 15 L29 29 M29 15 L15 29" fill="none" stroke="{fg}" stroke-width="4.5" stroke-linecap="round"/></svg>'

slides = []
# 1
slides.append(dict(name='01-hook', body=ph('35', SCRIM_TOP, 110)
  + f'''<div class="t h1" style="left:64px;top:120px;width:960px">The palace was a printout.</div>
<div class="polaroid" style="left:610px;top:430px"><img src="photos/poly-skyline.jpg" alt=""><div class="cap">As seen online</div></div>
<div class="glass" style="left:64px;top:1000px;padding:22px 32px"><div class="p">Photos can lie.</div></div>'''))
# 2
slides.append(dict(name='02-the-message', body=ph('34', SCRIM_TOP, 150)
  + f'''<div class="t h1" style="left:64px;top:120px;width:960px">Walk away from this message.</div>
<div class="bubble" style="left:64px;top:860px;width:640px">Pay in full today. Two others want it.</div>
<div class="bubble small" style="left:64px;top:1030px">Account details below</div>'''))
# 3
items = ['Visited in person', 'Title checked', 'Allowed to let it']
rows = ''.join(f'<div class="li">{TICK.format(bg=GOLD, fg=NAVY)}<span>{t}</span></div>' for t in items)
slides.append(dict(name='03-we-look-first', body=ph('33', 'linear-gradient(180deg, rgba(21,74,45,.88) 0%, rgba(21,74,45,.55) 30%, rgba(21,74,45,.10) 50%, rgba(21,74,45,.55) 80%, rgba(21,74,45,.85) 100%)', 80)
  + f'''<div class="t h1" style="left:64px;top:120px;width:960px">We look before you book.</div>
<div class="glass" style="left:64px;top:880px;width:700px;padding:36px 44px">{rows}</div>'''))
# 4
slides.append(dict(name='04-pay-on-yes', body=ph('32', SCRIM_TOP, -94)
  + f'''<div class="t h1" style="left:64px;top:120px;width:960px">Pay nothing until they say yes.</div>
<div class="glass light" style="left:64px;top:960px;width:952px;padding:18px 44px;color:{NAVY}">
  <div class="row"><span>Request sent</span><b>₦0</b></div>
  <div class="row last"><span>Host says yes</span><b>Now you pay</b></div></div>'''))
# 5
def card(x, photo, title, lines, light):
    mk = TICK.format(bg=GOLD, fg=NAVY) if light else CROSS.format(bg='rgba(255,255,255,.2)', fg=IV)
    rows = ''.join(f'<div class="li2">{mk}<span>{l}</span></div>' for l in lines)
    cls = 'glass light lift' if light else 'glass dim'
    col = NAVY if light else IV
    return (f'<div class="{cls}" style="left:{x}px;top:420px;width:452px;height:690px;overflow:hidden;color:{col}">'
            f'<div class="cphoto" style="background-image:url(photos/{photo}.jpg)"></div>'
            f'<div style="padding:26px 36px"><div class="h3">{title}</div>{rows}</div></div>')
slides.append(dict(name='05-two-ways', body='<div class="ph" style="background:radial-gradient(110% 85% at 70% 30%, #4A78A6 0%, #2F5578 45%, #1A3653 100%)"></div>'
  + f'<div class="t h1" style="left:64px;top:120px;width:960px">Lagos, two ways.</div>'
  + card(64, 'card-left', 'The usual way', ['Old photos', 'Pay first', 'Silence'], False)
  + card(564, 'card-right', 'On HAMLET', ['Visited first', 'Pay after a yes', 'Address after booking'], True)))
# 6
slides.append(dict(name='06-book', last=True, body=ph('29', 'linear-gradient(180deg, rgba(2,30,53,.88) 0%, rgba(2,30,53,.45) 30%, rgba(2,30,53,.10) 55%, rgba(2,30,53,.92) 100%)', -30)
  + f'''<div class="t h1" style="left:64px;top:120px;width:960px">Book Lagos<br><span class="hl">without the gamble.</span></div>
<div class="btn" style="left:64px;top:1000px">Find your stay · hamlet.rest</div>
<img src="{LOGO['lockup-ivory']}" alt="HAMLET" style="position:absolute;left:64px;top:1130px;width:380px;z-index:4">'''))

N = len(slides)
CSS = f'''
body {{ margin:0; padding:32px; background:#e9eaee; font-family:system-ui,sans-serif; color:#111; }}
.board {{ display:flex; flex-wrap:wrap; gap:20px; }}
.cell {{ width:324px; height:405px; overflow:hidden; position:relative; }}
.cell .slide {{ transform:scale(.3); transform-origin:0 0; }}
.cap2 {{ font-size:13px; margin-top:6px; }}
.slide {{ width:1080px; height:1350px; position:relative; overflow:hidden; background:{NAVY}; color:{IV}; isolation:isolate; }}
.ph {{ position:absolute; left:0; top:0; width:1080px; height:1350px; background-repeat:no-repeat; z-index:0; }}
.t {{ position:absolute; font-family:'Jost','Helvetica Neue',Arial,sans-serif; z-index:4; }}
.sm {{ font-size:26px; font-weight:500; }} .b {{ font-weight:600; }}
.h1 {{ font-family:'Libre Caslon Display',Georgia,serif; font-size:120px; line-height:1.0; letter-spacing:-1px; text-shadow:0 4px 30px rgba(0,0,0,.35); }}
.h3 {{ font-family:'Jost',Arial,sans-serif; font-size:40px; font-weight:600; margin-bottom:22px; }}
.p {{ font-family:'Jost',Arial,sans-serif; font-size:42px; font-weight:500; }}
.glass {{ position:absolute; box-sizing:border-box; z-index:2; border-radius:40px; background:linear-gradient(140deg,rgba(255,255,255,.30),rgba(255,255,255,.10)); border:2px solid rgba(255,255,255,.55);
  backdrop-filter:blur(26px) saturate(1.5); box-shadow:0 40px 80px rgba(0,0,0,.28), inset 0 2px 0 rgba(255,255,255,.7); }}
.glass.light {{ background:linear-gradient(140deg,rgba(255,255,255,.92),rgba(255,255,255,.74)); border-color:rgba(255,255,255,.95); }}
.glass.dim {{ background:linear-gradient(140deg,rgba(2,30,53,.62),rgba(2,30,53,.42)); border-color:rgba(255,255,255,.28); }}
.glass.lift {{ box-shadow:0 50px 90px rgba(0,0,0,.35), 0 0 0 6px rgba(233,191,104,.6), inset 0 2px 0 rgba(255,255,255,.9); }}
.li {{ display:flex; align-items:center; gap:22px; font-family:'Jost',Arial,sans-serif; font-size:44px; font-weight:500; margin:0 0 26px; }} .li:last-child {{ margin-bottom:0; }}
.li2 {{ display:flex; align-items:center; gap:18px; font-family:'Jost',Arial,sans-serif; font-size:36px; font-weight:500; margin:0 0 22px; line-height:1.15; }}
.li svg,.li2 svg {{ flex:none; }}
.cphoto {{ height:300px; background-size:cover; background-position:center; }}
.row {{ display:flex; justify-content:space-between; font-family:'Jost',Arial,sans-serif; font-size:40px; padding:24px 0; border-bottom:2px solid rgba(2,30,53,.14); }} .row.last {{ border-bottom:0; }} .row b {{ font-weight:600; }}
.bubble {{ position:absolute; z-index:3; background:#fff; color:{NAVY}; font-family:'Jost',Arial,sans-serif; font-size:40px; line-height:1.25; padding:26px 30px; border-radius:32px 32px 32px 8px; box-shadow:0 20px 40px rgba(0,0,0,.4); }}
.bubble.small {{ font-size:32px; padding:18px 26px; opacity:.94; }}
.polaroid {{ position:absolute; z-index:3; width:380px; background:#fff; padding:16px 16px 0; transform:rotate(-5deg); box-shadow:0 30px 60px rgba(0,0,0,.45); }}
.polaroid img {{ width:100%; display:block; }} .polaroid .cap {{ font-family:'Jost',Arial,sans-serif; font-size:32px; font-weight:600; color:{NAVY}; padding:18px 4px 22px; }}
.hl {{ background:linear-gradient(180deg,#F6D88C,#E2B254); color:{NAVY}; padding:0 16px; border-radius:14px; box-shadow:0 14px 30px rgba(233,191,104,.35); text-shadow:none; }}
.btn {{ position:absolute; z-index:4; font-family:'Jost',Arial,sans-serif; font-size:36px; font-weight:600; color:{NAVY}; padding:28px 40px; border-radius:999px; background:linear-gradient(180deg,#F8DE93,#E2B254); box-shadow:0 20px 40px rgba(233,191,104,.4), inset 0 2px 0 rgba(255,255,255,.7); }}
'''
def slide_html(i, s):
    return (f'<figure style="margin:0"><div class="cell"><div class="slide" data-name="{s["name"]}">{chrome(i + 1, N, s.get("last"))}{s["body"]}</div></div>'
            f'<figcaption class="cap2">{i + 1}. {s["name"][3:].replace("-", " ").capitalize()}</figcaption></figure>')
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Carousel: The palace was a printout (photos)</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&amp;family=Jost:wght@400;500;600&amp;display=swap"><style>{CSS}</style></head>
<body><h2 style="font-size:20px">HAMLET carousel v4: short words, stock photography</h2><div class="board">{''.join(slide_html(i, s) for i, s in enumerate(slides))}</div></body></html>'''
open(sys.argv[1], 'w').write(html); print('slides', N)
