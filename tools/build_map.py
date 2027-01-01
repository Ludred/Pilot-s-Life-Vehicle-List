#!/usr/bin/env python3
"""Turns the game radar into the zoomable map of the site (map/ and data/map.js).

  python tools/build_map.py radar.img
  python tools/build_map.py radar.img --over PL_radar_txd.zip PL_radar_san_andreas_overlap.zip SKP_radar_txd.zip

radar.img holds radar00.txd ... on a square grid of 500-unit tiles, row by row from the north-west.
--over lays zips with radarNNNN.txd or radarNNNN_*.png on top, in that order. Their sea (99,130,165) and see-through parts let the map below show.
Leave --over out once your radar.img has everything in it. Needs Python with numpy and Pillow, and about 2 GB of free memory.
"""
import sys,os,re,io,json,math,struct,zipfile,shutil,argparse
import numpy as np
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T=256; UNIT=500; SEA=(115,134,173); SEA_OVER=(99,130,165)
def dxt1(b,w,h):
    a=np.frombuffer(b,np.uint8).reshape(-1,8); c=a[:,:4].copy().view('<u2').astype(int); k=(a[:,4:].copy().view('<u4')[:,0:1]>>(2*np.arange(16,dtype=np.uint32)))&3
    e=np.stack([((c>>11)*255+15)//31,((c>>5&63)*255+31)//63,((c&31)*255+15)//31],2); A,B=e[:,0],e[:,1]; four=(c[:,0]>c[:,1])[:,None]
    L=np.stack([A,B,np.where(four,(2*A+B+1)//3,(A+B)//2),np.where(four,(A+2*B+1)//3,0)],1); return L[np.arange(len(a))[:,None],k].reshape(h//4,w//4,4,4,3).transpose(0,2,1,3,4).reshape(h,w,3).astype(np.uint8)
def txd(b):
    i=b.find(b'DXT1',60)
    if i<0: raise ValueError('only DXT1 radar textures are supported')
    w,h=struct.unpack_from('<HH',b,i+4); n=struct.unpack_from('<I',b,i+12)[0]; return dxt1(b[i+16:i+16+w*h//2],w,h)
def shrink(im,a=None):                                               # to 256 x 256, averaged
    k=im.shape[0]//T
    if k<2: return im.astype(np.float32),(np.ones((T,T),np.float32) if a is None else a)
    a=np.ones(im.shape[:2],np.float32) if a is None else a; s=a.reshape(T,k,T,k).sum((1,3)); return (im*a[...,None]).reshape(T,k,T,k,3).sum((1,3))/np.maximum(s,1e-6)[...,None],s/k/k
def main():
    A=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter); A.add_argument('radar'); A.add_argument('--over',nargs='*',default=[]); o=A.parse_args()
    f=open(o.radar,'rb'); assert f.read(4)==b'VER2','not a version 2 IMG archive'; n=struct.unpack('<I',f.read(4))[0]; E={}
    for _ in range(n):
        p,s,_s,k=struct.unpack('<IHH24s',f.read(32)); m=re.match(r'radar(\d+)\.txd$',k.split(b'\0')[0].decode('latin1').lower())
        if m: E[int(m[1])]=(p*2048,s*2048)
    G=math.ceil(math.sqrt(max(E)+1)); N=G*T; half=G*UNIT/2; print(len(E),'tiles, grid',G,'x',G,', world',int(-half),'to',int(half)); F=np.empty((N,N,3),np.uint8); F[:]=SEA
    for i,(p,s) in E.items(): f.seek(p); r,c=divmod(i,G); F[r*T:r*T+T,c*T:c*T+T]=shrink(txd(f.read(s)))[0]
    for z in o.over:
        Z=zipfile.ZipFile(z); k=0
        for nm in sorted(Z.namelist()):
            m=re.search(r'radar(\d+)[^/]*\.(txd|png)$',nm.lower())
            if not m or int(m[1])>=G*G: continue
            if m[2]=='txd': im=txd(Z.read(nm)); im,a=shrink(im,(np.abs(im.astype(int)-SEA_OVER).sum(2)>14).astype(np.float32))
            else: q=np.asarray(Image.open(io.BytesIO(Z.read(nm))).convert('RGBA')).astype(np.float32); im,a=shrink(q[...,:3],q[...,3]/255)
            r,c=divmod(int(m[1]),G); t=F[r*T:r*T+T,c*T:c*T+T]; t[:]=np.clip(im*a[...,None]+t*(1-a[...,None])+.5,0,255); k+=1
        print(os.path.basename(z),k,'tiles on top')
    for r in range(0,N,T): t=F[r:r+T].astype(np.int16); t_=np.abs(t-SEA).max(2)<7; F[r:r+T][t_]=SEA      # one sea colour
    out=os.path.join(ROOT,'map'); shutil.rmtree(out) if os.path.isdir(out) else None; os.makedirs(out); top=math.ceil(math.log2(G)); have=[]; size=0; L=F
    for z in range(top,-1,-1):
        g=math.ceil(L.shape[0]/T); S=[]
        if L.shape[0]%T: q=np.empty((g*T,g*T,3),np.uint8); q[:]=SEA; q[:L.shape[0],:L.shape[1]]=L; L=q
        for y in range(g):
            for x in range(g):
                t=L[y*T:y*T+T,x*T:x*T+T]
                if (t==SEA).all(): continue
                p=os.path.join(out,'%d-%d-%d.webp'%(z,x,y)); Image.fromarray(np.ascontiguousarray(t)).save(p,'WEBP',quality=80,method=4); size+=os.path.getsize(p); S.append(y*g+x)
        have.append([g,S]); print('zoom',z,g,'x',g,len(S),'pictures')
        if g>1: L=np.concatenate([(L[i:i+T].astype(np.uint16).reshape(-1,2,L.shape[1]//2,2,3).sum((1,3),dtype=np.uint16)//4).astype(np.uint8) for i in range(0,L.shape[0],T)])
    with open(os.path.join(ROOT,'data','map.js'),'w') as h: h.write('// Made by tools/build_map.py, do not edit by hand.\nwindow.MAP='+json.dumps(dict(half=half,grid=G,top=top,sea='#%02x%02x%02x'%SEA,levels=have[::-1]),separators=(',',':'))+';\n')
    print('%.1f MB'%(size/1e6))
if __name__=='__main__': main()
