# Recolorea el piloto (traje rojo -> negro y azul eléctrico) y reescribe el .glb con las texturas nuevas
import json,struct,io,sys
import numpy as np
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]
b=open(src,'rb').read();l=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+l]);bin_=b[20+l+8:20+l+8+struct.unpack('<I',b[20+l:24+l])[0]]
views=[bytes(bin_[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]) for v in j['bufferViews']]
BLUE=np.array([0.10,0.42,1.0])     # azul eléctrico
def arr(im): return np.asarray(im.convert('RGB')).astype(np.float32)/255
def redness(a):
    r,g,bb=a[...,0],a[...,1],a[...,2];m=np.maximum(g,bb);return np.clip((r-m)/np.maximum(r,1e-3),0,1),r
def suit(a):
    t,r=redness(a);t=np.clip((t-0.25)/0.5,0,1)[...,None]
    black=(0.035+0.17*r**1.4)[...,None]*np.array([1,1.05,1.25])        # negro con el sombreado del rojo
    v=a.max(-1);s=(v-a.min(-1))/np.maximum(v,1e-3);w=np.clip((v-0.55)/0.25,0,1)*np.clip((0.22-s)/0.12,0,1)
    blue=BLUE*(0.35+0.75*v)[...,None];blue=np.clip(blue,0,1)
    out=a*(1-t)+black*t;out=out*(1-w[...,None])+blue*w[...,None];return out
def acento(a):
    t,r=redness(a);t=np.clip((t-0.25)/0.5,0,1)[...,None]
    blue=np.clip(BLUE*(0.25+0.85*r)[...,None],0,1);return a*(1-t)+blue*t
mats={m['name']:m for m in j['materials']}
def img_of(mat):return j['textures'][mats[mat]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
for mat,fn in [('RT_DriverSuit',suit),('RT_Gloves',acento),('RT_Helemt',acento)]:
    i=img_of(mat);bv=j['images'][i]['bufferView'];im=Image.open(io.BytesIO(views[bv]))
    out=Image.fromarray((np.clip(fn(arr(im)),0,1)*255+0.5).astype(np.uint8));o=io.BytesIO();out.save(o,'PNG',optimize=True);views[bv]=o.getvalue()
    out.save(f'/home/claude/viz/tex/new_{mat}.png')
# reconstruir el binario
nb=bytearray()
for k,v in enumerate(views):
    while len(nb)%4:nb.append(0)
    j['bufferViews'][k]['byteOffset']=len(nb);j['bufferViews'][k]['byteLength']=len(v);nb+=v
while len(nb)%4:nb.append(0)
j['buffers'][0]['byteLength']=len(nb)
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4:js+=b' '
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(nb))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(nb),0x004E4942)+bytes(nb)
open(dst,'wb').write(out);print('ok',len(out))
