"""road.npz -> data/route.json (alignment, lanes, limits, roadside cross-sections) + work.npz for the tile step."""
import sys,json,base64,zlib
from geo import *
from scipy.spatial import cKDTree
SRC,NPZ,OUT,WORK=sys.argv[1:5]; R=np.load(NPZ); ST=2   # 10 m stations
MI=1609.344; W=json.load(open(f'{SRC}/wb.json'))
def b64(a): return base64.b64encode(zlib.compress(np.ascontiguousarray(a).tobytes(),9)).decode()
def smooth(a,k): return np.convolve(np.pad(a,k,'edge'),np.ones(2*k+1)/(2*k+1),'valid')
C={}
for n in('wb','eb'):
    g=lambda k:R[f'{n}_{k}'][::ST]; P=g('P'); lanes=g('lanes').astype(float); h=g('h'); k=g('k'); v=g('spd').astype(float)
    lw=smooth(lanes*3.6576,8)                        # 12 ft lanes; tapers ~170 m
    # superelevation: AASHTO-style, half the lateral demand at posted limit, 8 % cap (6 % snow-country cap would be similar)
    e=np.clip((v*.44704)**2*k/9.81*.55,-.08,.08); e=smooth(e,4)
    left=lw/2+1.2192; right=lw/2+3.048               # 4 ft inside / 10 ft outside shoulder
    tun=g('tu')>0; left=np.where(tun,lw/2+.6,left); right=np.where(tun,lw/2+.9,right); left=smooth(left,2); right=smooth(right,2)
    nrm=np.stack([-np.sin(h),np.cos(h)],1)           # points left of travel
    C[n]=dict(P=P,z=g('z'),h=h,k=k,lanes=g('lanes'),v=g('spd'),fl=(g('br')>0)*1+(g('tu')>0)*2+(g('conc')>0)*4,L=left,R=right,e=e,N=nrm)
# Glenwood Canyon (Dotsero-Glenwood) is posted 50 mph; OSM leaves part untagged
w=C['wb']; s=np.arange(len(w['P']))*10.0
for n in C: lon,_=inv(C[n]['P'][:,0],C[n]['P'][:,1]); m=(lon<-107.045)&(lon>-107.325); C[n]['v']=np.where(m,50,C[n]['v'])
# median: distance from inner edge to inner edge
T={n:cKDTree(C[n]['P']) for n in C}
for n,o in(('wb','eb'),('eb','wb')):
    a,b=C[n],C[o]; d,i=T[o].query(a['P']); off=((b['P'][i]-a['P'])*a['N']).sum(1)
    a['gap']=np.where((d<400),off-a['L']-b['L'][i],999.); a['gap']=np.where(off<0,999.,a['gap']); a['oi']=i; a['oz']=b['z'][i]+b['e'][i]*0
    print(n,'gap pct',np.percentile(a['gap'],[1,25,50,75,95]))
FR=np.array([.08,.2,.42,.7,1.]); SW=48.
for n in('wb','eb'):
    a=C[n]; ez=lambda side:a['z']+(-a['e']*a['L'] if side>0 else a['e']*a['R'])   # left edge drops for left curve
    res={}
    for side in(1,-1):
        edge=a['L'] if side>0 else a['R']; join=(side>0)&(a['gap']<2*SW); wd=np.where(join,np.maximum(a['gap'],.6),SW)
        off=edge[:,None]+wd[:,None]*FR; X=a['P'][:,None,:]+side*off[...,None]*a['N'][:,None,:]
        dem=sample('dem',14,X[...,0],X[...,1]); z0=ez(side)[:,None]; t=np.clip((off-edge[:,None])/SW,0,1); t=t*t*(3-2*t)
        z=z0*(1-t)+dem*t-np.array([.25,.6,.5,.2,0])*np.minimum(1,wd[:,None]/20)
        o=a['oz']; zj=z0*(1-FR)+o[:,None]*FR; dip=np.minimum(wd[:,None]*.05,1.5)*np.array([.5,.9,1,.7,0]); 
        z=np.where(join[:,None],np.where(np.abs(o-a['z'])[:,None]<40,zj-dip,z),z)
        res[side]=(z,wd,join)
    a['SR']=res[-1][0]; a['SL']=res[1][0]; a['WL']=res[1][1]; a['join']=res[1][2]
# mileposts: Colorado MP0 = state line, Utah MP 231.7 there
lon,_=inv(w['P'][:,0],w['P'][:,1]); isl=int(np.argmin(np.abs(lon+109.0508))); sl=isl*10.
ex=[]; nodes={e['id']:e for e in json.load(open(f'{SRC}/exits.json'))['elements']}; seen=set()
for x in W:
    for nid in x['nodes']:
        if nid in nodes and nid not in seen:
            e=nodes[nid]; seen.add(nid); X,Y=fwd(np.array([e['lon']]),np.array([e['lat']])); i=int(T['wb'].query([X[0],Y[0]])[1])
            ex.append(dict(s=i*10,ref=e['tags'].get('ref'),name=e['tags'].get('name')))
