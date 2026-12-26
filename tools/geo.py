"""Shared geometry helpers: projection, tile cache, sampling."""
import json, math, os, io, sys, time, urllib.request
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
CACHE=os.environ.get('I70_CACHE','./cache')
# --- which part of the world: set GEO to a course name for anywhere outside Colorado and Utah ---
REG=os.environ.get('GEO',''); CEN={'':(-107.7,39.2),'pa6':(-77.66,41.75),'keys':(-81.1,24.8),'ronda':(-5.08,36.6)}[REG]
# --- transverse Mercator (GRS80) about that centre, scale 1 ---
a=6378137.0; f=1/298.257222101; n=f/(2-f); LON0=math.radians(CEN[0]); LAT0=CEN[1]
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
N0=float(_fwd(np.array([CEN[0]]),np.array([LAT0]))[1][0])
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
if REG=='ronda': CACHE+='/es'   # Spanish tiles share numbers with nothing else, but keep them apart
URL={'dem':'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
     'img':'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'}
if REG=='ronda': URL['img']='https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&format=image/jpeg&tilematrix={z}&tilerow={y}&tilecol={x}'  # PNOA, CC BY 4.0 scne.es
def fetch(kind,z,x,y):
    p=f'{CACHE}/{kind}/{z}_{x}_{y}'
    if os.path.exists(p) and os.path.getsize(p)>0: return p
    os.makedirs(os.path.dirname(p),exist_ok=True)
    for k in range(5):
        try:
            b=urllib.request.urlopen(urllib.request.Request(URL[kind].format(z=z,x=x,y=y),headers={'User-Agent':'terrain-build/1.0'}),timeout=40).read()
            t=f'{p}.{os.getpid()}'; open(t,'wb').write(b); os.replace(t,p); return p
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
            if kind=='dem': im=(im[...,0]*256+im[...,1]+im[...,2]/256-32768)[...,None]; im[im<-500]=0
            if kind=='dem' and REG=='keys': im=np.where(im<.12,-1.2,np.minimum(im,2.4+.12*(im-2.4)))   # the survey marks open water as 0; put the bed below the water so the shoreline is where it should be
        except Exception: im=np.zeros((256,256,1 if kind=='dem' else 3),np.float32)
        if kind=='img' and REG:   # photos stop at the coast: paint what is missing as open water
            m=(im.min(-1)>=253)|(im.max(-1)<=1)
            if m.mean()>.2: im[m]=(34,70,92) if REG!='keys' else (52,112,124)
        _mem[k]=im
    return _mem[k]
def px(lon,lat,z):
    s=256*2**z; la=np.radians(lat); return (lon+180)/360*s, (1-np.log(np.tan(la)+1/np.cos(la))/math.pi)/2*s
def sample(kind,z,X,Y):
    """bilinear sample at projected coords X,Y (any shape)"""
    lon,lat=inv(X,Y)
    if REG=='ronda' and kind=='dem' and z>=11: return mdt(lon,lat,z)
    u,v=px(lon,lat,z); sh=u.shape; u=u.ravel()-.5; v=v.ravel()-.5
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
# --- Spain: the national 5 m height grid (MDT05, CC BY 4.0 scne.es), fetched in 0.02 degree squares. Heights are whole metres, so smooth them a little ---
_mdt={}
def mdtsq(i,j,res):
    k=(i,j,res); st=.02 if res==5 else .1; n=round(st*111320/res) if res==5 else round(st*111320/res)
    if k in _mdt: return _mdt[k]
    p=f'{CACHE}/mdt{res}/{i}_{j}.npy'
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p),exist_ok=True); e=st*.04; la,lo=j*st,i*st; a=None
        u=f'https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_{res}&SUBSET=Lat({la-e:.6f},{la+st+e:.6f})&SUBSET=Long({lo-e:.6f},{lo+st+e:.6f})&FORMAT=image/tiff'
        for t in range(5):
            try: a=np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'terrain-build/1.0'}),timeout=60).read()))).astype(np.float32); break
            except Exception as er: err=er; time.sleep(1+2*t)
        if a is None: print('FAIL mdt',k,err,file=sys.stderr); a=np.zeros((64,64),np.float32)
        a[(a<-50)|(a>4000)]=0; a=np.where(a<.5,-1.2,a)
        from scipy.ndimage import gaussian_filter
        a=gaussian_filter(a,1.6 if res==5 else .5); t=f'{p}.{os.getpid()}.npy'; np.save(t,a); os.replace(t,p)
    if len(_mdt)>300: _mdt.clear()
    _mdt[k]=np.load(p); return _mdt[k]
