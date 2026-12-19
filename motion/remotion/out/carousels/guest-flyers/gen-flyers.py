"""HAMLET guest flyers, 9 standalone 1080x1350 posts, photo + glass. Photos in ./photos/."""
import sys, base64
S = '/tmp/claude-0/-home-user/a29f5913-5eba-5bb8-98f1-92bc042fa2fb/scratchpad'
NAVY, IV, GOLD = '#021E35', '#FBF8EE', '#E9BF68'
def b64(p): return 'data:image/png;base64,' + base64.b64encode(open(p, 'rb').read()).decode()
LOCK = b64(f'{S}/logo/lockup-ivory.png')
TICK = '<svg viewBox="0 0 44 44" width="46" height="46"><circle cx="22" cy="22" r="22" fill="#E9BF68"/><path d="M12 23 L19 30 L32 15" fill="none" stroke="#021E35" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
CROSS = '<svg viewBox="0 0 44 44" width="46" height="46"><circle cx="22" cy="22" r="22" fill="rgba(2,30,53,.12)"/><path d="M15 15 L29 29 M29 15 L15 29" fill="none" stroke="#021E35" stroke-width="4.5" stroke-linecap="round"/></svg>'
SCRIM_A = 'linear-gradient(180deg, rgba(2,30,53,.90) 0%, rgba(2,30,53,.70) 30%, rgba(2,30,53,.22) 55%, rgba(2,30,53,.55) 82%, rgba(2,30,53,.93) 100%)'
SCRIM_A2 = 'linear-gradient(180deg, rgba(2,30,53,.88) 0%, rgba(2,30,53,.62) 30%, rgba(2,30,53,.30) 58%, rgba(2,30,53,.62) 84%, rgba(2,30,53,.94) 100%)'

def foot(big=False):
    return (f'<img src="{LOCK}" alt="HAMLET" style="position:absolute;left:64px;bottom:62px;width:330px;z-index:5">'
            '<div class="pill" style="right:64px;bottom:62px">Find your stay · hamlet.rest</div>')

def panel(kind, items=None):
    if kind == 'list':
        rows = ''.join(f'<div class="li">{TICK}<span>{t}</span></div>' for t in items)
        return f'<div class="glass pn">{rows}</div>'
    if kind == 'receipt':
        rows = ''.join(f'<div class="row{" last" if k == len(items) - 1 else ""}"><span>{a}</span><b>{b}</b></div>' for k, (a, b) in enumerate(items))
        return f'<div class="glass light pr">{rows}</div>'
    if kind == 'bubble':
        return ('<div class="bubblewrap"><div class="tag">A message to walk away from</div>'
                f'<div class="bubble">{items[0]}</div></div>')
    return ''

F = []
def flyer(name, photo, layout, head, sub, pk=None, pitems=None, scrim=SCRIM_A, pos='center', ph=760):
    F.append(dict(name=name, photo=photo, layout=layout, head=head, sub=sub, pk=pk, pitems=pitems, scrim=scrim, pos=pos, ph=ph))

flyer('01-lagos-verified', 'i4No07Qvhl4', 'A', 'Lagos,<br>verified.', 'Every home is visited before it goes live.', 'list', ['Visited in person', 'Request first', 'Address after booking'], pos='center 30%')
flyer('02-same-as-the-photos', '2cfj0Y5ch00', 'A', 'Same as<br>the photos.', 'We visit every home before it goes live.', 'list', ['Visited before it goes live', 'Same as the photos'], scrim=SCRIM_A2)
flyer('03-request-first', '81fRHbVliQI', 'B', 'Request first.', '₦0 is charged until the host says yes.', 'receipt', [('Request sent', '₦0'), ('Host says yes', 'Now you pay')], pos='center top', ph=760)
flyer('04-pay-today', 'M8zn6yGzICU', 'B', 'Pay today?<br>Not here.', 'Request first. You pay only when the host says yes.', 'bubble', ['Pay in full today. Two others want it.'], pos='center 12%', ph=700)
flyer('05-address', 'kjqrogxpEuA', 'A', 'Address after<br>booking.', 'The exact address unlocks once your booking is confirmed.', 'receipt', [('Booking confirmed', 'Address unlocked')], scrim=SCRIM_A2)
flyer('06-your-stay-sorted', 'EuKP3F5-faY', 'A', 'Your stay,<br>sorted.', 'Find it. Request it. Pay when the host says yes.', 'list', ['Find your stay', 'Send a request', 'Pay after a yes'], scrim=SCRIM_A2)
flyer('07-skip-the-gamble', 'apk1y0L58JQ', 'B', 'Plan the fun.<br>Skip the gamble.', 'Visited first. Request first. Address after booking.', None, None, pos='center 12%', ph=820)
flyer('08-bring-your-people', 'qr17t5ZXsRE', 'A', 'Bring your<br>people.', 'Request a stay in Lagos. ₦0 until the host says yes.', None, None, scrim=SCRIM_A2)
flyer('09-find-your-stay', 'vNsHRR6tZ6I', 'B', 'Find<br>your stay.', 'Lagos, verified.', 'cta', None, pos='center 8%', ph=800)

