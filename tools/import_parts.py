"""Turns a downloaded part-by-part glTF car into the game's materials at the real car's size, at three levels of detail.
usage: import_parts.py NAME OUTDIR   (cars are described in owned_cars.py; tools/import_parts.mjs packs the result)"""
import sys,os,json,re,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glb_parts import load
from owned_cars import CARS
here=os.path.dirname(os.path.abspath(__file__))
def unit(a): return a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-12)
def weld(V,N,I,tol=1e-4):
    k=np.concatenate([np.round(V/tol),np.round(N*6)],1); _,f,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); return V[f],N[f],inv[I]
def cluster(V,N,I,h):
    """Quadric vertex clustering: every cell keeps the point that best fits the planes passing through it, and faces that look different ways stay apart so edges stay sharp."""
    if h<=0: return V,N,I
    F=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]); A=np.linalg.norm(F,axis=1); ok=A>1e-14; I=I[ok]; F=F[ok]/A[ok,None]; A=A[ok]
    ax=np.abs(N).argmax(1)*2+(N[np.arange(len(N)),np.abs(N).argmax(1)]>0); c=np.floor(V/h).astype(np.int64)
    pk,pinv=np.unique(c,axis=0,return_inverse=True); pinv=pinv.ravel(); m=len(pk); Q=np.zeros((m,3,3)); b=np.zeros((m,3)); w=np.zeros(m); C=np.zeros((m,3))
    d=-(F*V[I[:,0]]).sum(1)
    for j in range(3):
        g=pinv[I[:,j]]; np.add.at(Q,g,(F[:,:,None]*F[:,None,:])*A[:,None,None]); np.add.at(b,g,-F*d[:,None]*A[:,None]); np.add.at(w,g,A); np.add.at(C,g,V[I[:,j]]*A[:,None])
    w=np.maximum(w,1e-20); C/=w[:,None]; Q/=w[:,None,None]; b/=w[:,None]; e=.02; X=np.linalg.solve(Q+np.eye(3)*e,(b+C*e)[:,:,None])[:,:,0]; lo=pk*h; X=np.clip(X,lo-.25*h,lo+1.25*h)
    key=pinv*6+ax; u,inv=np.unique(key,return_inverse=True); inv=inv.ravel(); NN=np.zeros((len(u),3)); np.add.at(NN,inv,N); P=X[u//6]; I2=inv[I]; p=u//6; q=p[I2]; ok=(q[:,0]!=q[:,1])&(q[:,1]!=q[:,2])&(q[:,0]!=q[:,2]); I2=I2[ok]
    s=np.sort(I2,1); _,f=np.unique(s,axis=0,return_index=True); return P,unit(NN),I2[f]
def main(name,out):
    D=CARS[name]; g,B,parts=load(here+'/models/scan/'+D['file']+'.glb'); G={}
    for p in parts:
        m=next((k for r,k in D['mat'] if re.search(r,p['mat']+'|'+p['node'])),None)
        if not m: continue
        V=p['V']; N=p['N']; I=p['I']
        if D.get('swap'): V=V[:,[2,1,0]]*[1,1,-1]; N=N[:,[2,1,0]]*[1,1,-1]
        if 'tri' in D:
            lab=D['tri'](p,V[I].mean(1),m)
            for q in set(lab): G.setdefault(q,[]).append((V,N,I[lab==q]))
        else: G.setdefault(m,[]).append((V,N,I))
    f=D.get('front',1); body=np.concatenate([v for k in G if k!='skip' for v,_,_ in G[k]]); lo,hi=body.min(0),body.max(0); zf=hi[2] if f>0 else -lo[2]
    kz=D['L']/(hi[2]-lo[2]); mid=D.get('mid',(lo[0]+hi[0])/2); ky=D['H']/(hi[1]-D.get('ground',0)); kx=D['kx'] if 'kx' in D else ky
    R={}
    for lod,h in (('near',D.get('h',[.012,.07,.22])[0]),('far',D.get('h',[.012,.07,.22])[1]),('mini',D.get('h',[.012,.07,.22])[2])):
        L=[]
        for m,P in G.items():
            if m=='skip': continue
            o=0; V=[];N=[];I=[]
            for v,n,i in P: V.append(v);N.append(n);I.append(i+o);o+=len(v)
            V=np.concatenate(V);N=np.concatenate(N);I=np.concatenate(I)
            W=np.stack([-f*(V[:,0]-mid)*kx,(V[:,1]-D.get('ground',0))*ky,(zf-f*V[:,2])*kz],1); M=unit(np.stack([-f*N[:,0]/kx,N[:,1]/ky,-f*N[:,2]/kz],1))
            if 'fix' in D: W=D['fix'](W)
            W,M,I=weld(W,M,I); hh=h*(1.6 if lod=='near' and m in ('black','inner','seat') and D.get('dense') else 1)
            if lod!='near' and m in ('inner','seat'): continue
            W,M,I=cluster(W,M,I,hh if not(lod=='near' and not D.get('dense')) else 0)
            if len(I): L.append(dict(m=m,V=np.round(W,4).ravel().tolist(),N=np.round(M,3).ravel().tolist(),I=I.ravel().tolist())); print(name,lod,m,len(I))
        R[lod]=L
    os.makedirs(out,exist_ok=True); json.dump(R,open(f'{out}/{name}.json','w'))
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
