"""Things a road sign names, placed along each route: creeks and county lines the road really crosses, mapped city limits, viewpoints and rest areas.
usage: build_signs.py <folder with OpenStreetMap extracts> -> data/signs.json   (c) OpenStreetMap contributors, ODbL"""
import base64,json,sys,zlib,os,re; import numpy as np; sys.path.insert(0,os.path.dirname(__file__)); from geo import fwd
S=sys.argv[1]; SRC={'i70':(['i70a','i70b','i70c','i70d'],'data/route.json'),**{r:([r],f'data/{r}/route.json') for r in ('mcclure','independence','pikes','berthoud','kebler')},'loveland':(['i70a'],'data/loveland/route.json'),**{r:([r],f'data/{r}/route.json') for r in ('pa6','keys','ronda')}}   # the last three each need GEO=<name>, one at a time
co=json.load(open(f'{S}/county.json')); out={}; ONLY=sys.argv[2:]   # name roads after the folder to redo just those
if os.environ.get('GEO'): co=[]
if ONLY: out=json.load(open('data/signs.json')); SRC={k:v for k,v in SRC.items() if k in ONLY}
def dec(b,t): return np.frombuffer(zlib.decompress(base64.b64decode(b)),t).astype(float)
def near(P,q): d=np.hypot(P[:,0]-q[0],P[:,1]-q[1]); i=int(d.argmin()); return i,float(d[i])
def cross(P,W):
    """stations where the polyline W crosses the road P"""
    r=[]; lo,hi=P.min(0)-50,P.max(0)+50
    for a,b in zip(W[:-1],W[1:]):
        if max(a[0],b[0])<lo[0] or min(a[0],b[0])>hi[0] or max(a[1],b[1])<lo[1] or min(a[1],b[1])>hi[1]: continue
        A=P[:-1]; D=P[1:]-A; e=b-a; den=D[:,0]*e[1]-D[:,1]*e[0]; den[den==0]=1e-9; w=a-A; t=(w[:,0]*e[1]-w[:,1]*e[0])/den; u=(w[:,0]*D[:,1]-w[:,1]*D[:,0])/den
        r+=[int(i) for i in np.nonzero((t>=0)&(t<1)&(u>=0)&(u<1))[0]]
    return r
for k,(fs,rp) in SRC.items():
    R=json.load(open(rp)); w=R['wb']; P=np.c_[np.cumsum(dec(w['x'],'<i4'))*.01,np.cumsum(dec(w['y'],'<i4'))*.01]; n=len(P); o={'creek':[],'county':[],'city':[],'view':[],'rest':[]}
    E={e['id']:e for f in fs for e in json.load(open(f'{S}/{f}.json'))}.values()
    for e in E:
        t=e.get('tags',{}); g=e.get('geometry')
        if k=='keys' and re.match('Intracoastal|Atlantic Intra|Saddle Bunch|Salt Run|Marvin',t.get('name','')): continue   # chart names nobody posts beside US 1
        if g and 'waterway' in t:
            W=np.c_[fwd([p['lon'] for p in g],[p['lat'] for p in g])]
            for i in cross(P,W): o['creek'].append([i*10,t['name'],t['waterway']=='river']) if t.get('name') else None
            continue
        c=e if 'lat' in e else e.get('center'); 
        if not c: continue
        i,d=near(P,np.array(fwd([c['lon']],[c['lat']])).ravel()); sg=t.get('traffic_sign','')
        if d<70 and 'city_limit' in sg and t.get('name'): o['city'].append([i*10,re.sub(r'^(City|Town) of ','',t['name']),(re.findall(r'\d{4,5}',t.get('inscription','')+t.get('description','')+t.get('ele','')) or [''])[0]])
        if d<90 and t.get('tourism')=='viewpoint': o['view'].append([i*10,t.get('name','')])
        if d<260 and t.get('highway')=='rest_area': o['rest'].append([i*10,t.get('name','')])
    for r in co:
        for m in r['members']:
            if m['type']!='way' or not m.get('geometry'): continue
            g=[p for p in m['geometry'] if p]
            if len(g)<2: continue
            for i in cross(P,np.c_[fwd([p['lon'] for p in g],[p['lat'] for p in g])]):
                # which county is on the far side? the one whose border is crossed once more further on or that holds the end
                o['county'].append([i*10,r['tags']['name']])
    # a road that wanders along a border or creek crosses it over and over: keep one sign per name per 6 km
    for key,gap in (('creek',6000),('city',3000),('view',400),('rest',2000)):
        L=[]
        for q in sorted(o[key]):
            if q[0]<250 or q[0]>n*10-150: continue
            if any(v[1]==q[1] and abs(v[0]-q[0])<gap for v in L if key!='view') or (key=='view' and L and q[0]-L[-1][0]<gap): continue
            L.append(q)
        o[key]=L
    out[k]=o; print(k,n,{a:len(b) for a,b in o.items()}); print('   county',sorted(o['county'])); print('   city',o['city'],'rest',o['rest'],'view',len(o['view'])); print('   creek',[(a,b,'R' if c else '') for a,b,c in o['creek']][:70])
# signs that OpenStreetMap maps one by one. Those with a facing are kept only when they face westbound drivers.
def heading(P,i): a,b=P[max(0,i-2)],P[min(len(P)-1,i+2)]; return np.degrees(np.arctan2(b[0]-a[0],b[1]-a[1]))%360
def mapped(out,S):
    for k,(fs,rp) in SRC.items():
        w=json.load(open(rp))['wb']; P=np.c_[np.cumsum(dec(w['x'],'<i4'))*.01,np.cumsum(dec(w['y'],'<i4'))*.01]; L=[]
        for f in fs:
            for e in json.load(open(f'{S}/{f}.json')):
                t=e.get('tags',{}); s=t.get('traffic_sign',''); 
                if not s or 'lat' not in e: continue
                i,d=near(P,np.array(fwd([e['lon']],[e['lat']])).ravel()); q=t.get('direction','')
                if d>32 or i<15 or i>len(P)-15: continue
                face=float(q) if re.fullmatch(r'[\d.]+',q) else None
                if face is None or abs((face-heading(P,i)-180+540)%360-180)>75:
                    if 'variable_message' not in s: continue
                v=re.findall(r'\d+',t.get('maxspeed','')); m=re.findall(r'\d+',t.get('minspeed',''))
                if 'variable_message' in s: L.append([i*10,'vms'])
                elif s=='minspeed:leftlane': L.append([i*10,'minleft',55])
                elif len(v)==1: L.append([i*10,'speed',round(int(v[0])/1.609344) if k=='ronda' else int(v[0]),int(m[0]) if m else 0])
                elif m: L.append([i*10,'min',int(m[0])])
        # the median carries a twin of many signs
        o=[]; [o.append(q) for q in sorted(L) if not any(z[1]==q[1] and q[0]-z[0]<120 for z in o)]
        if k=='i70': o.append([537660,'noserv'])
        out[k]['post']=sorted(o); print(k,len(o),o)
mapped(out,S)
json.dump(out,open('data/signs.json','w'),separators=(',',':'),ensure_ascii=False)
