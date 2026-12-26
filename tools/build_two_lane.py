"""Two-lane highway route (Glenwood Springs - Carbondale - McClure Pass - Hotchkiss - Delta) -> route.json + work.npz.
Undivided stretches are one pavement: d = 0 is the centre of the road, travel lanes on the right, oncoming lanes on the left.
Everything that belongs to one road (sections, towns, summit, signs, steepest grade) is in tools/roads.json.
usage: build_two_lane.py NAME DIR(ways.json,out.json,back.json) route.json work.npz"""
import sys,json,base64,zlib
from geo import *
import scipy.sparse as sp, scipy.sparse.linalg as sl
from scipy.spatial import cKDTree
NAME,SRC,OUT,WORK=sys.argv[1:5]; CFG=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'roads.json')))[NAME]; DS=5.0; LW=3.6576; MI=1609.344
_W=[w for w in json.load(open(f'{SRC}/ways.json')) if w.get('geometry')]; WAY={w['id']:w['tags'] for w in _W}; GEO={w['id']:w['geometry'] for w in _W}
def whit(y,w,lam):
    n=len(y); D=sp.eye(n,format='csc')
    for _ in range(3): D=D[1:]-D[:-1]
    return sl.splu((sp.diags(w)+lam*(D.T@D)).tocsc()).solve(y*(w if y.ndim==1 else w[:,None]))
def bounded(z,w,L,gmax,rv):
    # smooth the ground line with every grade below gmax and every crest and sag at least rv metres in radius (AASHTO K values)
    n=len(z); lam=(L/2/np.pi/DS)**6; I=sp.eye(n,format='csc'); D1=I[1:]-I[:-1]; D2=I[2:]-2*I[1:-1]+I[:-2]; D3=D2[1:]-D2[:-1]; r1,r2=30.,3000.; g=gmax*DS; c=DS*DS/rv[1:-1]
    lu=sl.splu((sp.diags(w)+lam*(D3.T@D3)+r1*(D1.T@D1)+r2*(D2.T@D2)).tocsc()); v=np.clip(D1@z,-g,g); u=np.zeros(n-1); p=np.zeros(n-2); q=np.zeros(n-2)
    for _ in range(700): f=lu.solve(w*z+r1*(D1.T@(v-u))+r2*(D2.T@(p-q))); d=D1@f; v=np.clip(d+u,-g,g); u+=d-v; e=D2@f; p=np.clip(e+q,-c,c); q+=e-p
    return f
box=lambda a,k:np.convolve(np.pad(np.asarray(a,float),k,'edge'),np.ones(2*k+1)/(2*k+1),'valid')
grow=lambda m,k:np.convolve(m,np.ones(2*k+1),'same')>0
def num(t,d): 
    try: return int(str(t).split()[0].split(';')[0])
    except Exception: return d