co=[(e['s'],int(e['ref'])) for e in ex if e['ref'] and e['ref'].isdigit() and e['s']<sl]; print('MP check',[(r,round((sl-q)/MI,1)) for q,r in co][::6])
ut=[(e['s'],int(e['ref'])) for e in ex if e['ref'] and e['ref'].isdigit() and e['s']>sl]; print('UT check',[(r,round(231.7-(q-sl)/MI,1)) for q,r in ut])
xy=[(e['s'],e['ref']) for e in ex]
S0=lambda r,ut=False: next(q for q,k in xy if k==str(r) and (q>sl)==ut)
end=S0(160,True)+600
def st(r): return S0(r)+400
SEC=[('Mount Vernon Canyon','Golden','Floyd Hill',st(262),st(244)-900),('Clear Creek','Floyd Hill','Empire Junction',st(244)-900,st(232)),
('Georgetown Climb','Empire Junction','Loveland',st(232),st(216)-1200),('Eisenhower Tunnel','Loveland','Silverthorne',st(216)-1200,st(205)),
('Tenmile Canyon','Silverthorne','Copper Mountain',st(205),st(195)),('Vail Pass','Copper Mountain','Vail',st(195),st(176)),
('Eagle Valley','Vail','Eagle',st(176),st(147)),('Dotsero Flats','Eagle','Dotsero',st(147),st(133)),
('Glenwood Canyon','Dotsero','Glenwood Springs',st(133),st(116)),('Grand Hogback','Glenwood Springs','Rifle',st(116),st(90)),
('Roan Cliffs','Rifle','De Beque',st(90),st(62)),('De Beque Canyon','De Beque','Palisade',st(62),st(42)),
('Grand Valley','Palisade','Loma',st(42),st(15)),('State Line','Loma','Cisco',st(15),S0(204,True)+400),
('Cisco Desert','Cisco','Crescent Junction',S0(204,True)+400,S0(182,True)+400),('Book Cliffs','Crescent Junction','Green River',S0(182,True)+400,end)]
sec=[]
for nm,f,t,p,q in SEC:
    i,j=int(p//10),int(q//10); z=w['z'][i:j]; dz=np.diff(z); sec.append(dict(name=nm,frm=f,to=t,s0=i*10,s1=j*10)); print(f'{nm:22s} {(q-p)/MI:5.1f} mi  {z[0]*3.28:6.0f} -> {z[-1]*3.28:6.0f} ft  max {z.max()*3.28:6.0f}  climb {dz[dz>0].sum()*3.28:6.0f}  minR {1/np.abs(w["k"][i:j]).max():4.0f}')
tun=[];f=(w['fl']&2)>0; e=np.flatnonzero(np.diff(f.astype(int)))+1
names=['Veterans Memorial Tunnel','Eisenhower Memorial Tunnel','Reverse Curve Tunnel','Hanging Lake Tunnel','No Name Tunnel','Beaver Tail Tunnel']
for (i,j),nm in zip(zip(e[::2],e[1::2]),names): tun.append(dict(s0=int(i)*10,s1=int(j)*10,name=nm))
def pack(a):
    n=len(a['P']); d=lambda v,m,t:b64(np.round(np.asarray(v)*m).astype(t))
    dd=lambda v:b64(np.diff(np.round(v*100).astype(np.int32),prepend=0).astype('<i4'))   # cm, delta coded
    q=lambda v:b64((np.round((v-1000)*20)).clip(0,65535).astype('<u2').T)
    return dict(n=n,x=dd(a['P'][:,0]),y=dd(a['P'][:,1]),z=b64(np.round(a['z']*1000).astype('<i4')),lanes=d(a['lanes'],1,'u1'),v=d(a['v'],1,'u1'),fl=d(a['fl'],1,'u1'),
      L=d(a['L'],100,'<u2'),R=d(a['R'],100,'<u2'),e=d(a['e'],10000,'<i2'),WL=d(a['WL'],100,'<u2'),join=d(a['join'],1,'u1'),SL=q(a['SL']),SR=q(a['SR']),oi=b64(np.asarray(a['oi']).astype('<i4')))
json.dump(dict(step=10,fr=list(FR),sw=SW,stateLine=sl,sections=sec,exits=ex,tunnels=tun,wb=pack(C['wb']),eb=pack(C['eb'])),open(OUT,'w'))
import os; print('route.json MB',os.path.getsize(OUT)/1e6,'end s',end,len(w['P'])*10)
np.savez(WORK,end=end,**{f'{n}_{k}':C[n][k] for n in C for k in('P','N','z','L','R','SL','SR','WL','fl','join')})
