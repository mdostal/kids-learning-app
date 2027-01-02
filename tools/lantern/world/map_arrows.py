#!/usr/bin/env python3
"""The picture map's arrows (ow-16): the knitted round window, the land that looks out of it and the cream arrow.

Everything is cut from the game's own paintings; nothing is generated. One file, props/map-arrows.webp, a grid of
280 px cells at twice the map's size, in the order of MAP_ARROW_FRAMES (src/core/lantern/mapArrows.ts).
A new stop of the map needs a window of its own: cut it here with `window` (the landmark's outline is drawn by hand)
and add its frame. Design: .pHive/design/picture-map-slides/brief.md.

    python3 tools/lantern/world/map_arrows.py
"""
import os
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/')
OUT = A + 'lantern/props/map-arrows.webp'
CELL, ACROSS = 280, 3
BROWN = (58, 36, 21)


def land(col, row=-1, span=4):
    """4 x 4 tiles of the painting at half size."""
    w, h = 688, 384
    im = Image.new('RGB', (w * span, h * span))
    for r in range(span):
        for c in range(span):
            x, y = col + c, row + r
            f = 'worlds/winter-isometric-map.jpg' if (x, y) == (0, 0) else f'worlds/tiles/c{x}r{y}.webp'
            im.paste(Image.open(A + 'lantern/' + f).convert('RGB').resize((w, h), Image.LANCZOS), (c * w, r * h))
    return im


felt=Image.open(A+'lantern/places/sky-medallion.webp').convert('RGB').crop((70,85,186,201)).resize((348,348),Image.LANCZOS)
# even the felt's light out, keep its weave, and bring it to cream paper #fff3d6
f=np.asarray(felt).astype(float); low=np.asarray(felt.filter(ImageFilter.GaussianBlur(30))).astype(float)
feltA=np.clip(np.array([255,243,214])-3+(f-low)*1.5,0,255)
def tex(a,size,rot=0):
    i=Image.fromarray(a.astype('uint8')); 
    if rot: i=i.rotate(90,expand=True)
    return i.resize((max(size[0],i.width),max(size[1],i.height)),Image.LANCZOS).crop((0,0,*size))
def shape(poly,size,r,S=4):
    """A rounded polygon as a mask. poly in design px, r = corner radius."""
    k=2*S; im=Image.new('L',(size[0]*k,size[1]*k),0)
    ImageDraw.Draw(im).polygon([(x*k,y*k) for x,y in poly],fill=255)
    b=im.filter(ImageFilter.GaussianBlur(r*k*.55)).point(lambda v:255 if v>127 else 0)
    return b.resize((size[0]*2,size[1]*2),Image.LANCZOS)
def inset(m,px):
    a=np.asarray(m).astype(float)/255
    from collections import deque
    i=Image.fromarray((a*255).astype('uint8'))
    k=int(px*2)
    for _ in range(k): i=i.filter(ImageFilter.MinFilter(3)) if _%2 else ImageChops.darker(ImageChops.darker(ImageChops.offset(i,1,0),ImageChops.offset(i,-1,0)),ImageChops.darker(ImageChops.offset(i,0,1),ImageChops.offset(i,0,-1)))
    return i
def bevel(rgb,m,width,amt):
    """Light from the upper left, as on the painted signs."""
    h=np.asarray(m.filter(ImageFilter.GaussianBlur(width))).astype(float)/255
    gy,gx=np.gradient(h); l=-(gx*.6+gy*1.0)*-1
    l=(gx*.6+gy*1.0); l=l/max(1e-6,np.abs(l).max())
    return np.clip(rgb+l[...,None]*amt,0,255)
def over(base,rgb,m):
    a=(np.asarray(m).astype(float)/255)[...,None]
    c=rgb if isinstance(rgb,np.ndarray) else np.ones(base.shape[:2]+(3,))*np.array(rgb)
    A0=base[...,3:]/255; o=a+A0*(1-a)
    base[...,:3]=np.where(o>0,(c*a+base[...,:3]*A0*(1-a))/np.maximum(o,1e-6),0); base[...,3:]=o*255
