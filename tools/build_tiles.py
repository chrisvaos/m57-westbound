"""Terrain tiles. near: 4096 m tiles that touch the road (64 m grid + 16 m grid near road, land cover, buildings, 4 m imagery)
far: 64 m ring + 512 m vista grid and 32 m/px imagery. usage: build_tiles.py near|far WORK OSM OUT part nparts"""
import sys,json,base64,zlib,os,io,urllib.request
from geo import *
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from multiprocessing import Pool
mode,WORK,SRC,OUT=sys.argv[1:5]; W=np.load(WORK); BASE=float(W['tb']) if 'tb' in W else 1000.; T1=4096; T0=1024; T2=32768
b64=lambda a:base64.b64encode(zlib.compress(a.tobytes(),9)).decode()
def hq(h):   # 0.1 m quantised, horizontally then vertically delta coded
    q=np.round((np.clip(h,BASE,BASE+3800)-BASE)*10).astype(np.int32); d=np.diff(q,axis=1,prepend=0); d[:,0]=np.diff(q[:,0],prepend=0); return b64(d.astype('<i2'))
P={n:W[f'{n}_P'] for n in('wb','eb')}; n1=int(W['end']//10)+350; P['wb']=P['wb'][:n1]
trees={n:cKDTree(P[n]) for n in P}; both=cKDTree(np.concatenate([P['wb'],P['eb']]))
FR=np.array([0,.08,.2,.42,.7,1.])
def carve(X,Y,H):
    H=H.copy(); q=np.stack([X.ravel(),Y.ravel()],1); h=H.ravel()
    for n in P:
        d,i=trees[n].query(q,distance_upper_bound=75); ok=np.flatnonzero(np.isfinite(d))
        if not ok.size: continue
        i=i[ok]; fl=W[f'{n}_fl'][i]; off=((q[ok]-P[n][i])*W[f'{n}_N'][i]).sum(1); al=((q[ok]-P[n][i])@np.zeros(2))
        z=W[f'{n}_z'][i]; L=W[f'{n}_L'][i]; R=W[f'{n}_R'][i]; tgt=np.full(len(ok),np.inf)
        # tunnels keep their mountain except at the portals; bridges keep the ground below them
        tn=(fl&2)>0; br=(fl&1)>0
        m=(off<=L)&(off>=-R); tgt[m]=z[m]-1.6
        for side,E,ZS,WD in((1,L,W[f'{n}_SL'][i],W[f'{n}_WL'][i]),(-1,R,W[f'{n}_SR'][i],np.full(len(ok),48.))):
            t=(side*off-E)/WD; m=(t>0)&(t<1); 
            if m.any():
                zz=np.concatenate([z[m][:,None],ZS[m]],1); k=np.clip(np.searchsorted(FR,t[m],side='right')-1,0,4); f=(t[m]-FR[k])/(FR[k+1]-FR[k]); r=np.arange(m.sum())
                tgt[m]=zz[r,k]*(1-f)+zz[r,k+1]*f-1.3-.6*(f*(1-f))
        tgt[tn]=np.inf; tgt[br]=np.minimum(tgt[br],np.inf) if False else np.where(np.abs(off[br])<16,z[br]-2.2,np.inf)
        h[ok]=np.minimum(h[ok],tgt)
    return h.reshape(H.shape)
PAL={(70,107,159):11,(209,222,248):12,(222,197,197):21,(217,146,130):22,(235,0,0):23,(171,0,0):24,(179,172,159):31,(104,171,95):41,(28,95,44):42,(181,197,143):43,(204,184,121):52,(223,223,194):71,(220,217,57):81,(171,108,40):82,(184,217,235):90,(108,159,184):95}
PK=np.array(list(PAL)); PV=np.array(list(PAL.values()))
def nlcd(x0,y0):
    p=f'{CACHE}/nlcd/{x0}_{y0}.png'; os.makedirs(os.path.dirname(p),exist_ok=True)
    g=(np.arange(128)+.5)*32; X,Y=np.meshgrid(x0+g,y0+g); lon,lat=inv(X,Y)
    if REG=='ronda': return worldcover(lon,lat)
    b=(lon.min()-.001,lat.min()-.001,lon.max()+.001,lat.max()+.001)
    if not os.path.exists(p):
        u='https://www.mrlc.gov/geoserver/mrlc_display/NLCD_2021_Land_Cover_L48/wms?service=WMS&version=1.1.1&request=GetMap&layers=NLCD_2021_Land_Cover_L48&styles=&srs=EPSG:4326&bbox=%f,%f,%f,%f&width=200&height=160&format=image/png'%b
        for k in range(4):
            try:
                d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'terrain-build/1.0'}),timeout=40).read(); Image.open(io.BytesIO(d)).load(); open(p,'wb').write(d); break
            except Exception as e: time.sleep(1+2*k)
        else: print('nlcd fail',x0,y0); return np.full((128,128),52,np.uint8)
    im=np.asarray(Image.open(p).convert('RGB')).astype(int); u=((lon-b[0])/(b[2]-b[0])*200).astype(int).clip(0,199); v=((b[3]-lat)/(b[3]-b[1])*160).astype(int).clip(0,159)
    c=im[v,u]; return PV[np.abs(c[...,None,:]-PK).sum(-1).argmin(-1)].astype(np.uint8)
