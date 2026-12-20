"""Cut the cast out of their photos (rembg, u2net_human_seg) and build a clean background plate for parallax.
Usage: python make-cast-cutouts.py 35 22 ...   (needs: pip install "rembg[cpu]" scipy pillow)"""
import glob, sys
import numpy as np
from PIL import Image, ImageFilter
from rembg import new_session, remove
src='/home/user/hamlet-ade-carousel/characters/scenes/'
out='/home/user/hamletshortlets/motion/remotion/public/img/cast/'
s=new_session('u2net_human_seg')
from scipy.ndimage import gaussian_filter as gf
def fill(img,valid):
    w,h=img.size; sw,sh=w//8,h//8
    a=np.asarray(img.resize((sw,sh),Image.BILINEAR)).astype(np.float32)
    v=(np.asarray(valid.resize((sw,sh),Image.BILINEAR)).astype(np.float32)/255>0.9).astype(np.float32)
    cur=a.copy(); known=v.copy()
    for r in (30,14,7,3):
        num=np.stack([gf(cur[...,c]*known,r) for c in range(3)],-1); den=gf(known,r)[...,None]+1e-4
        est=num/den
        cur=np.where(known[...,None]>0.5,cur,est)
        known=np.maximum(known,(den[...,0]>0.02).astype(np.float32))
    return Image.fromarray(np.clip(cur,0,255).astype(np.uint8)).resize((w,h),Image.BICUBIC)
for n in sys.argv[1:]:
    f=glob.glob(src+f'{n}-*.jpg')[0]
    im=Image.open(f).convert('RGB').resize((1080,1920),Image.LANCZOS)
    cut=remove(im,session=s)
    al=cut.split()[3]
    al=al.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))  # erode a hair to kill halos
    fg=cut.copy(); fg.putalpha(al); fg.save(out+f'{n}-fg.png')
    hole=al.point(lambda p:255 if p>20 else 0).filter(ImageFilter.MaxFilter(25))
    valid=hole.point(lambda p:255-p)
    plate=fill(im,valid)
    m=hole.filter(ImageFilter.GaussianBlur(8))
    Image.composite(plate,im,m).save(out+f'{n}-bg.jpg',quality=90)

    print(n,'ok',flush=True)