def chevron(size,c,d,half,deep,w,S=4):
    k=2*S; im=Image.new('L',(size[0]*k,size[1]*k),0); dr=ImageDraw.Draw(im)
    ux,uy=d; px,py=-uy,ux; x,y=c
    p=[(x-ux*deep/2+px*half*s,y-uy*deep/2+py*half*s) for s in(-1,1)]; tip=(x+ux*deep/2,y+uy*deep/2)
    for a in p: dr.line([(a[0]*k,a[1]*k),(tip[0]*k,tip[1]*k)],fill=255,width=int(w*k))
    for q in [*p,tip]: dr.ellipse([(q[0]-w/2)*k,(q[1]-w/2)*k,(q[0]+w/2)*k,(q[1]+w/2)*k],fill=255)
    return im.resize((size[0]*2,size[1]*2),Image.LANCZOS)
def shadow(m,dy,blur,al):
    s=ImageChops.offset(m,0,int(dy*2)).filter(ImageFilter.GaussianBlur(blur*2)); return s.point(lambda v:int(v*al))
M=12 # room for the shadow
SZ=116; KN=98                                     # box of the ring picture, diameter of the knit (design px)
def ring():
    """The knitted ring with its cream felt line: the top buttons' own knit."""
    size=(SZ+2*M,SZ+2*M); n=size[0]*2; c=n/2
    def disc(r,S=4):
        i=Image.new('L',(n*S,n*S),0); ImageDraw.Draw(i).ellipse([(c-r*2)*S,(c-r*2)*S,(c+r*2)*S,(c+r*2)*S],fill=255); return i.resize((n,n),Image.LANCZOS)
    out=np.zeros((n,n,4)); R=KN/2
    over(out,(40,24,14),shadow(disc(R+7),5,3,.5)); over(out,BROWN,disc(R+7)); 
    over(out,bevel(np.asarray(tex(feltA,(n,n))).astype(float),disc(R+4),3,22),disc(R+4))
    hud=Image.open(A+'ui/hud/map.png').convert('RGBA'); k=KN*2/194
    h=hud.resize((round(224*k),)*2,Image.LANCZOS); can=Image.new('RGBA',(n,n)); can.paste(h,(round(c-111*k),round(c-110*k)))
    a=np.asarray(can).astype(float); al=np.asarray(ImageChops.darker(can.getchannel('A'),disc(R+1)))
    over(out,a[...,:3],Image.fromarray(al)); over(out,(27,34,57),disc(R*80/97+.5))
    return Image.fromarray(out.clip(0,255).astype('uint8'),'RGBA')
def window(land,org,cx,cy,r,poly,pale=0,lift=1.06):
    """The land inside the ring, its landmark standing out over the knit. Same box as the ring picture.
    `pale` (0..1) takes the land behind towards snow and `lift` lightens the landmark, for a dark one."""
    n=(SZ+2*M)*2; R=KN/2*80/97*2; k=R/r; im=ImageOps.expand(land,300); org=(org[0]+300,org[1]+300)
    half=n/2/k; box=(org[0]+cx-half,org[1]+cy-half,org[0]+cx+half,org[1]+cy+half)
    p=im.transform((n,n),Image.EXTENT,box,Image.BICUBIC) if k>=1 else im.resize((n,n),Image.LANCZOS,box=box)
    S=4; t=lambda x,y:((x-cx)*k*S+n/2*S,(y-cy)*k*S+n/2*S)
    def mk(fn): i=Image.new('L',(n*S,n*S),0); fn(ImageDraw.Draw(i)); return i.resize((n,n),Image.LANCZOS)
    circ=mk(lambda d:d.ellipse([(n/2-R)*S,(n/2-R)*S,(n/2+R)*S,(n/2+R)*S],fill=255))
    cut=mk(lambda d:d.polygon([t(*q) for q in poly],fill=255))
    rgb=np.asarray(p).astype(float); out=np.zeros((n,n,4)); over(out,rgb+(np.array([236,240,240])-rgb)*pale,circ)
    rim=ImageChops.subtract(circ,circ.filter(ImageFilter.GaussianBlur(7)).point(lambda v:min(255,int(v*1.25))))
    over(out,(20,26,48),rim.point(lambda v:int(v*.8)))          # the window is deep: shade inside the knit
    sh=ImageChops.offset(cut,3,5).filter(ImageFilter.GaussianBlur(4)).point(lambda v:int(v*.5))
    ringonly=ImageChops.subtract(mk(lambda d:d.ellipse([(n/2-KN-2)*S,(n/2-KN-2)*S,(n/2+KN+2)*S,(n/2+KN+2)*S],fill=255)),circ)
    over(out,(20,18,30),ImageChops.multiply(sh,ringonly)); over(out,np.clip(rgb*lift+4,0,255),cut)
    return Image.fromarray(out.clip(0,255).astype('uint8'),'RGBA')
