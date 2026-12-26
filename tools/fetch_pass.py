"""Real road, guardrails and buildings for one mountain pass from OpenStreetMap (ODbL). usage: fetch_pass.py NAME DIR
Writes ways.json, out.json and back.json (centreline each way), rail.json, bld.json."""
import json,urllib.request,urllib.parse,time,math,heapq,sys,os
nm,S=sys.argv[1:3]; C=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'passes.json')))[nm]; os.makedirs(S,exist_ok=True)
def op(q):
    for t in range(60):
        u=('https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter')[t%3==2]
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'terrain-build/1.0'}),timeout=110))['elements']
        except Exception as e: err=e; time.sleep(min(45,5*(t+1)))
    raise SystemExit(f'{nm}: overpass failed {err}')
if not os.path.exists(S+'/ways.json'): json.dump(op('[out:json][timeout:100];way%s(%s);out tags geom qt;'%(C['ways'],','.join(map(str,C['bbox'])))),open(S+'/ways.json','w'))
W=[w for w in json.load(open(S+'/ways.json')) if w.get('geometry')]; B={w['id']:w for w in W}; kx=111100*math.cos(math.radians(C['a'][0]))
D=lambda a,b:math.hypot((a[0]-b[0])*111100,(a[1]-b[1])*kx); key=lambda p:(round(p['lat'],7),round(p['lon'],7)); adj={}
for w in W:
    g=[key(p) for p in w['geometry']]; o=w['tags'].get('oneway')
    for a,b in zip(g,g[1:]):
        if o!='-1': adj.setdefault(a,[]).append((b,D(a,b),w['id']))
        if o not in('yes','1','true'): adj.setdefault(b,[]).append((a,D(a,b),w['id']))
ends=set(adj)|{b for v in adj.values() for b,_,_ in v}; cell={}
for n in ends: cell.setdefault((int(n[0]*1000),int(n[1]*1000)),[]).append(n)
near=lambda p:min(adj,key=lambda n:D(n,p))
def dij(s,t,jump=60):
    d={s:0};pv={};h=[(0,s)]
    while h:
        c,u=heapq.heappop(h)
        if c>d[u]: continue
        if u==t: break
        nb=list(adj.get(u,[]))
        for i in(-1,0,1):
            for j in(-1,0,1):
                for v in cell.get((int(u[0]*1000)+i,int(u[1]*1000)+j),[]):
                    q=D(u,v)
                    if 0<q<jump: nb.append((v,q*8+60,None))
        for v,l,w in nb:
            if c+l<d.get(v,1e18): d[v]=c+l;pv[v]=(u,w);heapq.heappush(h,(c+l,v))
    if t not in d: raise SystemExit(f'{nm}: no path')
    o=[];u=t
    while u!=s: p,w=pv[u];o.append((u,w));u=p
    return [(s,None)]+o[::-1]
for f,s,t in(('out',C['a'],C['z']),('back',C['z'],C['a'])):
    p=dij(near(s),near(t)); L=sum(D(a,b) for (a,_),(b,_) in zip(p,p[1:])); j=[round(D(a,b)) for (a,_),(b,w) in zip(p,p[1:]) if w is None]; json.dump([[a[0],a[1],w] for a,w in p],open(f'{S}/{f}.json','w'))
    print(nm,f,round(L/1609.344,2),'mi',len(p),'points, gaps jumped (m)',j)
pts=[(q[0],q[1]) for q in json.load(open(S+'/out.json'))][::3]; k=max(1,len(pts)//3+1)
for f,sel,r in(('rail','way["barrier"~"guard_rail|wall|jersey_barrier|cable_barrier"]',30),('bld','way["building"]',300)):
    if os.path.exists(f'{S}/{f}.json'): continue
    e={}
    k=min(k,90)   # small pieces: the server gives up on long roads through towns
    for i in range(0,len(pts),k): e.update({x['id']:x for x in op('[out:json][timeout:100];%s(around:%d,%s);out tags geom;'%(sel,r,','.join(f'{a},{b}' for a,b in pts[i:i+k+1])))})
    json.dump(list(e.values()),open(f'{S}/{f}.json','w')); print(nm,f,len(e))
from collections import Counter
print(nm,Counter((w['tags'].get('lanes'),w['tags'].get('maxspeed'),w['tags'].get('surface'),w['tags'].get('oneway'),w['tags'].get('width')) for w in W).most_common(9))
