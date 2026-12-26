import sys,warnings; warnings.filterwarnings('ignore'); import os; sys.path.insert(0,os.environ.get('SCAN_DIR','.'))
from scan import *
S=os.environ.get('SCAN_DIR','.')+'/'; key=sys.argv[1]; L={'runner':4.83,'pickup':4.72}[key]
d=np.load(S+key+'2.npz'); X,F,c=d['X'].copy(),d['F'],d['c']; X[:,2]=X[:,2]+L/2 if key=='runner' else L/2-X[:,2]
u,y,x=X[:,2],X[:,1],X[:,0]
if key=='runner': ok=(x>-.09)&(x<1.08)&(u>-.05)&(u<4.86)&(y>.30)&~((y>1.80))&~((y>1.66)&(x<.60)&(u>2.05)&(u<4.35))&~((x>.99)&~((u>1.55)&(u<1.95)&(y>1.15)))
else: ok=(x>-.09)&(x<1.0)&(u>-.05)&(u<4.78)&(y>.30)&~((y>1.205)&(u>2.72))&~(y>1.665)
F=F[ok[F].all(1)]
# largest connected pieces only
def comps(F,n):
    p=np.arange(n)
    for _ in range(60):
        m=np.minimum.reduce([p[F[:,0]],p[F[:,1]],p[F[:,2]]]); q=p.copy(); [np.minimum.at(q,F[:,i],m) for i in range(3)]; q=q[q]
        if (q==p).all(): break
        p=q
    return p
key3=np.round(X/1e-4).astype(int); _,inv=np.unique(key3,axis=0,return_inverse=True); inv=inv.ravel(); G=inv[F]; p=comps(G,inv.max()+1); cnt=np.bincount(p[G[:,0]],minlength=len(p)); F=F[cnt[p[G[:,0]]]>400]
def dec(h):
    k=np.floor(X/h).astype(int); used=np.unique(F); _,iv=np.unique(k[used],axis=0,return_inverse=True); iv=iv.ravel(); m=np.full(len(X),-1); m[used]=iv; n=iv.max()+1; w=np.bincount(iv,minlength=n)
    V=np.stack([np.bincount(iv,X[used,i],n)/w for i in range(3)],1); C=np.stack([np.bincount(iv,(c[used,i])**2.2,n)/w for i in range(3)],1); T=m[F]; T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]; _,j=np.unique(np.sort(T,1),axis=0,return_index=True); T=T[j]
    E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); E=np.unique(np.sort(E,1),axis=0); A=np.r_[E[:,0],E[:,1]]; B=np.r_[E[:,1],E[:,0]]; dg=np.bincount(A,minlength=n)[:,None].clip(1)
    lap=lambda Q:np.stack([np.bincount(A,Q[B,i],n) for i in range(Q.shape[1])],1)/dg
    for _ in range(26 if h<.04 else 5): V=V+.55*(lap(V)-V); V=V-.57*(lap(V)-V)
    fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); N=np.stack([sum(np.bincount(T[:,i],fn[:,q],n) for i in range(3)) for q in range(3)],1); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
    if (N*(V-np.array([0,.9,L/2]))).sum(1).mean()<0: N=-N
    for _ in range(10 if h<.04 else 3): N=N+lap(N); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
    # paint share and its shade with the broad daylight taken out
    lum=C@[.3,.6,.1]; mx,mn=C.max(1),C.min(1)
    pw=((mx-mn<.45*mx)&(lum>.05)) if key=='runner' else ((C[:,0]>1.9*C[:,1])&(C[:,0]>.05))
    val=lum if key=='runner' else C[:,0]; big=(pw&(val>(.22 if key=='runner' else .18))).astype(float); num,den=val*big,big.copy(); r=int(.22/h)**2//2+4
    for _ in range(min(r,160)): num=num*.5+.5*lap(num[:,None])[:,0]; den=den*.5+.5*lap(den[:,None])[:,0]
    base=np.where(den>.02,num/np.maximum(den,1e-3),np.median(val[big>0])); sh=np.clip(val/base,0,1); tt=np.clip((sh-.22)/.33,0,1); sh=sh*(1-tt)+(.93+.07*np.clip(sh,.6,1))*tt; pw=np.clip((sh-.12)/.25,0,1)*pw
    w=(pw>.5).astype(float)[:,None]
    if h<.04:
        for _ in range(8): pw=pw*.5+.5*lap(pw[:,None])[:,0]*1.0
        w=np.clip(pw*1.5-.5,0,1)[:,None]
        for _ in range(30): N=N*(1-w)+w*(N*.3+.7*lap(N)); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
        pw=np.clip((pw-.35)/.3,0,1)
    print(key,h,'paint',np.mean(pw).round(3),'big',big.mean().round(3),'base',np.percentile(base,[5,50,95]).round(3),'shade',np.percentile(sh[pw>.5],[5,50,95]).round(3),'lum',np.percentile(lum,[5,50,95]).round(3)); return {'V':np.round(np.c_[V,N,C,sh,pw],4).tolist(),'T':T.tolist()}
o={'near':dec(.023),'far':dec(.062)}; json.dump(o,open(sys.argv[2],'w')); print(key,{k:(len(v['V']),len(v['T'])) for k,v in o.items()})