def buildings():
    B={}
    for e in json.load(open(f'{SRC}/bld.json')):
        g=e.get('geometry'); 
        if not g or len(g)<4: continue
        x,y=fwd(np.array([p['lon'] for p in g]),np.array([p['lat'] for p in g])); q=np.stack([x,y],1); ed=np.diff(q,axis=0); L=np.hypot(*ed.T); a=math.atan2(*ed[L.argmax()][::-1])
        c,s=math.cos(a),math.sin(a); u=q@np.array([c,s]); v=q@np.array([-s,c]); w,d=np.ptp(u),np.ptp(v)
        if w*d<30 or w>300: continue
        cu,cv=(u.max()+u.min())/2,(v.max()+v.min())/2; cx,cy=cu*c-cv*s,cu*s+cv*c
        if both.query([cx,cy])[0]<max(w,d)/2+16: continue
        t=e['tags']; 
        try: h=float(t.get('height','0').split()[0]) or float(t.get('building:levels','0'))*3.2
        except Exception: h=0
        h=h or (4.5 if w*d<220 else 6 if w*d<900 else 8)
        B.setdefault((int(cx//T1),int(cy//T1)),[]).append([round(cx%T1,1),round(cy%T1,1),round(w,1),round(d,1),round(a,2),round(h,1)])
    return B
def near(k):
    i,j=k; x0,y0=i*T1,j*T1; fn=f'{OUT}/t_{i}_{j}'; g=np.arange(65)*64.; X,Y=np.meshgrid(x0+g,y0+g); H=sample('dem',12,X,Y); L0={}
    g0=np.arange(65)*16.; mask=np.zeros((4,4),bool)
    for a in range(4):
        for b in range(4):
            c=np.array([x0+(a+.5)*T0,y0+(b+.5)*T0])
            if len(both.query_ball_point(c,1250)) and min(np.abs(both.data[both.query_ball_point(c,1250)]-c).max(1))<512+520:
                mask[b,a]=True; X,Y=np.meshgrid(x0+a*T0+g0,y0+b*T0+g0); L0[f'{a}{b}']=hq(carve(X,Y,sample('dem',14,X,Y)))
    H=np.where(carve(*np.meshgrid(x0+g,y0+g),H)<H-.01,H-6,H)
    json.dump(dict(h=hq(H),l0=L0,lc=b64(nlcd(x0,y0)),b=BLD.get(k,[])),open(fn+'.json','w'))
    # imagery, north-up: row 0 = top (max y)
    p=(np.arange(256)+.5)*16; X,Y=np.meshgrid(x0+p,y0+T1-p); base=sample('img',13,X,Y); im=np.asarray(Image.fromarray(base.clip(0,255).astype(np.uint8)).resize((1024,1024),Image.BICUBIC)).astype(np.float32).copy()
    p=(np.arange(256)+.5)*4
    for b in range(4):
        for a in range(4):
            if mask[b,a]: X,Y=np.meshgrid(x0+a*T0+p,y0+(b+1)*T0-p); r=(3-b)*256; im[r:r+256,a*256:a*256+256]=sample('img',15,X,Y)
    Image.fromarray(im.clip(0,255).astype(np.uint8)).save(fn+'.jpg',quality=58,optimize=True,progressive=False)
    return k
def farimg(k):
    i,j=k; p=(np.arange(1024)+.5)*32; X,Y=np.meshgrid(i*T2+p,(j+1)*T2-p); im=sample('img',12,X,Y); Image.fromarray(im.clip(0,255).astype(np.uint8)).save(f'{OUT}/f_{i}_{j}.jpg',quality=52,optimize=True); return k
def ring(k): g=np.arange(65)*64.; X,Y=np.meshgrid(k[0]*T1+g,k[1]*T1+g); return k,hq(sample('dem',11,X,Y)+0)
def l2(k): g=np.arange(65)*512.; X,Y=np.meshgrid(k[0]*T2+g,k[1]*T2+g); return k,hq(sample('dem',9,X,Y)+0)
allp=np.concatenate([P['wb'],P['eb']])
nk=sorted({(int((x+dx)//T1),int((y+dy)//T1)) for x,y in allp[::20] for dx in(-520,0,520) for dy in(-520,0,520)})
rk=sorted({(a+u,b+v) for a,b in nk for u in(-1,0,1) for v in(-1,0,1)}-set(nk))
fk=sorted({(int((x+dx)//T2),int((y+dy)//T2)) for x,y in allp[::50] for dx in(-24000,0,24000) for dy in(-24000,0,24000)})
if mode=='near': BLD=buildings()
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); part,parts=int(sys.argv[5]),int(sys.argv[6])
    if mode=='near':
        t=time.time(); print(len(nk),'near tiles',sum(map(len,BLD.values())),'buildings')
        with Pool(4) as p:
            for c,k in enumerate(p.imap_unordered(near,nk[part::parts])): pass
        print('done',time.time()-t); json.dump([list(k) for k in nk],open(f'{OUT}/index.json','w'))
    if mode=='farh':
        with Pool(4) as p: r=p.map(ring,rk,8); f=p.map(l2,fk)
        json.dump(dict(zb=BASE,l1={f'{a}_{b}':h for (a,b),h in r},l2={f'{a}_{b}':h for (a,b),h in f},near=[f'{a}_{b}' for a,b in nk]),open(f'{OUT}/far.json','w')); print(len(rk),len(fk),os.path.getsize(f'{OUT}/far.json')/1e6)
    if mode=='farimg':
        with Pool(3) as p: list(p.imap_unordered(farimg,fk[part::parts]))
        print('far img',len(fk))
