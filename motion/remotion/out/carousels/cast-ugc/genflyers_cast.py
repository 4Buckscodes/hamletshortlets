import sys, base64
S='/tmp/claude-0/-home-user/a29f5913-5eba-5bb8-98f1-92bc042fa2fb/scratchpad'
NAVY,IV='#021E35','#FBF8EE'
def b64(p): return 'data:image/png;base64,'+base64.b64encode(open(p,'rb').read()).decode()
LOCK=b64(f'{S}/logo/lockup-ivory.png')
TICK='<svg viewBox="0 0 44 44" width="46" height="46"><circle cx="22" cy="22" r="22" fill="#E9BF68"/><path d="M12 23 L19 30 L32 15" fill="none" stroke="#021E35" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
SCRIM='linear-gradient(180deg, rgba(251,248,238,.82) 0%, rgba(251,248,238,.58) 26%, rgba(251,248,238,0) 48%, rgba(2,30,53,0) 62%, rgba(2,30,53,.78) 86%, rgba(2,30,53,.95) 100%)'
def foot(): return (f'<img src="{LOCK}" style="position:absolute;left:64px;bottom:62px;width:330px;z-index:5"><div class="pill" style="right:64px;bottom:62px">Find your stay · hamlet.rest</div>')
def lst(items): return '<div class="glass pn">'+''.join(f'<div class="li">{TICK}<span>{t}</span></div>' for t in items)+'</div>'
def rec(rows): return '<div class="glass light pr">'+''.join(f'<div class="row{" last" if i==len(rows)-1 else ""}"><span>{a}</span><b>{b}</b></div>' for i,(a,b) in enumerate(rows))+'</div>'
def bub(t): return f'<div class="bubblewrap"><div class="tag">Dramatisation · a message to walk away from</div><div class="bubble">{t}</div></div>'
# (name, photo, head-center in 1920px image, headline, sub, panel, flip-light?)
F=[('01-lagos-verified','21',840,'Lagos,<br>verified.','Every home is visited before it goes live.',lst(['Visited before it goes live','Same as the photos'])),
   ('02-same-as-the-photos','22',696,'Same as<br>the photos.','We visit every home before it goes live.',lst(['Visited in person','Request first'])),
   ('03-request-first','24',552,'Request first.','₦0 is charged until the host says yes.',rec([('Request sent','₦0'),('Host says yes','Now you pay')])),
   ('04-pay-today-not-here','34',538,'Pay today?<br>Not here.','Request first. Pay when the host says yes.',bub('Pay in full today. Two others want it.')),
   ('05-address-after-booking','26',552,'Address after<br>booking.','Exact address unlocks once booking is confirmed.',lst(['Request first','₦0 until the host accepts'])),
   ('06-your-stay-sorted','25',696,'Your stay,<br>sorted.','Book Lagos without the gamble.',''),
   ('07-plan-the-fun','27',720,'Plan the fun.<br>Skip the gamble.','Visited first. Request first. Address after booking.',''),
   ('08-bring-your-people','28',880,'Bring your<br>people.','Lagos stays, visited before they go live.',''),
   ('09-find-your-stay','31',552,'Find your<br>stay.','Lagos, verified.',''),
   ('10-we-look-before-you-book','33',540,'We look before<br>you book.','Every home is visited before it goes live.',lst(['Visited in person','Request first','Address after booking'])),
   ('11-host-says-yes','40',440,'Pay when the<br>host says yes.','Request first. ₦0 is charged until they do.',''),
   ('12-same-as-photos-visit','38',560,'Same as<br>the photos.','Visited before it goes live.','')]