def mph(t,d): v=num(t,d); return round(v/1.609344) if CFG.get('kmh') and v else v
def load(fn):
    p=json.load(open(fn)); x,y=fwd(np.array([q[1] for q in p]),np.array([q[0] for q in p])); w=[q[2] for q in p]; k=np.r_[True,np.hypot(np.diff(x),np.diff(y))>.5]; x,y=x[k],y[k]; w=[a for a,b in zip(w,k) if b]
    for i in range(len(w)-2,-1,-1): w[i]=w[i+1] if w[i] is None else w[i]
    for i in range(1,len(w)): w[i]=w[i-1] if w[i] is None else w[i]
    s=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]; n=int(s[-1]/DS)+1; S=np.arange(n)*DS; q=np.stack([np.interp(S,s,x),np.interp(S,s,y)],1); W=np.full(n,.05); W[np.clip(np.round(s/DS).astype(int),0,n-1)]=1.; SO=CFG.get('soft',45)
    # long smoothing removes digitising wobble from straights and sweepers; tight bends keep the mapped line
    P=whit(q,W,(SO*62/45/2/np.pi/DS)**6)
    for L,tol in ((110,.55),(190,.7),(320,.8)): Q=whit(P,np.ones(n),(L/2/np.pi/DS)**6); r=np.hypot(*(Q-P).T); m=np.convolve(np.pad(np.maximum.reduce([np.roll(r,k) for k in range(-12,13)]),12,'edge'),np.ones(25)/25,'valid'); b=np.clip((tol-m)/(tol*.6),0,1); b=b*b*(3-2*b); P=P*(1-b[:,None])+Q*b[:,None]
    P=whit(P,np.ones(n),(SO/2/np.pi/DS)**6); print(fn,'shift max',np.abs(P-q).max().round(1),'rms',np.sqrt(((P-q)**2).sum(1).mean()).round(2)); a=np.clip(np.searchsorted(s,S,side='left'),1,len(s)-1)
    s2=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; m=int(s2[-1]/DS)+1; S2=np.arange(m)*DS; idx=np.clip(np.round(np.interp(S2,s2,np.arange(n))).astype(int),0,n-1); P=np.stack([np.interp(S2,s2,P[:,j]) for j in(0,1)],1); P=whit(P,np.ones(m),6.)
    T=[WAY[w[a[i]]] for i in idx]; one=np.array([t.get('oneway') in('yes','1') for t in T]); tot=np.array([num(t.get('lanes'),2) for t in T]); v=np.array([mph(t.get('maxspeed'),CFG.get('vdef',0)) for t in T]); dirt=np.array([bool(CFG.get('dirt')) and t.get('surface') not in('paved','asphalt','concrete','chipseal') for t in T]); br=np.array([bool(t.get('bridge')) for t in T])
    for i in range(1,m):
        if v[i]==0: v[i]=v[i-1]
    # mapped passing zones, seen from this direction of travel: 'forward' and 'backward' follow the way as drawn
    kk=lambda q:(round(q['lat'],7),round(q['lon'],7)); R=[(round(q[0],7),round(q[1],7)) for q in p]; R=[q for q,b in zip(R,k) if b]; IX={}; ov=np.zeros(len(R),bool)
    for i in range(1,len(R)):
        t=WAY[w[i]]; o=t.get('overtaking')
        if not o: continue
        if w[i] not in IX: IX[w[i]]={kk(g):j for j,g in enumerate(GEO[w[i]])}
        f=IX[w[i]].get(R[i],0)>IX[w[i]].get(R[i-1],0); ov[i]=o=='both' or o==('forward' if f else 'backward')
    return dict(P=P,one=one,tot=tot,v=v,br=br,dirt=dirt,ov=np.array([ov[a[i]] for i in idx]))
def geom(a):
    d=np.gradient(a['P'],DS,axis=0); a['h']=np.unwrap(np.arctan2(d[:,1],d[:,0])); a['k']=np.gradient(a['h'],DS); a['N']=np.stack([-np.sin(a['h']),np.cos(a['h'])],1)
def fill(m,k):  # drop runs shorter than k samples
    m=m.copy(); 
    for _ in range(3):
        e=np.flatnonzero(np.diff(m.astype(int)))+1; e=np.r_[0,e,len(m)]; r=[(j-i,i,j) for i,j in zip(e[:-1],e[1:])]; r.sort()
        if r[0][0]>=k or len(r)<2: break
        for l,i,j in r:
            if l<k: m[i:j]=m[i-1] if i else m[min(j,len(m)-1)]
    return m
