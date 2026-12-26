"""Splits a downloaded glTF car into world-space triangles per material. usage: glb_parts.py FILE            (lists the parts)"""
import sys,json,struct,warnings,numpy as np
warnings.filterwarnings("ignore")
T={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(path):
    b=open(path,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); B=b[28+n:]
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; t=T[a['componentType']]; k=N[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); s=v.get('byteStride',0); z=np.dtype(t).itemsize*k
        if s and s!=z: r=np.frombuffer(B,np.uint8,count=s*(a['count']-1)+z,offset=o); r=np.lib.stride_tricks.as_strided(r,(a['count'],z),(s,1)).copy().view(t).reshape(-1,k)
        else: r=np.frombuffer(B,t,count=a['count']*k,offset=o).reshape(-1,k)
        r=r.astype(np.float64) if t==np.float32 else r
        if a.get('normalized'): r=r/np.iinfo(t).max
        return r
    def mat(d):
        if 'matrix' in d: return np.array(d['matrix'],float).reshape(4,4).T
        M=np.eye(4); x,y,z,w=d.get('rotation',[0,0,0,1]); R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); M[:3,:3]=R*np.array(d.get('scale',[1,1,1])); M[:3,3]=d.get('translation',[0,0,0]); return M
    out=[]
    def walk(i,P,name):
        d=g['nodes'][i]; M=P@mat(d); nm=name+'/'+d.get('name','')
        if 'mesh' in d:
            for p in g['meshes'][d['mesh']]['primitives']:
                if p.get('mode',4)!=4: continue
                V=acc(p['attributes']['POSITION']); V=V@M[:3,:3].T+M[:3,3]; I=acc(p['indices']).reshape(-1,3).astype(int) if 'indices' in p else np.arange(len(V)).reshape(-1,3)
                Q=acc(p['attributes']['NORMAL'])@np.linalg.inv(M[:3,:3]) if 'NORMAL' in p['attributes'] else np.zeros_like(V); Q/=np.linalg.norm(Q,axis=1,keepdims=True)+1e-12
                if np.linalg.det(M[:3,:3])<0: I=I[:,::-1]
                uv=acc(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else None; m=g['materials'][p['material']] if 'material' in p else {}
                out.append(dict(node=nm.split('/')[-1],path=nm,mat=m.get('name',''),V=V,N=Q,I=I,uv=uv,col=m.get('pbrMetallicRoughness',{}).get('baseColorFactor'),tex=m.get('pbrMetallicRoughness',{}).get('baseColorTexture',{}).get('index')))
        for c in d.get('children',[]): walk(c,M,nm)
    for i in g['scenes'][g.get('scene',0)]['nodes']: walk(i,np.eye(4),'')
    return g,B,out
if __name__=='__main__':
    for p in load(sys.argv[1])[2]: print(f"{p['node'][:34]:34} {p['mat'][:28]:28} {len(p['I']):8}t  {np.round(p['V'].min(0),2)} {np.round(p['V'].max(0),2)} c{[round(x,2) for x in p['col']] if p['col'] else ''} t{p['tex']}")
