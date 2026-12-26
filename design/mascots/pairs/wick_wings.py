# the moth's wings: an old map. Drawn flat, laid on the wings.
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, math, random
def noise(w,h,cell,seed):
    r=np.random.default_rng(seed); g=(r.random((h//cell+3,w//cell+3))*255).astype(np.uint8)
    return np.asarray(Image.fromarray(g).resize((w+2*cell,h+2*cell),Image.BICUBIC),np.float32)[cell:cell+h,cell:cell+w]/255
def draw(path,seed=3,W=1024):
    n=sum(noise(W,W,c,seed+i)*k for i,(c,k) in enumerate(((256,.5),(128,.28),(64,.14),(32,.08))))
    a,b,c=np.array([236,205,150]),np.array([214,160,96]),np.array([176,104,58])
    land=n[...,None]; im=(a*(1-land)+b*land)
    sea=(n>.56)[...,None]; im=np.where(sea,np.array([88,132,122])*(1.15-land*.35)+20,im)
    lines=np.abs(((n*22)%1)-.5)>.44; im=np.where((lines&~sea[...,0])[...,None],im*.78,im); coast=np.abs(n-.56)<.006; im=np.where(coast[...,None],np.array([92,52,34]),im)
    p=Image.fromarray(im.clip(0,255).astype(np.uint8)); d=ImageDraw.Draw(p); ink=(104,48,34)
    # the route
    pts=[(180,900),(260,760),(400,700),(470,560),(610,520),(700,380),(840,300)]
    for q,r in zip(pts,pts[1:]):
        L=math.dist(q,r); k=int(L//34)
        for i in range(0):
            t0,t1=i/k,(i+.55)/k; d.line([(q[0]+(r[0]-q[0])*t0,q[1]+(r[1]-q[1])*t0),(q[0]+(r[0]-q[0])*t1,q[1]+(r[1]-q[1])*t1)],fill=(190,40,46),width=11)
    x,y=840,300
    for s in (): d.line([(x-38,y-38*s),(x+38,y+38*s)],fill=(190,40,46),width=16)
    for x,y in pts[1:-1]: d.ellipse([x-15,y-15,x+15,y+15],fill=(248,226,180),outline=ink,width=6)
    for i in range(14):
        r=random.Random(seed*50+i); x,y=r.randint(80,940),r.randint(80,940)
        if n[y,x]<.5: d.polygon([(x-26,y+18),(x,y-26),(x+26,y+18)],fill=(226,186,128),outline=ink); d.line([(x,y-26),(x+8,y-4),(x+2,y+16)],fill=ink,width=4)
    p.save(path)
    g=Image.new('RGB',(W,W)); e=ImageDraw.Draw(g)
    for q,r in zip(pts,pts[1:]): e.line([q,r],fill=(255,150,30),width=14)
    for x,y in pts: e.ellipse([x-24,y-24,x+24,y+24],fill=(255,180,70))
    g=Image.blend(g,g.filter(ImageFilter.GaussianBlur(16)),.45); g.save(path.replace('map','route'))