def render(f):
    if f['layout'] == 'A':
        bg = (f'<div class="ph" style="background-image:url(photos/{f["photo"]}.jpg);background-position:{f["pos"]}"></div><div class="ph" style="background:{f["scrim"]}"></div>')
        text = f'<div class="t head" style="left:64px;top:96px;width:952px">{f["head"]}</div><div class="t sub" style="left:64px;top:{96 + 120 * (1 + f["head"].count("<br>")) + 28}px;width:952px">{f["sub"]}</div>'
    else:
        h = f['ph']; n = f['head'].count('<br>') + 1
        bg = (f'<div class="ph" style="height:{h}px;background-image:url(photos/{f["photo"]}.jpg);background-position:{f["pos"]}"></div>'
              f'<div class="ph" style="background:linear-gradient(180deg,rgba(2,30,53,0) 0%,rgba(2,30,53,0) {int(h*.5)}px,rgba(2,30,53,.8) {int(h*.86)}px,{NAVY} {h}px)"></div>')
        ht = h - 70
        text = (f'<div class="t head" style="left:64px;top:{ht}px;width:952px;font-size:110px">{f["head"]}</div>'
                f'<div class="t sub" style="left:64px;top:{ht + 112 * n + 14}px;width:952px">{f["sub"]}</div>')
    if f['pk'] == 'cta':
        body = '<div class="btn" style="left:64px;top:1050px">hamlet.rest</div>'
        return f'<div class="slide" data-name="{f["name"]}">{bg}{text}{body}<img src="{LOCK}" alt="HAMLET" style="position:absolute;left:64px;bottom:62px;width:340px;z-index:5"></div>'
    return f'<div class="slide" data-name="{f["name"]}">{bg}{text}{panel(f["pk"], f["pitems"]) if f["pk"] else ""}{foot()}</div>'

CSS = f'''
body {{ margin:0; padding:32px; background:#e9eaee; font-family:system-ui,sans-serif; }}
.board {{ display:flex; flex-wrap:wrap; gap:20px; }}
.cell {{ width:324px; height:405px; overflow:hidden; position:relative; }} .cell .slide {{ transform:scale(.3); transform-origin:0 0; }}
.slide {{ width:1080px; height:1350px; position:relative; overflow:hidden; background:{NAVY}; color:{IV}; isolation:isolate; }}
.ph {{ position:absolute; left:0; top:0; width:1080px; height:1350px; background-size:cover; z-index:0; }}
.t {{ position:absolute; z-index:4; font-family:'Jost','Helvetica Neue',Arial,sans-serif; }}
.head {{ font-family:'Libre Caslon Display',Georgia,serif; font-size:124px; line-height:1.0; letter-spacing:-1px; text-shadow:0 4px 30px rgba(0,0,0,.35); }}
.sub {{ font-size:42px; line-height:1.25; font-weight:500; text-shadow:0 2px 18px rgba(0,0,0,.45); }}
.glass {{ position:absolute; box-sizing:border-box; z-index:3; border-radius:40px; background:linear-gradient(140deg,rgba(255,255,255,.30),rgba(255,255,255,.10)); border:2px solid rgba(255,255,255,.55);
  backdrop-filter:blur(26px) saturate(1.5); box-shadow:0 40px 80px rgba(0,0,0,.28), inset 0 2px 0 rgba(255,255,255,.7); }}
.glass.light {{ background:linear-gradient(140deg,rgba(255,255,255,.94),rgba(255,255,255,.78)); border-color:rgba(255,255,255,.95); color:{NAVY}; }}
.pn {{ left:64px; bottom:190px; padding:34px 42px; width:700px; }}
.li {{ display:flex; align-items:center; gap:22px; font-family:'Jost',Arial,sans-serif; font-size:42px; font-weight:500; margin:0 0 20px; }} .li:last-child {{ margin-bottom:0; }}
.pr {{ left:64px; bottom:190px; width:952px; padding:12px 44px; }}
.row {{ display:flex; justify-content:space-between; font-family:'Jost',Arial,sans-serif; font-size:40px; padding:22px 0; border-bottom:2px solid rgba(2,30,53,.14); }} .row.last {{ border-bottom:0; }} .row b {{ font-weight:600; }}
.bubblewrap {{ position:absolute; left:64px; bottom:190px; z-index:3; }}
.tag {{ font-family:'Jost',Arial,sans-serif; font-size:30px; font-weight:500; margin:0 0 16px 6px; opacity:.9; }}
.bubble {{ background:#fff; color:{NAVY}; font-family:'Jost',Arial,sans-serif; font-size:44px; line-height:1.25; padding:28px 34px; border-radius:34px 34px 34px 8px; box-shadow:0 20px 40px rgba(0,0,0,.4); max-width:700px; }}
.pill {{ position:absolute; z-index:5; font-family:'Jost',Arial,sans-serif; font-size:30px; font-weight:600; color:{NAVY}; padding:22px 32px; border-radius:999px; background:linear-gradient(180deg,#F8DE93,#E2B254); box-shadow:0 16px 34px rgba(233,191,104,.35), inset 0 2px 0 rgba(255,255,255,.7); }}
.btn {{ position:absolute; z-index:4; font-family:'Jost',Arial,sans-serif; font-size:48px; font-weight:600; color:{NAVY}; padding:34px 58px; border-radius:999px; background:linear-gradient(180deg,#F8DE93,#E2B254); box-shadow:0 20px 40px rgba(233,191,104,.4), inset 0 2px 0 rgba(255,255,255,.7); }}
'''
cells = ''.join(f'<figure style="margin:0"><div class="cell">{render(f)}</div><figcaption style="font-size:13px;margin-top:6px">{f["name"]}</figcaption></figure>' for f in F)
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>HAMLET guest flyers</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&amp;family=Jost:wght@400;500;600&amp;display=swap"><style>{CSS}</style></head>
<body><h2 style="font-size:20px">HAMLET guest flyers: photo + glass</h2><div class="board">{cells}</div></body></html>'''
open(sys.argv[1], 'w').write(html); print(len(F))
