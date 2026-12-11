"""Compile the official MTA base timetable, stop IDs and route geometry for the browser."""
import csv, gzip, io, json, math, subprocess, zipfile
from collections import defaultdict
from pathlib import Path

archive = Path('.cache/subway.zip')
archive.parent.mkdir(exist_ok=True)
if not archive.exists():
    subprocess.run(['curl','-fsSL','--retry','3','https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip','-o',archive],check=True)
data = zipfile.ZipFile(archive)
def rows(name):
    return csv.DictReader(io.TextIOWrapper(data.open(name+'.txt'),encoding='utf-8-sig'))

def project(lng,lat):
    return [round(((float(lng)+180)/360*4096-1206)*4096,1),
            round(((1-math.asinh(math.tan(math.radians(float(lat))))/math.pi)*2048-1539)*4096,1)]

def clock(t):
    h,m,s=map(int,t.split(':'))
    return h*3600+m*60+s

routes={r['route_id']:r['route_long_name'] for r in rows('routes')}
stops={s['stop_id']:[s['stop_name'],*project(s['stop_lon'],s['stop_lat'])] for s in rows('stops') if s['location_type']=='1'}
metadata=Path('.cache/stations.json')
if not metadata.exists():
    subprocess.run(['curl','-fsSL','--retry','3','https://data.ny.gov/resource/39hk-dx4f.json','-o',metadata],check=True)
structures={s['gtfs_stop_id']:s['structure'] for s in json.loads(metadata.read_text())}
for key,stop in stops.items(): stop.append(structures.get(key,'Subway'))
shapes=defaultdict(list)
for r in rows('shapes'):
    shapes[r['shape_id']].append(project(r['shape_pt_lon'],r['shape_pt_lat']))
trips={r['trip_id']:r for r in rows('trips')}
stop_times=defaultdict(list)
for r in rows('stop_times'):
    stop_times[r['trip_id']].append((r['stop_id'][:-1], clock(r['arrival_time']), clock(r['departure_time'])))
patterns=[]
pattern_ids={}
offsets=[]
offset_ids={}
schedule=defaultdict(list)
def indices(shape,ids):
    path=shapes[shape]
    out=[]
    for i,station in enumerate(ids):
        pt=stops[station][1:3]
        start=out[-1]+1 if out else 0
        pos=min(range(start,len(path)-len(ids)+1+i),key=lambda j:math.dist(path[j],pt))
        # Several published stops lie between shape vertices, and the
        # Second Avenue terminal is beyond its last reference vertex.
        if math.dist(path[pos],pt)>5:
            if pos==0 or pos==len(path)-1:
                path[pos]=pt
            else:
                def extra(j):
                    return math.dist(path[j-1],pt)+math.dist(pt,path[j])-math.dist(path[j-1],path[j])
                pos=min((pos,pos+1),key=extra)
                path.insert(pos,pt)
        out.append(pos)
    return out

for key,t in trips.items():
    seq=stop_times[key]
    ids=tuple(s[0] for s in seq)
    shape=t['shape_id']
    k=(t['route_id'],shape,ids)
    if k not in pattern_ids:
        pattern_ids[k]=len(patterns)
        patterns.append(dict(line=t['route_id'],shape=shape,direction='NS'[int(t['direction_id'])],stops=ids,
                             indices=indices(shape,ids),count=0))
    patterns[pattern_ids[k]]['count']+=1
    start=seq[0][1]
    times=tuple(n-start for _,a,d in seq for n in (a,d))
    if times not in offset_ids:
        offset_ids[times]=len(offsets)
        offsets.append(times)
    schedule[t['service_id']].append([start,pattern_ids[k],offset_ids[times]])
for day in schedule: schedule[day].sort()
exceptions={r['date']:r['service_id'] for r in rows('calendar_dates') if r['exception_type']=='1'}
network=dict(stops=stops,routes=routes,shapes=shapes,patterns=patterns,offsets=offsets,schedule=schedule,
             exceptions=exceptions,info=next(rows('feed_info')))
print('stations:',len(stops),'trips:',len(trips),'shapes:',len(shapes),'patterns:',len(patterns),'time sets:',len(offsets))
print('unserved:',set(stops)-set(s for p in patterns for s in p['stops']))
Path('public/network.gz').write_bytes(gzip.compress(json.dumps(network,separators=(',',':')).encode(),mtime=0))