def tab(d,pressed=False):
    """The cream arrow. Pressed (Calm, which has no squash) it is darker."""
    W,H=(52,76) if d[0] else (76,52); size=(W+2*M,H+2*M)
    P=[(2,4),(12,0),(W+4,H/2),(12,H),(2,H-4)] if d[0] else [(4,H-2),(0,H-12),(W/2,-4),(W,H-12),(W-4,H-2)]
    if d[0]<0: P=[(W-x,y) for x,y in P]
    if d[1]>0: P=[(x,H-y) for x,y in P]
    m=shape([(x+M,y+M) for x,y in P],size,8); W2=(size[0]*2,size[1]*2); out=np.zeros((W2[1],W2[0],4))
    over(out,(40,24,14),shadow(m,4,2.5,.5)); over(out,BROWN,m); f=inset(m,3)
    fc=np.asarray(tex(feltA,W2)).astype(float)*(np.array([232,200,138])/np.array([255,243,214]) if pressed else 1)
    over(out,bevel(fc,f,3,24),f)
    c=(W/2-3*(1 if d[0]>0 else -1),H/2) if d[0] else (W/2,H/2-3*(1 if d[1]>0 else -1))
    over(out,BROWN,chevron(size,(c[0]+M,c[1]+M),d,15,14,10))
    return Image.fromarray(out.clip(0,255).astype('uint8'),'RGBA')


def lantern():
    """The red paper lantern of today's path, 37 high on the arrow."""
    S = 8; im = Image.new('RGBA', (120 * S, 140 * S)); d = ImageDraw.Draw(im); z = lambda *v: [a * S for a in v]
    d.line(z(60, 6, 60, 20), '#5a3a1c', 5 * S); d.rounded_rectangle(z(40, 18, 80, 28), 4 * S, '#7a4b25')
    for x in (52, 60, 68): d.line(z(x, 120, x, 137), '#ffcf6b', 3 * S)
    d.ellipse(z(12, 26, 108, 118), '#7a1f14'); d.ellipse(z(16, 30, 104, 114), '#d8402e')
    d.ellipse(z(40, 44, 80, 100), '#ec8a40')
    d.ellipse(z(44, 27, 76, 117), None, '#ffb45a', 3 * S); d.line(z(18, 72, 102, 72), '#ffb45a', 3 * S)
    d.rounded_rectangle(z(42, 112, 78, 122), 4 * S, '#7a4b25')
    return im.resize((120, 140), Image.LANCZOS)


LH=[(222,27),(227,38),(238,48),(245,62),(247,72),(241,77),(241,86),(250,92),(248,112),(236,120),(228,200),(222,250),(146,250),(156,200),(174,118),(172,88),(188,80),(189,70),(192,58),(202,46),(216,38)]
ML=[(80,136),(84,128),(206,42),(221,40),(226,50),(252,108),(262,140),(277,170),(277,210),(262,240),(235,251),(210,250),(180,262),(88,206),(94,160)]

# The dome house of the first island (ow-22), from its outline in src/core/lantern/islandPaint.ts.
DM=[((8420+x/2.6-3*1376)/2-2140,(200+y/2.6+768)/2-480) for x,y in [(310,225),(400,165),(440,105),(530,73),(610,95),(655,150),(668,185),(748,212),(742,460),(718,590),(680,625),(680,710),(595,712),(500,771),(280,705),(95,628),(135,435),(300,310)]]

def main():
    cells = [ring(), window(land(-2), (280, 580), 172, 166, 118, ML, pale=.62, lift=1.34), window(land(0), (2130, 250), 198, 170, 122, LH),
             tab((-1, 0)), tab((1, 0)), tab((-1, 0), True), tab((1, 0), True), lantern(), window(land(3), (2140, 480), 88, 88, 74, DM)]
    sheet = Image.new('RGBA', (CELL * ACROSS, CELL * -(-len(cells) // ACROSS)))
    for i, im in enumerate(cells):
        sheet.paste(im, (i % ACROSS * CELL + (CELL - im.width) // 2, i // ACROSS * CELL + (CELL - im.height) // 2))
    sheet.save(OUT, quality=86, method=6)
    print(os.path.relpath(OUT), sheet.size, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