out,back=load(f'{SRC}/out.json'),load(f'{SRC}/back.json'); geom(out)
# --- profile ---
def prof(a,L):
    n=len(a['P']); vv=a['v']; rv=np.interp(vv,[15,25,35,45,55,65],[180,600,1000,1700,2600,3600]); rv=np.convolve(np.pad(rv,20,'edge'),np.ones(41)/41,'valid'); gm=CFG['gmax']
    z=sample('dem',14,a['P'][:,0],a['P'][:,1]).astype(float); raw=z.copy(); w=np.where(grow(a['br'],4),1e-5,1.); m=np.r_[False,w<1e-3,False]; c=np.flatnonzero(np.diff(m.astype(int)))
    for i,j in zip(c[::2],c[1::2]): z[i:j]=np.interp(np.arange(i,j),[max(i-1,0),min(j,len(z)-1)],[z[max(i-1,0)],z[min(j,len(z)-1)]]); w[i:j]=.05
    if CFG.get('deck'):   # long bridges climb off the bank to a level deck, and the ones with a ship channel have a hump; surveys leave the decks out
        for i,j in zip(c[::2],c[1::2]):
            l=(j-i)*DS; t=np.minimum(np.arange(j-i),np.arange(j-i)[::-1])*DS
            if l>150: z[i:j]=np.maximum(z[i:j],np.minimum(CFG['deck'],np.minimum(z[i],z[j-1])+t*.022)); w[i:j]=.3
        for la,lo,top in CFG.get('humps',[]):
            hx,hy=fwd(np.array([lo]),np.array([la])); d=np.hypot(a['P'][:,0]-hx,a['P'][:,1]-hy); k=int(d.argmin())
            if d[k]>400: continue
            i=max(0,k-300); j=min(len(z),k+300); t=np.maximum(0,np.abs(np.arange(i,j)-k)*DS-50); z[i:j]=np.maximum(z[i:j],np.where(a['br'][i:j],top-t*.036,-9)); w[i:j]=np.maximum(w[i:j],.3)
    if CFG.get('deck'): z=np.maximum(z,1.5)   # causeways stand clear of the water
    w0=w.copy()
    for _ in range(4): f=bounded(z,w,L*1.5,gm,rv); r=np.abs(z-f); w=np.where(w0<.5,w0,1/(1+(r/1.5)**2))
    f=bounded(z,w,L,gm,rv)
    return (box(np.maximum(f,1.2),6) if CFG.get('deck') else f),raw
out['z'],raw=prof(out,230.); g=np.gradient(out['z'],DS); print('len mi',len(out['P'])*DS/MI,'elev ft',out['z'].min()*3.281,out['z'].max()*3.281,'grade',g.min(),g.max(),'min R',1/np.abs(out['k']).max(),'crest min R',1/max(1e-9,-np.gradient(g,DS).min()),'resid rms',np.sqrt(np.mean((raw-out['z'])**2)))
# --- cross-section of the travelled direction ---
ST=2; sm=lambda a,k:box(box(a,k),k)
A={k:v[::ST] for k,v in out.items()}; n=len(A['P']); share=fill(~A['one'],25); tot=A['tot']
def runs_lanes(N,k):
    N=N.copy()
    for _ in range(400):
        e=np.r_[0,np.flatnonzero(np.diff(N))+1,n]; hit=False
        for q in range(len(e)-1):
            a,b=e[q],e[q+1]; p=N[a-1] if a else N[min(b,n-1)]; x=N[b] if b<n else p
            if b-a<k and (N[a]>max(p,x) or N[a]<min(p,x)): N[a:b]=max(p,x) if N[a]>p else min(p,x); hit=True; break
        if not hit: break
    return N
und=np.where(tot>=4,2,1); lan=np.where(share,und,np.clip(tot,2,2)); climb=share&(tot==3)          # third lane: climbing lane uphill, else a centre turn lane
gr=np.gradient(A['z'],DS*ST); up=box(gr,20)>.035; dn=box(gr,20)<-.035; lan=np.where(climb&up,2,lan); lan=runs_lanes(lan,30).astype(float); opp=np.where(share,runs_lanes(np.where(climb&dn,2,und),30),0).astype(float)
ct=np.where(share&((tot%2==1)&(tot>=5)|(climb&~up&~dn)),LW,0.); ct=np.where(fill(ct>0,12),LW,0.)*share; ct=sm(ct,4)
def taper(N,o,c):
    F=N.copy()
    for i in range(1,n):
        if N[i]>N[i-1]:
            for k in range(min(o,n-i)): F[i+k]=min(F[i+k],N[i-1]+(N[i]-N[i-1])*k/o)
        elif N[i]<N[i-1]:
            for k in range(1,min(c,i)+1): F[i-k]=min(F[i-k],N[i]+(N[i-1]-N[i])*k/c)
    return F
