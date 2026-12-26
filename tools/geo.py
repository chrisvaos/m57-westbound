"""Shared geometry helpers: projection, tile cache, sampling."""
import json, math, os, io, sys, time, urllib.request
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
CACHE=os.environ.get('I70_CACHE','./cache')
# --- transverse Mercator (GRS80), central meridian -107.7, scale 1 ---
a=6378137.0; f=1/298.257222101; n=f/(2-f); LON0=math.radians(-107.7); LAT0=39.2
A=a/(1+n)*(1+n*n/4+n**4/64)
al=[n/2-2*n*n/3+5*n**3/16, 13*n*n/48-3*n**3/5, 61*n**3/240]
be=[n/2-2*n*n/3+37*n**3/96, n*n/48+n**3/15, 17*n**3/480]
de=[2*n-2*n*n/3-2*n**3, 7*n*n/3-8*n**3/5, 56*n**3/15]
def _fwd(lon,lat):
    lon=np.radians(lon)-LON0; lat=np.radians(lat); s=np.sin(lat); k=2*math.sqrt(n)/(1+n)
    t=np.sinh(np.arctanh(s)-k*np.arctanh(k*s)); xi=np.arctan2(t,np.cos(lon)); et=np.arctanh(np.sin(lon)/np.sqrt(1+t*t))
    E=et.copy() if hasattr(et,'copy') else et; N=xi*1.0; E=E*1.0
    for j in range(3):
        E=E+al[j]*np.cos(2*(j+1)*xi)*np.sinh(2*(j+1)*et); N=N+al[j]*np.sin(2*(j+1)*xi)*np.cosh(2*(j+1)*et)
    return A*E, A*N
N0=float(_fwd(np.array([-107.7]),np.array([LAT0]))[1][0])
def fwd(lon,lat):
    e,nn=_fwd(np.asarray(lon,float),np.asarray(lat,float)); return e,nn-N0
def inv(x,y):
    xi=(np.asarray(y,float)+N0)/A; et=np.asarray(x,float)/A; xp=xi*1.0; ep=et*1.0
    for j in range(3):
        xp=xp-be[j]*np.sin(2*(j+1)*xi)*np.cosh(2*(j+1)*et); ep=ep-be[j]*np.cos(2*(j+1)*xi)*np.sinh(2*(j+1)*et)
    c=np.arcsin(np.sin(xp)/np.cosh(ep)); lat=c.copy()
    for j in range(3): lat=lat+de[j]*np.sin(2*(j+1)*c)
    return np.degrees(LON0+np.arctan2(np.sinh(ep),np.cos(xp))), np.degrees(lat)
# --- tiles ---
URL={'dem':'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
     'img':'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'}
def fetch(kind,z,x,y):
    p=f'{CACHE}/{kind}/{z}_{x}_{y}'
    if os.path.exists(p) and os.path.getsize(p)>0: return p
    os.makedirs(os.path.dirname(p),exist_ok=True)
    for k in range(5):
        try:
            b=urllib.request.urlopen(urllib.request.Request(URL[kind].format(z=z,x=x,y=y),headers={'User-Agent':'terrain-build/1.0'}),timeout=40).read()
            open(p+'.t','wb').write(b); os.replace(p+'.t',p); return p
        except Exception as e:
            err=e; time.sleep(1+2*k)
    print('FAIL',kind,z,x,y,err,file=sys.stderr); return None
_mem={}
def tile(kind,z,x,y):
    k=(kind,z,x,y)
    if k not in _mem:
        if len(_mem)>900: _mem.clear()
        p=fetch(kind,z,x,y)
        try:
            im=np.asarray(Image.open(p).convert('RGB'),dtype=np.float32)
            if kind=='dem': im=(im[...,0]*256+im[...,1]+im[...,2]/256-32768)[...,None]
        except Exception: im=np.zeros((256,256,1 if kind=='dem' else 3),np.float32)
        _mem[k]=im
    return _mem[k]
def px(lon,lat,z):
    s=256*2**z; la=np.radians(lat); return (lon+180)/360*s, (1-np.log(np.tan(la)+1/np.cos(la))/math.pi)/2*s
def sample(kind,z,X,Y):
    """bilinear sample at projected coords X,Y (any shape)"""
    lon,lat=inv(X,Y); u,v=px(lon,lat,z); sh=u.shape; u=u.ravel()-.5; v=v.ravel()-.5
    i=np.floor(u).astype(int); j=np.floor(v).astype(int); fu=(u-i)[:,None]; fv=(v-j)[:,None]
    need=set()
    for di in(0,1):
        for dj in(0,1): need|=set(map(tuple,np.unique(np.stack([(i+di)>>8,(j+dj)>>8],1),axis=0)))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda t:fetch(kind,z,int(t[0]),int(t[1])),need))
    ch=1 if kind=='dem' else 3; out=np.zeros((u.size,ch),np.float32)
    for di in(0,1):
        for dj in(0,1):
            I=i+di;J=j+dj; w=(fu if di else 1-fu)*(fv if dj else 1-fv); key=(I>>8)*10**7+(J>>8)
            o=np.argsort(key,kind='stable'); ks=key[o]; b=np.flatnonzero(np.r_[True,ks[1:]!=ks[:-1]]); b=np.r_[b,ks.size]
            for p,q in zip(b[:-1],b[1:]):
                idx=o[p:q]; t=tile(kind,z,int(I[idx[0]]>>8),int(J[idx[0]]>>8)); out[idx]+=w[idx]*t[J[idx]&255,I[idx]&255]
    return out.reshape(sh) if ch==1 else out.reshape(sh+(3,))
