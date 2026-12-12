"""Match OSM station references and platform stair landings to the track survey.
Street labels are computed from nearby named roads, not MTA exit descriptions.
"""

from collections import defaultdict
from pathlib import Path
import gzip
import json
import math
import re

import shapely as sh
from infrastructure import project, cache


def read_access():
    file = cache/'access-survey.gz'
    if file.exists():
        return json.load(gzip.open(file))
    import osmium
    stations, entrances, lifts, roads, stairs, paths = [], [], [], [], {}, []
    classes = {'motorway','trunk','primary','secondary','tertiary','residential',
               'unclassified','living_street','pedestrian'}
    reader = osmium.FileProcessor(str(cache/'NewYork.osm.pbf')).with_locations('flex_mem').with_filter(
        osmium.filter.KeyFilter('highway','railway','indoor','conveying','station','footway'))
    for e in reader:
        h, r = e.tags.get('highway',''), e.tags.get('railway','')
        if e.is_node() and (r in ('station','subway_entrance') or h == 'elevator'):
            if r == 'station' and e.tags.get('station') != 'subway':
                continue
            point = project(e.location.lon, e.location.lat)
            (lifts if h == 'elevator' else entrances if r == 'subway_entrance' else stations).append([point,dict(e.tags)])
        if e.is_way():
            steps = h in ('steps','elevator') or 'conveying' in e.tags
            road = h in classes and 'name' in e.tags
            inside = h == 'footway' and ('level' in e.tags or 'indoor' in e.tags)
            if not (steps or road or inside):
                continue
            nodes = [project(n.lon,n.lat) for n in e.nodes if n.location.valid()]
            if len(nodes)<2:
                continue
            if steps:
                stairs[e.id] = [nodes,dict(e.tags)]
            elif road:
                roads.append([nodes,e.tags['name'],h])
            else:
                paths.append([nodes,dict(e.tags)])
    survey = [stations,entrances,lifts,roads,stairs,paths]
    with gzip.open(file,'wt') as f:
        json.dump(survey,f)
    return survey


def station_records(points,stops):
    lookup = {r['station_id']:r['gtfs_stop_id'] for r in json.loads((cache/'stations.json').read_text())}
    out = {}
    for (x,y),t in points:
        ref = t.get('railway:ref')
        sid = lookup.get(ref,ref)
        if sid not in stops or math.dist((x,y),stops[sid][1:3])>100:
            continue
        dates = re.findall(r'\b(18\d\d|19\d\d|20[012]\d)\b', t.get('start_date',''))
        out[sid]=[int(dates[0]) if dates else None,t.get('level')]
    return out


def find_stairs(steps,platforms):
    # Keep only ways crossing a platform at the corresponding vertical level.
    # The endpoint touching the platform determines the longitudinal anchor.
    items = list(steps.values())
    tree = sh.STRtree([sh.LineString(line) for line,_ in items])
    out = defaultdict(list)
    levels = {}
    for key,(outline,tags) in platforms.items():
        level = tags.get('level')
        if not level or len(outline)<3:
            continue
        levels[key]=level
        polygon = sh.Polygon(outline)
        for i in tree.query(polygon,predicate='dwithin',distance=.55):
            line,t = items[i]
            levels_on_way = t.get('level','').split(';')
            if level not in levels_on_way or len(levels_on_way)<2:
                continue
            if len(line)<2 or t.get('access') in ('no','private'):
                continue
            # OSM incline gives the slope in the direction of the way.
            ends=[line[0],line[-1]]
            if t.get('incline') in ('up','down'):
                try:
                    upper=max(float(z.replace(',','.')) for z in levels_on_way)
                    high = float(level.replace(',','.'))==upper
                    pick = ends[int(high==(t['incline']=='up'))]
                except ValueError:
                    continue
            else:
                pick=min(ends,key=lambda q:polygon.distance(sh.Point(q)))
            if polygon.distance(sh.Point(pick))>1.1:
                continue
            out[key].append([*pick,int(t.get('conveying','no')!='no')])
    return dict(out),levels


words = {'North':'N','East':'E','South':'S','West':'W','Street':'St','Avenue':'Av','Road':'Rd',
         'Boulevard':'Blvd','Place':'Pl','Expressway':'Expy','Parkway':'Pkwy','Drive':'Dr',
         'Highway':'Hwy','Lane':'Ln','Terrace':'Ter','Court':'Ct','Square':'Sq'}
def compact(name):
    # Keep e.g. "Avenue A" and "West End Ave" recognizable.
    name = re.sub(r'(\d+)(?:th|st|nd|rd)\b',r'\1',name)
    parts = name.split()
    if len(parts)>1:
        parts[-1] = words.get(parts[-1],parts[-1])
        if len(parts)>2 and parts[1].isdigit():
            parts[0]=words.get(parts[0],parts[0])
    return ' '.join(parts)


def name_exits(exits,roads):
    names = [(points,name) for points,name,h in roads if h not in ('motorway','trunk')]
    curves = [sh.LineString(points) for points,_ in names]
    tree=sh.STRtree(curves)
    for exit in exits:
        q = sh.Point(exit[:2])
        candidates = {}
        for idx in tree.query(q,predicate='dwithin',distance=32):
            line=curves[idx]
            name=compact(names[idx][1])
            offset=line.project(q)
            a,b=line.interpolate(max(0,offset-2)),line.interpolate(offset+2)
            direction=math.atan2(b.y-a.y,b.x-a.x)
            dist=line.distance(q)*1.81
            if name not in candidates or dist<candidates[name][0]:
                candidates[name]=(dist,name,direction)
        choices=sorted(candidates.values())
        label=''
        if choices:
            _,first,heading=choices[0]
            second=next((name for d,name,a in choices[1:] if abs(math.sin(a-heading))>.62 and d<48),None)
            label=first+' & '+second if second else first
        exit[5:]=[label]


def compile_survey():
    out=Path('public/survey.gz')
    data=json.load(gzip.open(out))
    stations,_,_,roads,stairs,_=read_access()
    platforms=json.load(gzip.open(cache/'osm-tracks.json.gz'))[-1]
    stops=json.load(gzip.open('public/network.gz'))['stops']
    data['stations']=station_records(stations,stops)
    data['stairs'],data['levels']=find_stairs(stairs,platforms)
    name_exits(data['entrances'],roads)
    print('Stations',len(data['stations']),'platforms',len(data['levels']),'stairs',
          len(data['stairs']),sum(map(len,data['stairs'].values())),'exit labels',sum(bool(z[5]) for z in data['entrances']))
    out.write_bytes(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    print(out,out.stat().st_size)

if __name__=='__main__':
    compile_survey()