ow=taper(opp,10,10)*LW; w=sm(share,5); hl=sm(np.where(share,0,lan*LW/2),5)-ct/2; F=taper(lan,9,14); hr=F*LW-hl; lanes=np.floor(F+.02)
town=A['v']<=35; shR=sm(np.where(town,2.4,np.where(~share,3.05,np.where(A['v']>=65,2.4,1.15))),6); shL=sm(np.where(share,shR,1.22),4)
if 'sh' in CFG: town=A['v']<0; shR=shL=np.full(n,float(CFG['sh']))  # a county road: about 25 ft of gravel, no shoulders
A.update(hl=hl,hr=hr,ct=ct,ow=ow,L=hl+ct*w+ow+shL,R=hr+shR,lanes=lanes,share=share,opp=np.floor(ow/LW+.02))
vc=np.sqrt(.30*9.81/np.maximum(np.abs(A['k']),1e-4)); ve=np.minimum(A['v']*.44704,vc); A['e']=box(np.clip(ve**2*A['k']/9.81*.45,-.07,.07),3)*np.where(town,.4,1.)
# --- passing zones: sight distance from plan and profile (MUTCD 3B-1: 900 ft at 55 mph, 700 ft at 45, 1,100 ft at 65) ---
def sight(P,z,h,v,need):
    m=len(P); ok=np.zeros(m,bool)
    for i in range(m-2):
        j=min(m-1,i+int(need(v[i])/10)); q=P[i:j+1]-P[i]; t=np.array([math.cos(h[i]),math.sin(h[i])]); c=P[j]-P[i]; l=np.hypot(*c)+1e-6; dev=np.abs(q@np.array([-c[1],c[0]])/l).max(); zz=z[i]+1.07+(z[j]-z[i])*np.linspace(0,1,j-i+1); ok[i]=dev<9 and (z[i:j+1]-zz).max()<0
    return ok
need=lambda v:np.interp(v,[25,35,45,55,65],[137,168,213,274,335]); ph=A['h']
pf=sight(A['P'],A['z'],ph,A['v'],need); pb=sight(A['P'][::-1],A['z'][::-1],ph[::-1]+np.pi,A['v'][::-1],need)[::-1]
if CFG.get('ovt')=='mapped':
    from scipy.spatial import cKDTree
    B=cKDTree(back['P']); pf=fill(A['ov'],6); pb=fill(back['ov'][B.query(A['P'])[1]],6)
