"""OSM ways -> smooth 5 m alignment + DEM grade line. Writes road.npz for the other steps."""
import json,sys,numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sl
from geo import *
SRC=sys.argv[1]; OUT=sys.argv[2]; DS=5.0
def whittaker(y,w,lam,order=3):
    n=len(y); D=sp.eye(n,format='csc')
    for _ in range(order): D=D[1:]-D[:-1]
    return sl.splu((sp.diags(w)+lam*(D.T@D)).tocsc()).solve(y*w if y.ndim==1 else y*w[:,None])
def load(fn,x_start=None,x_end=None):
    W=json.load(open(fn)); lon=[];lat=[];attr=[]
    for k,w in enumerate(W):
        g=w['geometry']
        for i,p in enumerate(g[:-1] if k<len(W)-1 else g): lon.append(p['lon']);lat.append(p['lat']);attr.append(k)
    x,y=fwd(np.array(lon),np.array(lat)); attr=np.array(attr)
    keep=np.r_[True,np.hypot(np.diff(x),np.diff(y))>.5]; x,y,attr=x[keep],y[keep],attr[keep]
    s=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]; n=int(s[-1]/DS)+1; S=np.arange(n)*DS
    q=np.stack([np.interp(S,s,x),np.interp(S,s,y)],1); w=np.full(n,.03)
    i=np.clip(np.round(s/DS).astype(int),0,n-1); w[i]=1.0; q[i]=np.stack([x,y],1)-0*q[i]
    P=whittaker(q,w,(140/2/np.pi/DS)**6)
    print(fn.split('/')[-1],'max alignment shift m',np.abs(P-q).max(),'rms',np.sqrt(((P-q)[i]**2).sum(1).mean()))
    a=attr[np.clip(np.searchsorted(s,S,side='right')-1,0,len(attr)-1)]
    # re-parameterise to exact arc length
    s2=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; m=int(s2[-1]/DS)+1; S2=np.arange(m)*DS
    P=np.stack([np.interp(S2,s2,P[:,0]),np.interp(S2,s2,P[:,1])],1); a=a[np.clip(np.round(np.interp(S2,s2,np.arange(n))).astype(int),0,n-1)]
    P=whittaker(P,np.ones(m),40.0); T=[w['tags'] for w in W]
    g=lambda f:np.array([f(t) for t in T])[a]
    lanes=g(lambda t:int(t.get('lanes','2'))); spd=g(lambda t:int(t['maxspeed'].split()[0]) if 'maxspeed' in t else 0)
    br=g(lambda t:1 if t.get('bridge') else 0); tu=g(lambda t:1 if t.get('tunnel') else 0); conc=g(lambda t:1 if t.get('surface')=='concrete' else 0)
    for i in range(1,m):
        if spd[i]==0: spd[i]=spd[i-1]
    return P,lanes,spd,br,tu,conc,W,a
def grow(m,k): return np.convolve(m,np.ones(2*k+1),'same')>0
def bounded(z,w,L,gmax):
    """min w(z-f)^2 + lam|D3 f|^2  subject to |grade| <= gmax, by ADMM (one factorisation)."""
    n=len(z); lam=(L/2/np.pi/DS)**6; D3=sp.eye(n,format='csc')
    for _ in range(3): D3=D3[1:]-D3[:-1]
    D1=(sp.eye(n,format='csc')[1:]-sp.eye(n,format='csc')[:-1]); rho=30.0; g=gmax*DS
    lu=sl.splu((sp.diags(w)+lam*(D3.T@D3)+rho*(D1.T@D1)).tocsc()); v=np.clip(D1@z,-g,g); u=np.zeros(n-1)
    for _ in range(400):
        f=lu.solve(w*z+rho*(D1.T@(v-u))); d=D1@f; v=np.clip(d+u,-g,g); u+=d-v
    return f
def profile(P,br,tu,L,pins=()):
    z=sample('dem',14,P[:,0],P[:,1]).astype(float); raw=z.copy()
    # structures: DEM shows the ground (or mountain), not the deck: give those samples no weight
    w=np.where(grow(br,5)|grow(tu,30),1e-5,1.0)
    for i,e in pins: z[i-2:i+3]=e; w[i-2:i+3]=50
    # inside structures aim for the straight line between their ends (surveyed line for the big bore)
    m=np.r_[False,(w<1e-3),False]; c=np.flatnonzero(np.diff(m.astype(int)))
    pin=dict(pins)
    for i,j in zip(c[::2],c[1::2]):
        i0,j1=max(i-1,0),min(j,len(z)-1); z[i:j]=np.interp(np.arange(i,j),[i0,j1],[z[i0],z[j1]]); w[i:j]=.05
        if (j-i)*DS>2000: w[i:j]=1.0
    w0=w.copy()
    for _ in range(4):                       # robust passes: overpasses / cut slopes are outliers
        f=bounded(z,w,L*1.5,.070); r=np.abs(z-f); w=np.where((w0<.5)|(w0>1),w0,1/(1+(r/1.2)**2))
    return bounded(z,w,L,.070),raw
R={}
for name in('wb','eb'):
    P,lanes,spd,br,tu,conc,W,a_=load(f'{SRC}/{name}.json'); e=np.flatnonzero(np.diff(tu)!=0)+1
    # Eisenhower-Johnson portals: 11,013 ft east / 11,158 ft west (CDOT)
    big=[(i,j) for i,j in zip(e[::2],e[1::2]) if (j-i)*DS>2500][0]; el=(3356.8,3401.0) if name=='wb' else (3401.0,3356.8)
    z,raw=profile(P,br,tu,520.,list(zip(big,el)))
    d=np.gradient(P,DS,axis=0); h=np.unwrap(np.arctan2(d[:,1],d[:,0])); k=np.gradient(h,DS); gr=np.gradient(z,DS)*100
    print(name,'len km',len(P)*DS/1000,'min R',1/np.abs(k).max(),'grade',gr.min(),gr.max(),'elev',z.min(),z.max(),'z rms resid',np.sqrt(np.mean(((raw-z)[(br+tu)==0])**2)))
    R[name]=dict(P=P,z=z,raw=raw,lanes=lanes,spd=spd,br=br,tu=tu,conc=conc,k=k,h=h)
    if name=='wb':
        for i in np.flatnonzero(np.diff(tu)!=0): print('  portal at mi',round(i*DS/1609.344,2),'elev ft',round(z[i]*3.28084))
        b=np.abs(gr); 
        for i in range(0,len(P),int(3*1609/DS)): j=slice(i,i+int(3*1609/DS)); print('  mi',round(i*DS/1609.3),'ft',int(z[i]*3.28),'grade mean/max %.1f %.1f'%(gr[j].mean(),b[j].max()),'minR',int(1/np.abs(k[j]).max()),'lim',spd[i])
np.savez(OUT,**{f'{n}_{k}':v for n in R for k,v in R[n].items()})
