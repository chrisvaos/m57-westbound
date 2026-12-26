"""What the signs along a road name: creeks and channels, mapped signs, viewpoints, rest areas and towns, from OpenStreetMap (ODbL).
usage: fetch_signs.py NAME FOLDER -> FOLDER/NAME.json"""
import json,urllib.request,urllib.parse,time,sys,os
nm,S=sys.argv[1:3]; C=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'passes.json')))[nm]; b=','.join(map(str,C['bbox']))
q=f'''[out:json][timeout:100];(way["waterway"~"river|stream|canal|tidal_channel"]["name"]({b});node["traffic_sign"]({b});nwr["tourism"="viewpoint"]({b});nwr["highway"="rest_area"]({b});node["place"~"city|town|village|hamlet|locality|island|suburb|neighbourhood"]["name"]({b});node["natural"~"saddle|mountain_pass|strait"]["name"]({b});node["mountain_pass"]["name"]({b}););out tags center geom;'''
for t in range(60):
    u=('https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter')[t%3==2]
    try: E=json.load(urllib.request.urlopen(urllib.request.Request(u,data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'terrain-build/1.0'}),timeout=120))['elements']; break
    except Exception as e: err=e; time.sleep(min(45,8*(t+1)))
else: raise SystemExit(f'{nm}: {err}')
json.dump(E,open(f'{S}/{nm}.json','w'),ensure_ascii=False); print(nm,len(E))