elif 'ovt' in CFG: k=(A['v']>=CFG['ovt'])&~grow(A['br'],12); pf&=k; pb&=k
z2=share&(lan==1)&(opp==1)&(ct<.05)&~town; pf=fill(pf&z2,13)&z2; pb=fill(pb&z2,13)&z2; pf=pf&~A['dirt']; pb=pb&~A['dirt']; A['pf']=np.where(share&(lan==2)&(opp==1),0,pf); A['pb']=pb; print('passing allowed forward %.0f%% back %.0f%% of two-lane'%(100*pf[z2].sum()/max(1,z2.sum()),100*pb[z2].sum()/max(1,z2.sum())))
A['dirt']=fill(A['dirt'],25); A['fl']=A['br']*1+A['dirt']*8   # 8 = gravel surface
# --- opposite direction: own carriageway where divided, mirrored onto the shared pavement elsewhere ---
B={k:v[::ST] for k,v in back.items()}; T=cKDTree(A['P']); d,oi=T.query(B['P']); shb=fill(share[oi]&(d<60),25); wb_=sm(shb,6)
i=np.clip(oi,1,n-2); t=A['P'][i+1]-A['P'][i-1]; t/=np.hypot(*t.T)[:,None]; on=A['P'][i]+t*(((B['P']-A['P'][i])*t).sum(1))[:,None]; P=B['P']*(1-wb_[:,None])+on*wb_[:,None]
s2=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; m=int(s2[-1]/10); S2=np.arange(m)*10.; ii=np.clip(np.round(np.interp(S2,s2,np.arange(len(P)))).astype(int),0,len(P)-1); P=np.stack([np.interp(S2,s2,P[:,j]) for j in(0,1)],1)
E=dict(P=P,v=B['v'][ii],br=B['br'][ii],share=shb[ii],tot=B['tot'][ii]); dd=np.gradient(P,10.,axis=0); E['h']=np.unwrap(np.arctan2(dd[:,1],dd[:,0])); E['k']=np.gradient(E['h'],10.); E['N']=np.stack([-np.sin(E['h']),np.cos(E['h'])],1)
E5=dict(P=np.stack([np.interp(np.arange(2*m)*5.,S2,P[:,j]) for j in(0,1)],1),br=np.repeat(E['br'],2),v=np.repeat(E['v'],2)); ze=prof(E5,230.)[0][::2]; _,oi=T.query(P); W=sm(E['share'],5); near=lambda k:np.interp(((P-A['P'][oi])*np.stack([np.cos(A['h'][oi]),np.sin(A['h'][oi])],1)).sum(1)/10+oi,np.arange(n),A[k])
E['z']=ze*(1-W)+near('z')*W; mx=lambda dv,shv:dv*(1-W)+shv*W; dl=np.full(m,2*LW/2); E['ct']=near('ct')*0
E['lanes']=np.where(E['share'],np.maximum(1,near('opp').round()),2); E['hl']=mx(dl,-(near('hl')+near('ct'))); E['hr']=mx(dl,near('hl')+near('ct')+np.maximum(near('ow'),LW)); E['L']=mx(E['hl']+1.22,near('R')); E['R']=mx(E['hr']+3.05,near('L')); E['e']=mx(box(np.clip((E['v']*.44704)**2*E['k']/9.81*.45,-.07,.07),4),-near('e')); E['ow']=np.zeros(m); E['opp']=np.zeros(m); E['pf']=E['pb']=np.zeros(m); E['fl']=E['br']*1+A['dirt'][np.clip(oi,0,n-1)]*8
print('mirror check: max lateral gap on shared pavement %.2f m, height %.2f m'%(np.abs(((P-A['P'][oi])*A['N'][oi]).sum(1))[W>.999].max(),np.abs(E['z']-near('z'))[W>.999].max()))
C=dict(wb=A,eb=E); FR=np.array([.08,.2,.42,.7,1.]); SW=48.; TT={k:cKDTree(C[k]['P']) for k in C}
for nn,o in(('wb','eb'),('eb','wb')):
    a,b=C[nn],C[o]; dist,i=TT[o].query(a['P']); off=((b['P'][i]-a['P'])*a['N']).sum(1); a['oi']=i; a['oz']=b['z'][i]; gap=np.where((dist<400)&(off>0),off-a['L']-b['L'][i],999.); gap=np.where(a['share'],999.,gap)
    for side in(1,-1):
        edge=a['L'] if side>0 else a['R']; join=(side>0)&(gap<2*SW)&~a['share']; wd=np.where(join,np.maximum(gap,.6),SW); of=edge[:,None]+wd[:,None]*FR; X=a['P'][:,None,:]+side*of[...,None]*a['N'][:,None,:]; dem=sample('dem',14,X[...,0],X[...,1]); z0=(a['z']-side*a['e']*edge)[:,None]
        t=np.clip((of-edge[:,None])/SW,0,1); t=t*t*(3-2*t); z=z0*(1-t)+dem*t-np.array([.25,.6,.5,.2,0]); zj=z0*(1-FR)+a['oz'][:,None]*FR; dip=np.minimum(wd[:,None]*.05,1.5)*np.array([.5,.9,1,.7,0]); z=np.where(join[:,None],zj-dip,z)
        if side>0: a['SL'],a['WL'],a['join']=z,wd,join
        else: a['SR']=z
