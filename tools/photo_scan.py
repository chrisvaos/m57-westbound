# Reads a photo-scanned car (one mesh, one photo texture), straightens it, scales it to the real length and samples its surface as coloured points.
import json,struct,io,numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None; np.seterr(all="ignore")
def load(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); B=28+n
    T={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}; C={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
    def rd(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; c=C[a['type']]; d=np.dtype(T[a['componentType']]); st=v.get('byteStride') or c*d.itemsize; o=B+v.get('byteOffset',0)+a.get('byteOffset',0)
        r=np.frombuffer(b,np.uint8,count=st*(a['count']-1)+c*d.itemsize,offset=o); ix=np.arange(a['count'])[:,None]*st+np.arange(c*d.itemsize)[None]; return r[ix].copy().view(d).reshape(-1,c)
    def mat(q):
        if 'matrix' in q: return np.array(q['matrix'],float).reshape(4,4).T
        M=np.eye(4); s=np.diag(list(q.get('scale',[1,1,1]))+[1.]); x,y,z,w=q.get('rotation',[0,0,0,1]); R=np.eye(4); R[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]; M[:3,3]=q.get('translation',[0,0,0]); return M@R@s
    out=[]
    def walk(i,M):
        q=g['nodes'][i]; M=M@mat(q)
        if 'mesh' in q:
            for p in g['meshes'][q['mesh']]['primitives']:
                P=rd(p['attributes']['POSITION']).astype(float); P=P@M[:3,:3].T+M[:3,3]; m=g['materials'][p.get('material',0)] if g.get('materials') else {}; U=rd(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(P),2)); out.append((q.get('name',''),m,P,U,rd(p['indices']).reshape(-1,3).astype(int) if 'indices' in p else np.arange(len(P)).reshape(-1,3)))
        for k in q.get('children',[]): walk(k,M)
    for i in g['scenes'][g.get('scene',0)]['nodes']: walk(i,np.eye(4))
    def img(i): t=g['images'][g['textures'][i]['source']]; v=g['bufferViews'][t['bufferView']]; o=B+v.get('byteOffset',0); return Image.open(io.BytesIO(b[o:o+v['byteLength']])).convert('RGB')
    return out,img
def points(parts,img,n,seed=1):
    rng=np.random.default_rng(seed); Q=[]
    ar=[np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1)/2 for _,_,P,_,F in parts]; tot=sum(a.sum() for a in ar)
    for (nm,m,P,U,F),a in zip(parts,ar):
        k=int(n*a.sum()/tot); f=rng.choice(len(F),k,p=a/a.sum()); r1=np.sqrt(rng.random(k))[:,None]; r2=rng.random(k)[:,None]; w=(1-r1,r1*(1-r2),r1*r2); T=F[f]; X=sum(w[i]*P[T[:,i]] for i in range(3)); N=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
        pb=m.get('pbrMetallicRoughness',{}); t=pb.get('baseColorTexture') or (m.get('emissiveTexture'))
        if t: im=np.asarray(img(t['index'])); u=sum(w[i]*U[T[:,i]] for i in range(3)); h,W=im.shape[:2]; c=im[np.clip((u[:,1]%1*h).astype(int),0,h-1),np.clip((u[:,0]%1*W).astype(int),0,W-1)]/255.
        else: c=np.tile(np.array(pb.get('baseColorFactor',[.6]*4)[:3])**(1/2.2),(k,1))
        Q.append(np.c_[X,N,c])
    return np.concatenate(Q)
# car frame: x to one side, y up from the ground, u back from the front bumper, all in metres at the real length
def frame(A,L):
    X=A[:,:3].copy(); c=A[:,6:]; lo=np.percentile(X[:,1],.05); h=np.histogram(X[:,1],np.arange(lo-.02,lo+.35,.01)); g=h[1][h[0].argmax()]+.005
    b=X[X[:,1]>g+.45]; z0,z1=np.percentile(b[:,2],[.05,99.95]); x=(np.percentile(b[:,0],1)+np.percentile(b[:,0],99))/2
    # turn it straight: mirror the mid-height band and find the yaw and offset that match best
    from scipy.spatial import cKDTree
    q=b[(b[:,1]>g+.5)&(b[:,1]<g+.95)]; q=q[np.random.default_rng(0).choice(len(q),12000)]; q2=q[:,[0,2]]-[x,(z0+z1)/2]; best=(9,0,0)
    for st,rg in((.01,4),(.0025,4)):
        a0,d0=best[1:]
        for i in range(-rg,rg+1):
            for j in range(-rg,rg+1):
                a=a0+i*st; d=d0+j*st*1.5; ca,sa=np.cos(a),np.sin(a); w=np.c_[q2[:,0]*ca-q2[:,1]*sa+d,q2[:,0]*sa+q2[:,1]*ca]; t=cKDTree(w).query(w[::4]*[-1,1])[0]; e=np.minimum(t,.05).mean()
                if e<best[0]: best=(e,a,d)
    a,d=best[1:]; ca,sa=np.cos(a),np.sin(a); R=np.array([[ca,-sa],[sa,ca]]); p=(X[:,[0,2]]-[x,(z0+z1)/2])@R.T; X[:,0]=p[:,0]+d; X[:,2]=p[:,1]; N=A[:,3:6].copy(); N[:,[0,2]]=N[:,[0,2]]@R.T; X[:,1]-=g
    b=X[X[:,1]>.35]; z0,z1=np.percentile(b[:,2],[.03,99.97]); s=L/(z1-z0); print('  yaw %.2f deg, mirror error %.1f mm, scale %.3f'%(np.degrees(a),best[0]*1000,s)); return np.c_[X[:,0]*s,X[:,1]*s,(z1-X[:,2])*s,N[:,0],N[:,1],-N[:,2],c]