def mdt(lon,lat,z):
    res=5 if z>=12 else 25; st=.02 if res==5 else .1; e=st*.04; sh=np.shape(lon); lon=np.ravel(lon); lat=np.ravel(lat); I=np.floor(lon/st).astype(int); J=np.floor(lat/st).astype(int); out=np.zeros(lon.size,np.float32)
    U=np.unique(np.stack([I,J],1),axis=0)
    with ThreadPoolExecutor(5) as ex: list(ex.map(lambda t:mdtsq(int(t[0]),int(t[1]),res),U))
    for i,j in U:
        m=(I==i)&(J==j); a=mdtsq(int(i),int(j),res); h,w=a.shape; u=(lon[m]-(i*st-e))/(st+2*e)*w-.5; v=((j*st+st+e)-lat[m])/(st+2*e)*h-.5
        p=np.clip(np.floor(u).astype(int),0,w-2); q=np.clip(np.floor(v).astype(int),0,h-2); f=np.clip(u-p,0,1); g=np.clip(v-q,0,1)
        out[m]=a[q,p]*(1-f)*(1-g)+a[q,p+1]*f*(1-g)+a[q+1,p]*(1-f)*g+a[q+1,p+1]*f*g
    return out.reshape(sh)
# --- ESA WorldCover 2021, 10 m land cover (CC BY 4.0), read a slice at a time from the public file, as US land cover codes ---
_wc={}
def _rng(u,a,n):
    for t in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'terrain-build/1.0','Range':f'bytes={a}-{a+n-1}'}),timeout=60).read()
        except Exception as e: err=e; time.sleep(1+2*t)
    raise err
def worldcover(lon,lat):
    import struct,zlib
    la0=int(math.floor(lat.min()/3)*3); lo0=int(math.floor(lon.min()/3)*3); nm=f"{'N' if la0>=0 else 'S'}{abs(la0):02d}{'E' if lo0>=0 else 'W'}{abs(lo0):03d}"; u=f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{nm}_Map.tif'
    if nm not in _wc:
        os.makedirs(f'{CACHE}/wc',exist_ok=True); p=f'{CACHE}/wc/{nm}.hdr'
        if not os.path.exists(p): t=f'{p}.{os.getpid()}'; open(t,'wb').write(_rng(u,0,65536)); os.replace(t,p)
        b=open(p,'rb').read(); o=struct.unpack('<I',b[4:8])[0]; o=struct.unpack('<I',b[o+2+12*struct.unpack('<H',b[o:o+2])[0]:][:4])[0]; T={}   # second directory: 18 m pixels
        for k in range(struct.unpack('<H',b[o:o+2])[0]): t,ty,c,v=struct.unpack('<HHII',b[o+2+12*k:o+14+12*k]); T[t]=(c,v&65535 if ty==3 and c==1 else v)
        rd=lambda t:struct.unpack(f'<{T[t][0]}I',b[T[t][1]:T[t][1]+4*T[t][0]]); _wc[nm]=(T[256][1],rd(324),rd(325))
    W,off,cnt=_wc[nm]; x=((lon-lo0)/3*W).astype(int).clip(0,W-1); y=((la0+3-lat)/3*W).astype(int).clip(0,W-1); N=-(-W//1024); q=(y//1024)*N+x//1024; out=np.zeros(lon.shape,np.uint8)
    for k in np.unique(q):
        p=f'{CACHE}/wc/{nm}_{k}.npy'
        if not os.path.exists(p): t=f'{p}.{os.getpid()}.npy'; np.save(t,np.frombuffer(zlib.decompress(_rng(u,off[k],cnt[k])),np.uint8).reshape(1024,1024)); os.replace(t,p)
        a=np.load(p); m=q==k; out[m]=a[y[m]%1024,x[m]%1024]
    M=np.full(256,52,np.uint8); 
    for a,b in {0:11,10:43,20:52,30:71,40:82,50:22,60:31,70:12,80:11,90:95,95:90,100:71}.items(): M[a]=b
    return M[out]