# --- sections, places, mile markers ---
at=lambda lat,lon:float(TT['wb'].query(np.ravel(fwd(np.array([lon]),np.array([lat]))))[1])*10
end=n*10-CFG.get('tail',700.); Z=A['z']
pt=lambda q:0. if q=='start' else end if q=='end' else summit if q=='summit' else at(*q[:2])+(q[2] if len(q)>2 else 0)
i0,i1=sorted(int(pt(q)//10) for q in CFG['peak']); i1=min(i1+1,int(end//10)); summit=(i0+int(np.argmax(Z[i0:i1])))*10.; print('summit s',summit,'ft',Z[int(summit//10)]*3.281)
def straight(s):   # a section never starts in the middle of a hairpin
    i=int(s//10); k=np.abs(A['k']); c=lambda q:k[max(0,q-3):q+9].max()
    if i==0 or c(i)<1/120: return i
    return min(range(max(1,i-40),i+41),key=lambda q:c(q)*100+abs(q-i)*.02)
sec=[]
for nm,f,t,p,q in CFG['sections']: i=straight(pt(p)); j=int(pt(q)//10) if q=='end' else straight(pt(q)); assert j-i>150,(nm,i,j); zz=Z[i:j]; sec.append(dict(name=nm,frm=f,to=t,s0=i*10,s1=j*10)); print(f'{nm:22s} {(j-i)*10/MI:5.1f} mi {zz[0]*3.281:6.0f}->{zz[-1]*3.281:6.0f} ft max {zz.max()*3.281:6.0f} minR {1/np.abs(A["k"][i:j]).max():4.0f} grade {np.gradient(zz,10).min()*100:.1f}..{np.gradient(zz,10).max()*100:.1f}%')
ex=[dict(s=pt(q),ref='',name=nm) for nm,q in CFG['places']]
road=[dict(s0=pt(p),s1=n*10 if q=='end' else pt(q),road=r,mp=m if m is not None else ((n*10 if q=='end' else pt(q))-pt(p))/MI,dir=d) for r,p,q,m,d in CFG['roads']]
b64=lambda a:base64.b64encode(zlib.compress(np.ascontiguousarray(a).tobytes(),9)).decode()
ZB=CFG.get('zb',1000)
def pack(a):
    d=lambda v,m,t:b64(np.round(np.asarray(v,float)*m).astype(t)); dd=lambda v:b64(np.diff(np.round(v*100).astype(np.int32),prepend=0).astype('<i4')); q=lambda v:b64((np.round((v-ZB)*20)).clip(0,65535).astype('<u2').T); r=dict(n=len(a['P']),x=dd(a['P'][:,0]),y=dd(a['P'][:,1]),z=b64(np.round(a['z']*1000).astype('<i4')),SL=q(a['SL']),SR=q(a['SR']),oi=b64(a['oi'].astype('<i4')))
    for k,m,t in(('lanes',1,'u1'),('v',1,'u1'),('fl',1,'u1'),('L',100,'<u2'),('R',100,'<u2'),('e',1e4,'<i2'),('WL',100,'<u2'),('join',1,'u1'),('hl',100,'<i2'),('hr',100,'<i2'),('ct',100,'<u2'),('ow',100,'<u2'),('share',1,'u1'),('pf',1,'u1'),('pb',1,'u1')): r[k]=d(a[k],m,t)
    return r
assert min(A['z'].min(),E['z'].min())>ZB+60 and max(A['SL'].max(),A['SR'].max(),E['SL'].max(),E['SR'].max())<ZB+3270,'height range'
TB=ZB if 'reg' in CFG else 1000
json.dump(dict(id=NAME,zb=ZB,reg=CFG.get('reg',''),sea=CFG.get('sea',0),kmh=CFG.get('kmh',0),bare=CFG.get('bare',0),nosemi=CFG.get('nosemi',0),step=10,fr=list(FR),sw=SW,stateLine=1e12,roads=road,summit=[summit]+CFG['summit'],sections=sec,exits=ex,tunnels=[],wb=pack(A),eb=pack(E)),open(OUT,'w')); print('MB',os.path.getsize(OUT)/1e6)
np.savez(WORK,end=n*10,tb=TB,**{f'{q}_{k}':C[q][k] for q in C for k in('P','N','z','L','R','SL','SR','WL','fl','join')})
