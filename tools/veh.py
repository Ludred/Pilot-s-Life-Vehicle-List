#!/usr/bin/env python3
"""GTA SA / Project Eagle vehicle reader and renderer. Needs only numpy and Pillow.

  python3 veh.py data   FILES_DIR out/vehicles.json            all vehicle facts in one JSON
  python3 veh.py render FILES_DIR out/img --ids 400-420        one picture per vehicle and view
         [--views front34,rear34,side,front,rear,top] [--size 900x560] [--ss 2] [--bg none|studio|#rrggbb]
         [--color 0|1|..|r,g,b[/r,g,b]] [--extras auto|none|all|1,2] [--format webp|png] [--jobs 4]
  python3 veh.py sheet  out/img sheet.jpg [--cols 8]           contact sheet of rendered pictures
  python3 veh.py info   FILES_DIR MODEL                        parts, textures, paint slots of one model

FILES_DIR holds any mix of .zip / .img (VER2) / loose .dff .txd, plus vehicles.ide, handling.cfg, carcols.dat, *.gxt, *.fxt.
"""
import sys,os,re,io,json,math,struct,zipfile,zlib,argparse
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
# ------------------------------------------------------------------ files
class Files:
    def __init__(s,root):
        s.e={}; s.p={}
        for d,_,fs in sorted(os.walk(root)):
            for f in sorted(fs): s.add(os.path.join(d,f))
    def add(s,p):
        l=p.lower(); b=os.path.basename(l); b=re.sub(r'^[0-9a-f]{8}-','',b)                       # chat uploads get an 8-hex prefix
        if l.endswith('.zip'):
            for i in zipfile.ZipFile(p).infolist():
                if not i.is_dir(): s.e.setdefault(os.path.basename(i.filename).lower(),[]).append(('zip',p,i.filename))
        elif l.endswith('.img'):
            with open(p,'rb') as f:
                if f.read(4)!=b'VER2': return
                n=struct.unpack('<I',f.read(4))[0]; d=f.read(32*n)
            for i in range(n):
                o,a,c,nm=struct.unpack_from('<IHH24s',d,i*32); s.e.setdefault(nm.split(b'\0')[0].decode('latin1').lower(),[]).append(('img',p,(o*2048,(a or c)*2048)))
        else: s.e.setdefault(b,[]).append(('file',p,None))
    def has(s,n): return n.lower() in s.e
    def names(s,ext): return sorted(k for k in s.e if k.endswith(ext))
    def read(s,n):                                                   # the last file found wins
        k,p,x=s.e[n.lower()][-1]
        if k=='file': return open(p,'rb').read()
        if k=='zip':
            if p not in s.p: s.p[p]=zipfile.ZipFile(p)
            return s.p[p].read(x)
        with open(p,'rb') as f: f.seek(x[0]); return f.read(x[1])
    def text(s,n): return s.read(n).decode('cp1252','replace') if s.has(n) else ''
# ------------------------------------------------------------------ text data
def read_ide(t):
    V=[]; bad=[]; grp='Base game'; on=False
    for ln,l in enumerate(t.splitlines(),1):
        q=l.strip()
        if q.startswith('#'):
            m=re.match(r'#\s*(.+?(?:vehicles|cars)|special)\s*$',q,re.I)
            if m and len(m[1])<50 and not m[1].lower().startswith('cars have'): grp=m[1]
            continue
        if q.lower()=='cars': on=True; continue
        if q.lower()=='end': on=False; continue
        if not on or not q[:1].isdigit(): continue
        a=[x for x in re.split(r'[,\s]+',q.split('#')[0]) if x]      # some lines miss a comma, so split on both
        if len(a)<11: bad.append((ln,l)); continue
        v=dict(id=int(a[0]),model=a[1].lower(),txd=a[2].lower(),type=a[3],handling=a[4].upper(),gxt=a[5],anims=a[6],cls=a[7],freq=int(a[8]),flags=a[9],comprules=a[10],group=grp)
        try:
            if len(a)>=14: v.update(wheel_id=int(a[11]),wheel_front=float(a[12]),wheel_rear=float(a[13]))
        except ValueError: bad.append((ln,l))
        if len(a) not in(11,15): bad.append((ln,l))
        V.append(v)
    return V,bad
HK={1:'mass',2:'turn_mass',3:'drag',11:'gears',12:'max_velocity',13:'acceleration',14:'inertia',15:'drive',16:'engine',17:'brake',20:'steering_lock',30:'price'}
def read_handling(t):
    H={}
    for l in t.splitlines():
        a=l.split(';')[0].split()
        if len(a)<31 or not re.match(r'[A-Za-z0-9_]',a[0]) or a[0][0] in'!$%^': continue
        d={}
        for i,k in HK.items():
            try: d[k]=a[i] if k in('drive','engine') else float(a[i])
            except ValueError: d[k]=None
        d['drive']={'F':'front','R':'rear','4':'all'}.get(d['drive'],d['drive']); d['engine']={'P':'petrol','D':'diesel','E':'electric'}.get(d['engine'],d['engine']); H.setdefault(a[0].upper(),d)
    return H
def read_carcols(t):
    P=[]; C={}; sec=None
    for l in t.splitlines():
        q=l.split('#')[0].strip()
        if not q: continue
        if q.lower() in('col','car','car4'): sec=q.lower(); continue
        if q.lower()=='end': sec=None; continue
        a=[x for x in re.split(r'[,\s.]+',q) if x]
        if sec=='col': P.append(tuple(int(x) for x in a[:3]))
        elif sec: n=2 if sec=='car' else 4; z=[int(x) for x in a[1:] if x.lstrip('-').isdigit()]; C[a[0].lower()]=[z[i:i+n] for i in range(0,len(z)-n+1,n)]
    return P,C
