#!/usr/bin/env python3
"""Builds the pictures and data of the vehicle site.

  python3 tools/build_site.py FILES_DIR [--jobs 2] [--ids 400-611] [--redo]

FILES_DIR holds vehicles_data.zip and vehicles_01.zip, 02, ... from export_vehicles.js.
Pictures that exist are kept, so it can be stopped and started again. --redo draws them anew.
"""
import sys,os,re,json,argparse,multiprocessing as mp
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); import veh
from PIL import Image
TYPO={'Macnhez':'Manchez'}  # names misspelled in the game files
ROOT=os.path.dirname(H); AIR=('plane','heli'); R=None
def views(v): return ['','side','rear'] if v['type'] in AIR else ['']
CAM={'':'front34','side':'side','rear':'rear34'}
def fn(v,k): return os.path.join(ROOT,'img','%d%s.webp'%(v['id'],'-'+k if k else ''))
def fit(im,w,h,pad=.03):                                             # cut to the vehicle and stand it on the bottom edge
    im=im.crop(im.getbbox() or (0,0,1,1)); s=min(w*(1-2*pad)/im.width,h*(1-2*pad)/im.height); im=im.resize((max(1,round(im.width*s)),max(1,round(im.height*s))),Image.LANCZOS); o=Image.new('RGBA',(w,h)); o.paste(im,((w-im.width)//2,round(h*(1-pad))-im.height)); return o
def init(d):
    global R; R=veh.Renderer(veh.Files(d))
def work(a):
    v,redo=a; out=[]
    for k in views(v):
        if os.path.exists(fn(v,k)) and not redo: continue
        try:
            im=R.render(v,CAM[k],(900,560),2); im.save(fn(v,k)+'.tmp','WEBP',quality=86,method=5); os.replace(fn(v,k)+'.tmp',fn(v,k)); out.append((v['id'],v['model'],k or 'front','ok',im.info['missing']))
        except Exception as e: out.append((v['id'],v['model'],k or 'front','FAILED %s: %s'%(type(e).__name__,e),[]))
    if os.path.exists(fn(v,'')):
        t=os.path.join(ROOT,'thumb','%d.webp'%v['id'])
        if redo or not os.path.exists(t): im=Image.open(fn(v,'')).convert('RGBA'); fit(im,360,224).save(t,'WEBP',quality=82,method=5); fit(im,640,400).save(t[:-5]+'-l.webp','WEBP',quality=84,method=5) if v['id'] in HERO else None
    return out
HERO=[int(x) for x in re.search(r'const ROW = \[([^\]]*)\]',open(os.path.join(ROOT,'app.js'),encoding='utf8').read())[1].split(',')]
def main():
    A=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter); A.add_argument('files'); A.add_argument('--jobs',type=int,default=os.cpu_count() or 1); A.add_argument('--ids'); A.add_argument('--redo',action='store_true'); o=A.parse_args()
    F,V,bad=veh.load(o.files); [os.makedirs(os.path.join(ROOT,d),exist_ok=True) for d in('img','thumb','data')]
    T=[(v,o.redo) for v in veh.pick(V,o.ids) if v['has_dff']]; rep=[]; print(len(T),'vehicles with a model here',flush=True)
    with mp.Pool(o.jobs,init,(o.files,)) as p:
        for i,r in enumerate(p.imap_unordered(work,T),1):
            rep+=r
            if i%50==0: print(i,'done',flush=True)
    for r in sorted(rep):
        if r[3]!='ok' or r[4]: print(*r)
    P,C=veh.read_carcols(F.text('carcols.dat')); ide=F.text('vehicles.ide'); cm=re.sub(r'\s*\n#\s*',' ',ide[ide.find('# Compilation by'):]) if '# Compilation by' in ide else ''
    m=re.search(r'# Compilation by (\S+)\s+Credits to (.*?)(?:\n|$)',cm); authors=sorted({a.strip() for a in m[2].split(',') if a.strip()},key=str.lower) if m else []
    L=[]
    for v in V:
        s=v['stats'] or {}; r=re.sub(r'\s+vehicles$','',v['group'],flags=re.I); r={'PE':'Project Eagle'}.get(r,r); L.append(dict(id=v['id'],name=TYPO.get(v['name'],v['name']) or v['model'],model=v['model'],type=v['type'],region=r,mass=s.get('mass'),speed=s.get('max_velocity'),gears=s.get('gears'),drive=s.get('drive'),engine=s.get('engine'),colours=[[int(c) for c in k] for k in C.get(v['model'],[])],pics=[k for k in views(v) if os.path.exists(fn(v,k))] or None))
    with open(os.path.join(ROOT,'data','vehicles.js'),'w',encoding='utf8') as f:
        f.write('// Made by tools/build_site.py, do not edit by hand.\nwindow.VEHICLES={"compiled":%s,\n"authors":%s,\n"palette":%s,\n"list":[\n'%(json.dumps(m[1] if m else None),json.dumps(authors,ensure_ascii=False),json.dumps(['#%02x%02x%02x'%p for p in P]))); f.write(',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in L)+'\n]};\n')
    print(len(L),'vehicles in the data,',sum(x['pics'] is not None for x in L),'with pictures,',len(authors),'authors')
if __name__=='__main__': main()
