from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops
import numpy as np
base=Path(__file__).resolve().parent
res=base.parent/'android'/'res'
S=24
N=72*S
AA=Image.Resampling.LANCZOS
def gradient(steps,dx,dy):
    t=np.clip((np.arange(N,dtype=np.float32)[None,:]*dx+np.arange(N,dtype=np.float32)[:,None]*dy)/N,0,1)
    out=np.empty((N,N,3),dtype=np.uint8)
    for k in range(3):out[:,:,k]=np.interp(t,[a for a,c in steps],[int(c[k*2:k*2+2],16) for a,c in steps])
    return Image.fromarray(out).convert('RGBA')
def points(start,*segments):
    p=np.array(start); a=[tuple(p*S)]
    for seg in segments:
        if len(seg)==2: p=np.array(seg);a.append(tuple(p*S));continue
        b,c,d=np.reshape(seg,(3,2));
        for t in np.linspace(0,1,90):a.append(tuple(((1-t)**3*p+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d)*S))
        p=d
    return a
bg=gradient([(0,'3FDBFF'),(.38,'188FFF'),(.69,'1759F0'),(1,'2424A1')],.24,.78)
fg=Image.new('RGBA',bg.size); ink=ImageDraw.Draw(fg)
white='#FFFFFF'
tail=points((29.5,43),(27,50,15.5,44,15.5,52),(15.5,59,26,59,30,56),(35,52,39,52,43,55))
for x,y in tail: ink.ellipse((x-1.55*S,y-1.55*S,x+1.55*S,y+1.55*S),fill=white)
ink.ellipse((41.45*S,53.45*S,44.55*S,56.55*S),fill=white)
shape=points((21,18.5),(43.7,11.3),(45.2,10.8,46.4,11.4,47.2,12.7),(58.4,32.4),(59.3,34,58.8,35.6,57,36.2),(30,46.9),(28.2,47.6,26.9,46.8,26.5,45),(19.1,22),(18.6,20.2,19.3,19,21,18.5))
mask=Image.new('L',fg.size);ImageDraw.Draw(mask).polygon(shape,255)
paper=Image.new('RGBA',bg.size,white)
fold=gradient([(.22,'9AD7FF'),(.64,'EFFBFF')],0,1)
side=Image.new('L',bg.size);ImageDraw.Draw(side).polygon(points((46.15,10),(60,34.8),(26.8,49)),255)
paper.paste(fold,mask=side)
facet=Image.new('L',bg.size);ImageDraw.Draw(facet).polygon(points((18,20),(38,26.4),(28.2,48.5)),255)
paper.paste(gradient([(.27,'BEEAFF'),(.65,'71C5FF')],0,1),mask=facet)
ImageDraw.Draw(paper).polygon(points((38,26.4),(59.5,35.4),(27,49)),'#F4FCFF')
fg.paste(paper,mask=mask)
mono=Image.new('RGBA',fg.size,white);mono.putalpha(fg.getchannel('A'))
ImageDraw.Draw(mono).line(points((45.5,11.2),(37.6,26.7),(29,45.5)),fill=(0,0,0,0),width=2*S)
ImageDraw.Draw(mono).line(points((19.2,20),(37.6,26.7),(58.5,35.3)),fill=(0,0,0,0),width=2*S)
for layer,name in [(fg,'kite_front'),(bg,'kite_back'),(mono,'kite_mono')]:
    if layer!=bg:
        expanded=Image.new('RGBA',(108*S,108*S));expanded.paste(layer,(18*S,18*S));layer=expanded
    layer.resize((432,432),AA).save(res/'drawable-nodpi'/(name+'.png'),optimize=True)
icon=Image.alpha_composite(bg,fg)
def clip(im,r):
    m=Image.new('L',im.size);ImageDraw.Draw(m).rounded_rectangle((0,0,N-1,N-1),r*S,fill=255);im=im.copy();im.putalpha(m);return im
clip(icon,16).resize((1024,1024),AA).save(base/'KiteDock.png')
clip(icon,16).resize((288,288),AA).save(res/'drawable-nodpi'/'kite_home.png')
preview=Image.new('RGB',(760,312),'#EFF3F9');draw=ImageDraw.Draw(preview);draw.rectangle((380,0,760,312),fill='#101827')
for x,size,rad,color in [(190,178,16,'#131E32'),(570,128,36,'#FFFFFF')]:
    tile=clip(icon,rad).resize((size,size),AA);preview.paste(tile,(x-size//2,140-size//2),tile)
    font=ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf',26 if x<300 else 21)
    draw.text((x,140+size//2+12),'KiteDock',font=font,fill=color,anchor='mt')
preview.save(base/'preview.png')