def jamcrc(k): return ~zlib.crc32(k.upper().encode('latin1'))&0xffffffff
def read_gxt(b):
    R={}
    if len(b)<12 or b[4:8]!=b'TABL': return R
    n=struct.unpack_from('<I',b,8)[0]//12
    for i in range(n):
        nm,o=struct.unpack_from('<8sI',b,12+12*i); o+=0 if b[o:o+4]==b'TKEY' else 8
        if b[o:o+4]!=b'TKEY': continue
        z=struct.unpack_from('<I',b,o+4)[0]; t=o+8+z+8
        for q in range(z//8):
            a,h=struct.unpack_from('<II',b,o+8+8*q); e=b.find(b'\0',t+a); R.setdefault(h,b[t+a:e].decode('cp1252','replace'))
    return R
def read_fxt(t): return {m[1].upper():m[2].strip() for m in re.finditer(r'^\s*([^\s#;]\S{0,7})\s+(.+)$',t,re.M)}
def load(root):
    F=Files(root); V,bad=read_ide(F.text('vehicles.ide')); H=read_handling(F.text('handling.cfg')); P,C=read_carcols(F.text('carcols.dat')); G={}; X={}
    for n in F.names('.gxt'):
        for h,s in read_gxt(F.read(n)).items(): G.setdefault(h,s)
    for n in F.names('.fxt'): X.update(read_fxt(F.text(n)))
    for v in V:
        s=X.get(v['gxt'].upper()) or G.get(jamcrc(v['gxt'])); v['name']=re.sub(r'~.~','',s) if s else None; v['stats']=H.get(v['handling']); v['colors']=[[P[c] if 0<=c<len(P) else None for c in k] for k in C.get(v['model'],[])]; v['has_dff']=F.has(v['model']+'.dff'); v['has_txd']=F.has(v['txd']+'.txd')
    return F,V,bad
# ------------------------------------------------------------------ DFF
def kids(b,o,e):
    while o+12<=e:
        t,s,v=struct.unpack_from('<III',b,o)
        if t==0 and s==0: return
        if o+12+s>len(b) and o+12+(s&0xffffff)<=len(b): s&=0xffffff         # some models have a scrambled size here
        yield t,o+12,min(o+12+s,len(b)),v; o+=12+s
def geometry(b,o,e):
    g=dict(tex=[],col=[],v=np.zeros((0,3)),n=None,uv=None,t=np.zeros((0,3),int),m=np.zeros(0,int)); bm=None
    for t,x,z,v in kids(b,o,e):
        if t==1:
            fl,un,na,nt,nv,_=struct.unpack_from('<HBBIII',b,x); un=un or(2 if fl&0x80 else 1 if fl&4 else 0); x+=16
            if ((((v>>14)&0x3ff00)+0x30000)|((v>>16)&0x3f) if v&0xffff0000 else v<<8)<0x34000: x+=12
            if na&1: continue
            if fl&8: x+=4*nv
            if un: g['uv']=np.frombuffer(b,'<f4',2*nv,x).reshape(-1,2)
            x+=8*nv*un; T=np.frombuffer(b,'<u2',4*nt,x).reshape(-1,4); g['t']=T[:,[1,0,3]].astype(int); g['m']=T[:,2].astype(int); x+=8*nt+16; hv,hn=struct.unpack_from('<II',b,x); x+=8
            if hv: g['v']=np.frombuffer(b,'<f4',3*nv,x).reshape(-1,3).astype(float); x+=12*nv
            if hn: g['n']=np.frombuffer(b,'<f4',3*nv,x).reshape(-1,3).astype(float)
        elif t==8:
            for t1,a,c,_ in kids(b,x,z):
                if t1!=7: continue
                nm=None; col=(255,)*4
                for t2,q,r,_ in kids(b,a,c):
                    if t2==1: col=struct.unpack_from('<4B',b,q+4)
                    elif t2==6:
                        for t3,h,k,_ in kids(b,q,r):
                            if t3==2 and nm is None: nm=b[h:k].split(b'\0')[0].decode('latin1').lower()
                g['tex'].append(nm or None); g['col'].append(tuple(col))
        elif t==3:
            for t1,a,c,_ in kids(b,x,z):
                if t1!=0x50E: continue
                kind,n,_t=struct.unpack_from('<III',b,a); q=a+12; TT=[];MM=[]
                for _ in range(n):
                    k,m=struct.unpack_from('<II',b,q); q+=8
                    if q+4*k>c: break
                    i=np.frombuffer(b,'<u4',k,q).astype(int); q+=4*k
                    if kind==1 and k>2: w=np.stack([i[:-2],i[1:-1],i[2:]],1); w[1::2]=w[1::2][:,[1,0,2]]
                    else: w=i[:len(i)//3*3].reshape(-1,3)
                    w=w[(w[:,0]!=w[:,1])&(w[:,1]!=w[:,2])&(w[:,0]!=w[:,2])]; TT.append(w); MM.append(np.full(len(w),m))
                if TT: bm=(np.concatenate(TT),np.concatenate(MM))
    if bm is not None and (not len(g['t']) or len(set(bm[1]))>len(set(g['m']))): g['t'],g['m']=bm
    if len(g['t']): k=(g['t']<len(g['v'])).all(1); g['t'],g['m']=g['t'][k],g['m'][k]
    return g
def read_dff(b):
    """-> frames [name, 4x4 world matrix (row vectors), parent], atomics [(frame, geometry)]"""
    fr=[];G=[];A=[]
    for t,o,e,_ in kids(b,0,len(b)):
        if t!=0x10: continue
        for t1,x,z,_ in kids(b,o,e):
            if t1==0x0E:
                k=0
                for t2,a,c,_ in kids(b,x,z):
                    if t2==1:
                        for i in range(struct.unpack_from('<I',b,a)[0]):
                            f=struct.unpack_from('<12fi',b,a+4+56*i); M=np.eye(4); M[:3,:3]=np.array(f[:9]).reshape(3,3); M[3,:3]=f[9:12]; fr.append(['',M,f[12]])
                    elif t2==3:
                        for t3,h,q,_ in kids(b,a,c):
                            if t3==0x253F2FE and k<len(fr): fr[k][0]=b[h:q].split(b'\0')[0].decode('latin1').strip()
                        k+=1
            elif t1==0x1A: G+=[geometry(b,a,c) for t2,a,c,_ in kids(b,x,z) if t2==0x0F]
            elif t1==0x14:
                for t2,a,c,_ in kids(b,x,z):
                    if t2==1: A.append(struct.unpack_from('<II',b,a))
        break
    for i,f in enumerate(fr):
        if 0<=f[2]<i: f[1]=f[1]@fr[f[2]][1]                           # parents come first
        else: f[1]=np.eye(4)                                         # the root is placed by the game
    return fr,[(f,G[g]) for f,g in A if g<len(G) and f<len(fr)]
# ------------------------------------------------------------------ TXD
def dxt(b,w,h,k):
    bw,bh=max(1,(w+3)//4),max(1,(h+3)//4); n=bw*bh; st=8 if k==1 else 16; a=np.frombuffer(b[:n*st],np.uint8).reshape(n,st); col=a[:,-8:]; c=col[:,:4].copy().view('<u2').astype(int); bits=col[:,4:].copy().view('<u4')[:,0]
    rgb=np.stack([(c>>11)*255//31,((c>>5)&63)*255//63,(c&31)*255//31],-1); A,B=rgb[:,0],rgb[:,1]; four=(c[:,0]>c[:,1])|(k!=1); pal=np.zeros((n,4,4),int); pal[:,:,3]=255; pal[:,0,:3]=A; pal[:,1,:3]=B
    pal[:,2,:3]=np.where(four[:,None],(2*A+B)//3,(A+B)//2); pal[:,3,:3]=np.where(four[:,None],(A+2*B)//3,0); pal[:,3,3]=np.where(four,255,0)
    px=pal[np.arange(n)[:,None],(bits[:,None]>>(2*np.arange(16,dtype=np.uint32)))&3]
    if k in(2,3): v=a[:,:8]; px[:,:,3]=np.stack([v&15,v>>4],-1).reshape(n,16).astype(int)*17
    if k in(4,5):
        a0,a1=a[:,0].astype(int),a[:,1].astype(int); t=np.zeros((n,8),int); t[:,0]=a0; t[:,1]=a1
        for i in range(1,7): t[:,i+1]=np.where(a0>a1,((7-i)*a0+i*a1)//7,(((5-i)*a0+i*a1)//5 if i<5 else(0 if i==5 else 255)))
        bb=sum(a[:,2+i].astype(np.uint64)<<np.uint64(8*i) for i in range(6)); px[:,:,3]=t[np.arange(n)[:,None],((bb[:,None]>>(np.uint64(3)*np.arange(16,dtype=np.uint64)))&np.uint64(7)).astype(int)]
    return px.reshape(bh,bw,4,4,4).transpose(0,2,1,3,4).reshape(bh*4,bw*4,4)[:h,:w].astype(np.uint8)
def read_txd(b):
    R={}
    for t,o,e,_ in kids(b,0,len(b)):
        if t!=0x16: continue
        for t1,x,z,_ in kids(b,o,e):
            if t1!=0x15: continue
            for t2,q,r,_ in kids(b,x,z):
                if t2!=1: continue
                try:
                    nm=b[q+8:q+40].split(b'\0')[0].decode('latin1').lower(); rf,d3,w,h,dep,mip,ty,cp=struct.unpack_from('<I4sHHBBBB',b,q+72); q+=88; pal=None
                    if rf&0x2000: pal=np.frombuffer(b,np.uint8,1024,q).reshape(256,4); q+=1024
                    elif rf&0x4000: pal=np.frombuffer(b,np.uint8,128,q).reshape(32,4); q+=128
                    sz=struct.unpack_from('<I',b,q)[0]; D=b[q+4:q+4+sz]; base=rf&0xf00
                    if d3[:3]==b'DXT': im=dxt(D,w,h,int(d3[3:4]))
                    elif pal is not None: im=pal[np.frombuffer(D,np.uint8,w*h)].reshape(h,w,4)
                    elif dep==32: im=np.frombuffer(D,np.uint8,w*h*4).reshape(h,w,4)[:,:,[2,1,0,3]].copy(); im[:,:,3]=255 if base==0x600 else im[:,:,3]
                    elif dep==24: im=np.dstack([np.frombuffer(D,np.uint8,w*h*3).reshape(h,w,3)[:,:,::-1],np.full((h,w),255,np.uint8)])
                    elif dep==16:
                        c=np.frombuffer(D,'<u2',w*h).reshape(h,w).astype(int)
                        if base==0x200: im=np.dstack([(c>>11)*255//31,((c>>5)&63)*255//63,(c&31)*255//31,c*0+255])
                        elif base==0x300: im=np.dstack([((c>>8)&15)*17,((c>>4)&15)*17,(c&15)*17,(c>>12)*17])
                        else: im=np.dstack([((c>>10)&31)*255//31,((c>>5)&31)*255//31,(c&31)*255//31,(c>>15)*255 if base==0x100 else c*0+255])
                    elif dep==8: c=np.frombuffer(D,np.uint8,w*h).reshape(h,w); im=np.dstack([c,c,c,c*0+255])
                    else: continue
                    R[nm]=im.astype(np.uint8)
                except Exception: pass
        break
    return R
# ------------------------------------------------------------------ vehicle -> triangles
PAINT={(60,255,0):0,(255,0,175):1,(0,255,255):2,(255,0,255):3}         # marker colours in the materials = paint slots
GENERIC={'vehicletyres128':.13,'vehiclegeneric256':.45,'vehiclesteering128':.15,'vehicleshelflights':.8,'vehiclelights128':.85}   # stand-in greys when vehicle.txd is missing
LIGHT={(255,175,0),(0,255,200),(185,255,0),(255,60,0)}
WD=('wheel_rf_dummy','wheel_lf_dummy','wheel_rb_dummy','wheel_lb_dummy','wheel_rm_dummy','wheel_lm_dummy')
def assemble(F,v,extras='auto'):
    """-> list of (points nx3, normals or None, uv, tris, mats, tex names, colours)"""
    fr,A=read_dff(F.read(v['model']+'.dff')); byname={f[0].lower():i for i,f in enumerate(fr)}; out=[]; n_ex=sorted({f[0].lower() for f in fr if re.match(r'extra\d',f[0].lower())}); cr=int(v.get('comprules','0'),16) if re.fullmatch(r'[0-9a-fA-F]+',v.get('comprules','0')) else 0; show=set()
    if extras=='all': show=set(n_ex)
    elif extras=='auto':
        for h in(cr&0xffff,cr>>16):
            c=[(h>>4*i)&15 for i in range(3)]; c=[x for x in c if x<15]
            if h and c: show.add('extra%d'%(c[0]+1))
    elif extras!='none': show={'extra'+x.strip() for x in extras.split(',')}
    for i,f in enumerate(fr):                                            # doors, bonnet, boot, bumpers: the game uses the place of the hinge (..._dummy) and ignores the turn of the part itself
        if re.match(r'(door_|bonnet|boot|bump_|wing_).*_ok$',f[0].lower()) and f[2]>=0 and fr[f[2]][0].lower().endswith('_dummy') and np.abs(f[1]-fr[f[2]][1]).max()>.01:
            X=np.linalg.inv(f[1])@fr[f[2]][1]; S={i}
            for j in range(i+1,len(fr)):
                if fr[j][2] in S: S.add(j)
            for j in S: fr[j][1]=fr[j][1]@X
    nm_=['']
    def put(g,M,flip=False,s=1.):
        if g['col'] and any(c[3]==0 for c in g['col']): k=np.array([c[3]>0 for c in g['col']])[np.minimum(g['m'],len(g['col'])-1)]; g=dict(g,t=g['t'][k],m=g['m'][k])      # alpha 0 = invisible in the game
        k=(np.abs(g['v'])<(8 if nm_[0].startswith('wheel') else 400)).all(1)[g['t']].all(1) if len(g['t']) else None                       # stray points far outside
        if k is not None and not k.all(): g=dict(g,t=g['t'][k],m=g['m'][k])
        if not len(g['t']): return
        p=g['v']*s; nr=g['n']
        if flip: p=p*[-1,-1,1]; nr=None if nr is None else nr*[-1,-1,1]                              # left wheels are the right wheel turned by 180 degrees
        out.append((p@M[:3,:3]+M[3,:3],None if nr is None else nr@M[:3,:3],g['uv'],g['t'],g['m'],g['tex'],g['col']))
    # VehFuncs (github.com/JuniorDjjr/VehFuncs/wiki): below f_extras / f_class the game picks children at random: one by default, N for ':N', one or none for ':0'.
    # Here it is always the first ones that fit, so a picture never changes between runs. A child with [class] needs that class to be picked before.
    hid=set(); ch={}; got=set(); tags=lambda n:[x.lower() for x in re.findall(r'\[([^\]#]+)\]',n) if not x.isdigit()]
    for i,f in enumerate(fr): ch.setdefault(f[2],[]).append(i)
    def choose(i,cls):
        C=[c for c in ch.get(i,[]) if not fr[c][0].lower().endswith('_dam')]
        if not C: return
        m=re.search(r':(\d+)',fr[i][0]); fit=[c for c in C if cls or all(t in got for t in tags(fr[c][0]))]; fit.sort(key=lambda c:fr[c][0].startswith('?')); keep=fit[:max(1,int(m[1]) if m else 1)]; hid.update(c for c in C if c not in keep)
        for c in keep:
            if cls: got.add(re.split(r'[\[:?]',fr[c][0].lstrip('?'))[0].lower()); got.update(tags(fr[c][0]))
            choose(c,cls)
    if extras!='all':
        for i,f in enumerate(fr):
            if f[0].lower().startswith(('f_extras','f_class')): choose(i,f[0].lower().startswith('f_class'))
    for f,g in A:
        nm=fr[f][0].lower(); nm_[0]=nm; chain=[nm]; k=f; gone=False
        while 0<=k<len(fr): gone|=k in hid; k=fr[k][2]
        if gone: continue
        k=fr[f][2]
        while 0<=k<len(fr): chain.append(fr[k][0].lower()); k=fr[k][2]
        if any(c.endswith(('_dam','_vlo','_lod')) or c.startswith('moving_') for c in chain) or any(re.match(r'extra\d',c) and c not in show for c in chain): continue
        w=next((c for c in chain if c in WD),None)
        if w and v['type'] in('car','mtruck','quad','trailer','plane','heli') and (nm.startswith('wheel') or w==WD[0]) and nm not in WD[1:]:
            R=fr[f][1].copy(); _v=g['v'][np.unique(g['t'])] if len(g['t']) else g['v']; _v=np.abs(_v[(np.abs(_v)<8).all(1)][:,1:]); d=2*float(_v.max()) if _v.size else 0. if len(g['v']) else 1.
            if d<.16 and len(g['t'])<=40: continue                         # a tiny placeholder, the real wheels are separate parts
            own=[c for c in WD if c in byname and not any(c!=w and c in [fr[f2][0].lower(),fr[fr[f2][2]][0].lower() if 0<=fr[f2][2] else ''] for f2,_ in A)]
            for c in own:
                M=fr[byname[c]][1].copy(); M[:3,:3]=np.eye(3); s=1.; t=v.get('wheel_front' if c in WD[:2] else 'wheel_rear')
                if t and d>0 and not .72<t/d<1.38: s=t/d              # keep the modelled size unless it is far from the size in vehicles.ide
                put(g,M,c in WD[1::2],s)
            continue
        if v['type']=='train' and nm in('wheel','bogie_front'):                                    # one wheel and one bogie are modelled, the game copies them to the other places
            D=[(k,f2) for k,f2 in enumerate(fr) if re.match(r'wheel_[lr][fb]\d_dummy$',f2[0].lower())]
            if nm=='wheel' and D:
                for k,f2 in D: M=f2[1].copy(); M[:3,:3]=np.eye(3); put(g,M,f2[0].lower()[6]=='l')
                continue
            yf,yr=([f2[1][3,1] for k,f2 in D if f2[0].lower()[7]==c] for c in 'fb')
            if nm=='bogie_front' and yf and yr and not any(fr[f2][0].lower()=='bogie_rear' for f2,_ in A):
                M=fr[f][1].copy(); M[3,1]=np.mean(yr)-(fr[f][1][3,1]-np.mean(yf)); put(g,M,True)
        put(g,fr[f][1])
    return out
# ------------------------------------------------------------------ renderer (z-buffer, numpy)
VIEWS={'front34':(38,14),'rear34':(142,16),'side':(90,6),'front':(0,8),'rear':(180,8),'top':(90,89.)}   # azimuth from the nose towards the right side, elevation
def mips(im):
    L=[im.astype(np.float32)/255]
    while min(L[-1].shape[:2])>4: a=L[-1]; a=a[:a.shape[0]//2*2,:a.shape[1]//2*2]; L.append((a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])/4)
    return L
def sample(L,uv,lod):
    uv=np.clip(np.nan_to_num(uv,nan=0.,posinf=0.,neginf=0.),-1e5,1e5); lod=np.nan_to_num(lod,nan=0.,posinf=0.,neginf=0.)          # a few models have broken texture coordinates
    out=np.empty((len(uv),4),np.float32); q=np.clip(np.round(lod),0,len(L)-1).astype(int)
    for l in np.unique(q):
        k=q==l; a=L[l]; h,w=a.shape[:2]; x=uv[k,0]*w-.5; y=uv[k,1]*h-.5; x0=np.floor(x); y0=np.floor(y); fx=(x-x0)[:,None]; fy=(y-y0)[:,None]; x0=x0.astype(np.int64); y0=y0.astype(np.int64)
        out[k]=(a[y0%h,x0%w]*(1-fx)+a[y0%h,(x0+1)%w]*fx)*(1-fy)+(a[(y0+1)%h,x0%w]*(1-fx)+a[(y0+1)%h,(x0+1)%w]*fx)*fy
    return out
def frags(S,W,H):
    """screen triangles S (n,3,3: x,y,1/w) -> chunks (tri, pixel, bary)"""
    lo=np.floor(S[:,:,:2].min(1)).astype(int); hi=np.ceil(S[:,:,:2].max(1)).astype(int); lo=np.maximum(lo,0); hi=np.minimum(hi,[W-1,H-1]); sz=hi-lo+1; ok=(sz>0).all(1); ar=np.where(ok,sz.prod(1),0); idx=np.where(ok)[0]; idx=idx[np.argsort(ar[idx])]; i=0
    while i<len(idx):
        w=1; tot=0; j=i; a=np.cumsum(ar[idx[i:i+20000]]); j=i+max(1,int(np.searchsorted(a,2_000_000))); I=idx[i:j]; i=j; n=ar[I]; T=np.repeat(I,n); off=np.arange(n.sum())-np.repeat(np.cumsum(n)-n,n); sx=sz[T,0]; x=lo[T,0]+off%sx; y=lo[T,1]+off//sx
        A,B,C=S[T,0],S[T,1],S[T,2]; d=(B[:,0]-A[:,0])*(C[:,1]-A[:,1])-(B[:,1]-A[:,1])*(C[:,0]-A[:,0]); px=x+.5-A[:,0]; py=y+.5-A[:,1]
        with np.errstate(all='ignore'): u=(px*(C[:,1]-A[:,1])-py*(C[:,0]-A[:,0]))/d; v=((B[:,0]-A[:,0])*py-(B[:,1]-A[:,1])*px)/d; k=(u>=0)&(v>=0)&(u+v<=1)&(np.abs(d)>1e-9)
        yield T[k],(y*W+x)[k],np.stack([1-u[k]-v[k],u[k],v[k]],1)
def env(r):                                                          # soft studio: bright strip lights above, dark floor
    z=r[:,2]; s=np.clip(z*.9+.25,0,1)**1.5*.75; s+=np.exp(-((z-.55)/.10)**2)*.55*(np.abs(r[:,0])<.95); s+=np.where(z<0,.06,0); return s
class Renderer:
    def __init__(s,F): s.F=F; s.T={}
    def txd(s,n):
        if n not in s.T: s.T[n]={k:mips(i) for k,i in read_txd(s.F.read(n+'.txd')).items()} if s.F.has(n+'.txd') else {}
        return s.T[n]
    def paint(s,v,col):
        d=[(120,20,24),(245,245,245),(30,30,32),(200,200,205)]
        if isinstance(col,str) and ',' in col: c=[tuple(int(x) for x in q.split(',')) for q in col.split('/')]
        else: k=v.get('colors') or []; c=[x for x in k[int(col)%len(k)]] if k else []
        c=[x for x in c]; return [np.array(c[i] if i<len(c) and c[i] else (c[0] if c and c[0] and i==1 else d[i]),float)/255 for i in range(4)]
    def render(s,v,view='front34',size=(900,560),ss=2,color='0',extras='auto',bg='none',margin=.93):
        G=assemble(s.F,v,extras)
        if not G: raise ValueError('no visible parts')
        for k in[k for k in s.T if k not in('vehicle',v['txd'])]: del s.T[k]
        tx=[s.txd(v['txd']),s.txd('vehicle')]; P=[];N=[];U=[];M=[];mat=[];A_=[]; pc=s.paint(v,color); missing=set()
        for p,n,uv,t,m,tn,tc in G:
            a=p[t]; fn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12; P.append(a); N.append(n[t] if n is not None else np.repeat(fn[:,None],3,1)); U.append(uv[t] if uv is not None else np.zeros((len(t),3,2))); M.append(np.minimum(m,max(0,len(tc)-1))+len(mat)); A_.append(np.full(len(t),len(A_)))
            for nm,c in zip(tn or [None],tc or [(200,200,200,255)]):
                im=next((d[nm] for d in tx if nm in d),None) if nm else None
                if nm and im is None: missing.add(nm)
                sl=PAINT.get(tuple(c[:3])); L=tuple(c[:3]) in LIGHT; rgb=pc[sl] if sl is not None else np.array([.95,.95,.95]) if L else np.array(c[:3])/255; al=c[3]/255
                if nm in GENERIC and im is None: rgb=rgb*GENERIC[nm]
                soft=im is not None and ((im[0][:,:,3]>.06)&(im[0][:,:,3]<.94)).mean()>.25
                mat.append((rgb,al,im,sl is not None,al<.98 or soft,L))
        P=np.concatenate(P);N=np.concatenate(N);U=np.concatenate(U).astype(np.float32);M=np.concatenate(M); W,H=size[0]*ss,size[1]*ss; az,el=np.radians(VIEWS[view] if isinstance(view,str) else view)
        lo,hi=P.reshape(-1,3).min(0),P.reshape(-1,3).max(0); c=(lo+hi)/2; f=-np.array([math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)]); r=np.array([-math.cos(az),math.sin(az),0.]) ; u=np.cross(r,f); Q=P-c; rad=np.linalg.norm(hi-lo)/2; D=rad*5.2
        X=np.stack([Q@r,Q@u,Q@f+D],-1); w=X[:,:,2]; sx=X[:,:,0]/w; sy=X[:,:,1]/w; zoom=min(W*margin/np.ptp(sx),H*margin/np.ptp(sy)); ox=(sx.min()+sx.max())/2; oy=(sy.min()+sy.max())/2
        S=np.stack([W/2+(sx-ox)*zoom,H/2-(sy-oy)*zoom,1/w*(1+1.5e-6*np.concatenate(A_))[:,None]],-1)      # parts in exactly the same place: the later one wins
        ar=np.abs((S[:,1,0]-S[:,0,0])*(S[:,2,1]-S[:,0,1])-(S[:,1,1]-S[:,0,1])*(S[:,2,0]-S[:,0,0]))+1e-9; ua=np.abs((U[:,1,0]-U[:,0,0])*(U[:,2,1]-U[:,0,1])-(U[:,1,1]-U[:,0,1])*(U[:,2,0]-U[:,0,0])); eye=c-f*D
        def shade(T,B):
            iw=(B*S[T,:,2]).sum(1); b=B*S[T,:,2]/iw[:,None]; n=(b[:,:,None]*N[T]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; pos=(b[:,:,None]*P[T]).sum(1); vd=eye-pos; vd/=np.linalg.norm(vd,axis=1,keepdims=True); fl=(n*vd).sum(1)<0; n[fl]*=-1
            uv=(b[:,:,None]*U[T]).sum(1); out=np.zeros((len(T),4),np.float32); mt=M[T]; up=n[:,2]; key=np.clip(n@KEY,0,1); fil=np.clip(n@FILL,0,1); dif=.40+.17*up+.62*key+.20*fil; nv=np.clip((n*vd).sum(1),0,1); rf=2*nv[:,None]*n-vd; en=env(rf); fr=(1-nv)**4; sp=np.clip(rf@KEY,0,1)
            for i in np.unique(mt):
                rgb,al,im,pt,tr,L=mat[i]; k=mt==i; col=np.tile(rgb.astype(np.float32),(k.sum(),1)); a=np.full(k.sum(),al,np.float32)
                if im is not None: h,w_=im[0].shape[:2]; s_=sample(im,uv[k],.5*np.log2(np.maximum(ua[T[k]]*h*w_/ar[T[k]],1e-6))); col=col*s_[:,:3]; a=a*s_[:,3]
                g=dif[k][:,None]*col; e=en[k][:,None]; q=fr[k][:,None]
                if pt: g=g*.92+e*(.10+.55*q)+(sp[k][:,None]**60)*.45
                elif tr and al<.98: g=g*.6+e*(.18+.7*q); a=np.clip(a+.15+.6*q[:,0],0,1)
                else: g=g+e*.05+(sp[k][:,None]**30)*.08
                out[k,:3]=g; out[k,3]=a
            return out
        tri_tr=np.array([m[4] for m in mat])[M]; Zb=np.zeros(W*H); C=np.zeros((W*H,3),np.float32); Al=np.zeros(W*H,np.float32); ids=np.where(~tri_tr)[0]; gT=np.full(W*H,-1); gB=np.zeros((W*H,3))
        cut=np.array([m[2] is not None and m[2][0][:,:,3].min()<.5 for m in mat])
        for T,p,B in frags(S[ids],W,H):
            T=ids[T]; z=(B*S[T,:,2]).sum(1); k=z>Zb[p]; T,p,B,z=T[k],p[k],B[k],z[k]; ck=cut[M[T]]
            if ck.any(): q=np.where(ck)[0]; a=shade(T[q],B[q])[:,3]; keep=np.ones(len(T),bool); keep[q[a<.5]]=False; T,p,B,z=T[keep],p[keep],B[keep],z[keep]
            np.maximum.at(Zb,p,z); k=z>=Zb[p]; gT[p[k]]=T[k]; gB[p[k]]=B[k]
        k=np.where(gT>=0)[0]
        for i in range(0,len(k),400000): q=k[i:i+400000]; C[q]=shade(gT[q],gB[q])[:,:3]; Al[q]=1
        ids=np.where(tri_tr)[0]; R=[]
        if len(ids):
            for T,p,B in frags(S[ids],W,H): T=ids[T]; z=(B*S[T,:,2]).sum(1); k=z>Zb[p]*1.00002; R.append((T[k],p[k],B[k],z[k]))
            T,p,B,z=[np.concatenate(x) for x in zip(*R)]; o=np.lexsort((-z,p)); T,p,B,z=T[o],p[o],B[o],z[o]; st=np.r_[True,p[1:]!=p[:-1]] if len(p) else np.zeros(0,bool); rk=np.arange(len(p))-np.maximum.accumulate(np.where(st,np.arange(len(p)),0)) if len(p) else np.zeros(0,int)
            for l in range(min(6,int(rk.max())+1 if len(rk) else 0)-1,-1,-1):                     # far to near, at most 6 layers
                k=np.where(rk==l)[0]; c4=shade(T[k],B[k]); a=c4[:,3:4]; q=p[k]; na=a[:,0]+Al[q]*(1-a[:,0]); C[q]=np.where(na[:,None]>0,(c4[:,:3]*a+C[q]*Al[q][:,None]*(1-a))/np.maximum(na[:,None],1e-6),0); Al[q]=na
        C=np.where(C>.68,.68+.32*(1-np.exp(-(C-.68)/.36)),np.maximum(C,0)); I=np.dstack([C.reshape(H,W,3)**.92,Al.reshape(H,W)]); I[:,:,:3]*=I[:,:,3:]; I=I.reshape(size[1],ss,size[0],ss,4).mean((1,3)); a=I[:,:,3:]; I[:,:,:3]=np.where(a>0,I[:,:,:3]/np.maximum(a,1e-6),0); im=Image.fromarray((np.clip(I,0,1)*255+.5).astype(np.uint8),'RGBA')
        if bg!='none':
            w0,h0=size
            if bg=='studio':
                y=np.linspace(0,1,h0)[:,None]; g=np.where(y<.62,.80+.16*y/.62,.90-.12*(y-.62)/.38); back=Image.fromarray((np.repeat(np.repeat(g[:,:,None],w0,1),3,2)*[250,252,255]).clip(0,255).astype(np.uint8)).convert('RGBA')
                if el<1.2:                                          # contact shadow: footprint on the ground
                    F_=np.array([(x,y,lo[2]) for x,y in((lo[0],lo[1]),(hi[0],lo[1]),(hi[0],hi[1]),(lo[0],hi[1]))])-c; ww=F_@f+D; fx=W/2+((F_@r)/ww-ox)*zoom; fy=H/2-((F_@u)/ww-oy)*zoom; sh=Image.new('L',size,0); ImageDraw.Draw(sh).polygon([(float(a_)/ss,float(b_)/ss) for a_,b_ in zip(fx,fy)],fill=150); sh=sh.filter(ImageFilter.GaussianBlur(w0/60)); back.paste((25,28,34,255),(0,0),sh)
            else: back=Image.new('RGBA',size,bg)
            back.alpha_composite(im); im=back
        im.info['missing']=sorted(missing); im.info['size']=(hi-lo).round(2).tolist(); return im
KEY=np.array([.45,.35,.82]); KEY=KEY/np.linalg.norm(KEY); FILL=np.array([-.6,.5,.35]); FILL=FILL/np.linalg.norm(FILL)
# ------------------------------------------------------------------ command line
def pick(V,ids):
    if not ids: return V
    S=set()
    for q in ids.split(','):
        a=q.split('-')
        if q.strip().isdigit(): S.add(int(q))
        elif len(a)==2 and a[0].isdigit() and a[1].isdigit(): S|=set(range(int(a[0]),int(a[1])+1))
        else: S|={v['id'] for v in V if v['model']==q.strip().lower()}
    return [v for v in V if v['id'] in S]
_W={}
def job(a):
    root,out,v,o=a
    if root not in _W: _W.clear(); _W[root]=Renderer(Files(root))
    r=[]
    for vw in o.views.split(','):
        try: im=_W[root].render(v,vw,tuple(int(x) for x in o.size.split('x')),o.ss,o.color,o.extras,o.bg); fn=os.path.join(out,'%d_%s_%s.%s'%(v['id'],v['model'],vw,o.format)); im.save(fn,**({'quality':88} if o.format=='webp' else {})); r.append((v['id'],v['model'],vw,'ok',im.info['missing'],im.info['size']))
        except Exception as e: r.append((v['id'],v['model'],vw,'FAILED %s: %s'%(type(e).__name__,e),[],None))
    return r
def main():
    A=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter); A.add_argument('cmd',choices=('data','render','sheet','info')); A.add_argument('src'); A.add_argument('out'); A.add_argument('--ids'); A.add_argument('--views',default='front34'); A.add_argument('--size',default='900x560'); A.add_argument('--ss',type=int,default=2); A.add_argument('--bg',default='none'); A.add_argument('--color',default='0'); A.add_argument('--extras',default='auto'); A.add_argument('--format',default='webp'); A.add_argument('--jobs',type=int,default=os.cpu_count() or 1); A.add_argument('--cols',type=int,default=8); o=A.parse_args()
    if o.cmd=='sheet':
        L=sorted((f for f in os.listdir(o.src) if f.endswith(('.webp','.png'))),key=lambda f:(int(re.match(r'\d*',f)[0] or 0),f)); w,h=300,210; R=math.ceil(len(L)/o.cols); S=Image.new('RGB',(w*o.cols,R*h),(236,238,241)); d=ImageDraw.Draw(S)
        for i,f in enumerate(L): im=Image.open(os.path.join(o.src,f)).convert('RGBA'); im.thumbnail((w-10,h-28)); x,y=i%o.cols*w,i//o.cols*h; S.paste(im,(x+(w-im.width)//2,y+(h-22-im.height)//2),im); d.text((x+8,y+h-18),os.path.splitext(f)[0],fill=(40,44,52))
        S.save(o.out); print(len(L),'pictures ->',o.out); return
    F,V,bad=load(o.src)
    if o.cmd=='info':
        v=next((x for x in V if x['model']==o.out.lower() or str(x['id'])==o.out),dict(model=o.out.lower(),txd=o.out.lower(),type='car')); print(json.dumps(v,indent=1,ensure_ascii=False)); fr,At=read_dff(F.read(v['model']+'.dff'))
        for f,g in At: print('%-24s %6d tris  tex %s'%(fr[f][0],len(g['t']),sorted({t for t in g['tex'] if t}))); 
        print('dummies:',', '.join(f[0] for i,f in enumerate(fr) if i not in{a for a,_ in At})); return
    if o.cmd=='data':
        os.makedirs(os.path.dirname(os.path.abspath(o.out)),exist_ok=True); json.dump(V,open(o.out,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':')); n=len(V); print(n,'vehicles;',sum(v['name'] is not None for v in V),'with a name;',sum(v['stats'] is not None for v in V),'with handling;',sum(bool(v['colors']) for v in V),'with colours;',sum(v['has_dff'] for v in V),'models and',sum(v['has_txd'] for v in V),'textures here')
        for l in bad: print('odd line %d: %s'%(l[0],l[1].strip()[:110]))
        return
    os.makedirs(o.out,exist_ok=True); L=[v for v in pick(V,o.ids) if v['has_dff']]; print(len(L),'vehicles to draw'); F.has('vehicle.txd') or print('WARNING: vehicle.txd (shared tyre, light and glass textures) is missing, grey stand-ins are used'); import multiprocessing as mp; T=[(o.src,o.out,v,o) for v in L]; rep=[]
    if o.jobs>1 and len(T)>1:
        with mp.Pool(min(o.jobs,len(T))) as p:
            for r in p.imap_unordered(job,T): rep+=r
    else:
        for t in T: rep+=job(t)
    json.dump(sorted(rep),open(os.path.join(o.out,'_report.json'),'w'),indent=0); print(sum(r[3]=='ok' for r in rep),'pictures;',sum(bool(r[4]) for r in rep),'with missing textures')
    for r in rep:
        if r[3]!='ok': print(r[:4])
if __name__=='__main__': main()