def render(n,ph,H,h,sub,panel):
    k=h.count('<br>')+1
    T=640+(k-1)*30  # target head centre
    y=T-H
    y=min(y,150) if y>0 else y
    y=max(y,-570)
    cap=''
    bg=f'<div class="ph" style="background-image:url(photos/{ph}.jpg);filter:blur(22px) brightness(1);transform:scale(1.2)"></div>' if y>0 else ''
    seam=f'<div style="position:absolute;left:0;top:{y}px;width:1080px;height:140px;z-index:1;background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,0))"></div>' if y>0 else ''
    mask='-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 130px);mask-image:linear-gradient(180deg,transparent 0,#000 130px);' if y>0 else ''
    return (f'<div class="slide" data-name="{n}">{bg}<div class="ph" style="top:{y}px;height:1920px;background-image:url(photos/{ph}.jpg);{mask}"></div><div class="ph" style="background:{SCRIM}"></div>'
            f'<div class="t head" style="left:64px;top:90px;width:952px">{h}</div><div class="t sub" style="left:64px;top:{90+120*k+24}px;width:952px">{sub}</div>{panel}{foot()}</div>')
CSS=f'''body{{margin:0;padding:32px;background:#e9eaee}}.board{{display:flex;flex-wrap:wrap;gap:20px}}.cell{{width:324px;height:405px;overflow:hidden;position:relative}}.cell .slide{{transform:scale(.3);transform-origin:0 0}}
.slide{{width:1080px;height:1350px;position:relative;overflow:hidden;background:{NAVY};color:{IV};isolation:isolate}}.ph{{position:absolute;left:0;top:0;width:1080px;height:1350px;background-size:1080px 1920px;background-repeat:no-repeat;z-index:0}}
.t{{position:absolute;z-index:4;font-family:'Jost',Arial,sans-serif;color:{NAVY}}}.head{{font-family:'Libre Caslon Display',Georgia,serif;font-size:124px;line-height:1;letter-spacing:-1px}}.sub{{font-size:44px;line-height:1.25;font-weight:500}}
.glass{{position:absolute;box-sizing:border-box;z-index:3;border-radius:40px;background:linear-gradient(140deg,rgba(255,255,255,.30),rgba(255,255,255,.10));border:2px solid rgba(255,255,255,.55);backdrop-filter:blur(26px) saturate(1.5);box-shadow:0 40px 80px rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.7);color:{IV}}}
.glass.light{{background:linear-gradient(140deg,rgba(255,255,255,.94),rgba(255,255,255,.78));border-color:#fff;color:{NAVY}}}
.pn{{left:64px;bottom:190px;padding:34px 42px;width:700px;background:linear-gradient(140deg,rgba(2,30,53,.62),rgba(2,30,53,.42))}}.li{{display:flex;align-items:center;gap:22px;font-family:'Jost',Arial,sans-serif;font-size:42px;font-weight:500;margin:0 0 20px}}.li:last-child{{margin:0}}
.pr{{left:64px;bottom:190px;width:952px;padding:12px 44px}}.row{{display:flex;justify-content:space-between;font-family:'Jost',Arial,sans-serif;font-size:40px;padding:22px 0;border-bottom:2px solid rgba(2,30,53,.14)}}.row.last{{border-bottom:0}}.row b{{font-weight:600}}
.bubblewrap{{position:absolute;left:64px;bottom:190px;z-index:3}}.tag{{display:inline-block;font-family:'Jost',Arial,sans-serif;font-size:26px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:{NAVY};background:#E9BF68;padding:8px 18px;border-radius:999px;margin-bottom:16px}}
.bubble{{background:#fff;color:{NAVY};font-family:'Jost',Arial,sans-serif;font-size:44px;line-height:1.25;padding:28px 34px;border-radius:34px 34px 34px 8px;box-shadow:0 20px 40px rgba(0,0,0,.4);max-width:700px}}
.pill{{position:absolute;z-index:5;font-family:'Jost',Arial,sans-serif;font-size:30px;font-weight:600;color:{NAVY};padding:22px 32px;border-radius:999px;background:linear-gradient(180deg,#F8DE93,#E2B254);box-shadow:0 16px 34px rgba(233,191,104,.35),inset 0 2px 0 rgba(255,255,255,.7)}}'''
cells=''.join(f'<figure style="margin:0"><div class="cell">{render(*f)}</div></figure>' for f in F)
open(sys.argv[1],'w').write(f'<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Jost:wght@400;500;600&display=swap"><style>{CSS}</style></head><body><div class="board">{cells}</div></body></html>')
