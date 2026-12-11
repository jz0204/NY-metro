"""Extract the public subway route corridors, stop platforms, and above-ground scenery.

Run from the project root with osmium, numpy, scipy, shapely installed.
Input © OpenStreetMap contributors, ODbL 1.0, New York City extract via BBBike.
"""
from pathlib import Path
from collections import Counter, defaultdict
import json, gzip, math, subprocess, re, os
import osmium

directory=Path('.cache')
directory.mkdir(exist_ok=True)
src=directory/'NewYork.osm.pbf'
if not src.exists():
    subprocess.run(['curl','-fsSL','--retry','3','https://download.bbbike.org/osm/bbbike/NewYork/NewYork.osm.pbf','-o',src],check=True)

def project(lon,lat):
    return [round(((lon+180)/360*4096-1206)*4096,2), round(((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*2048-1539)*4096,2)]

def read_osm():
    routes=[]
    ways,nodes,platforms={},{},{}
    ids=set()
    stops=set()
    groups=osmium.FileProcessor(src,osmium.osm.RELATION).with_filter(osmium.filter.TagFilter(('route','subway')))
    for r in groups:
        key=r.tags.get('ref','')
        if not re.match(r'^([1-7ACDEBFJLMNQRGSWZ]|SIR|<[67F]>)$',key):continue
        key=key[1]+'X' if key.startswith('<') else 'SI' if key=='SIR' else key
        line=dict(id=r.id,key=key,name=r.tags.get('name'),ways=[],stops=[])
        for m in r.members:
            if m.type=='n' and m.role.startswith('stop'):
                line['stops'].append([m.ref,None])
                stops.add(m.ref)
            if m.type!='w': continue
            ids.add(m.ref)
            if m.role.startswith('platform'):
                if line['stops']:line['stops'][-1][1]=m.ref
            else:line['ways'].append(m.ref)
        routes.append(line)
    processor=osmium.FileProcessor(src).with_locations('flex_mem').with_filter(osmium.filter.KeyFilter('railway','public_transport','network'))
    for el in processor:
        if el.is_node():
            if el.id in stops:nodes[el.id]=[project(el.location.lon,el.location.lat),dict(el.tags)]
        elif el.is_way():
            tags=dict(el.tags)
            use=el.id in ids
            if not use and tags.get('railway')!='subway':continue
            if not use and tags.get('service') in {'yard','siding','spur'}:continue
            points=[project(n.lon,n.lat) for n in el.nodes if n.location.valid()]
            if len(points)<2:continue
            if tags.get('railway')=='platform' or tags.get('public_transport')=='platform':
                platforms[el.id]=[points,tags]
            else:
                ways[el.id]=[points,tags,[el.nodes[0].ref,el.nodes[-1].ref]]
    print('route relations, rail ways, platforms, stopping positions:',len(routes),len(ways),len(platforms),len(nodes))
    print('missing ways, nodes',len(ids-set(ways)-set(platforms)),len(stops-set(nodes)))
    return routes,ways,nodes,platforms

def private_cache():
    cache=directory/'osm-tracks.json.gz'
    if not cache.exists():
        r=read_osm()
        cache.write_bytes(gzip.compress(json.dumps(r,ensure_ascii=False).encode(),compresslevel=3))
    routes,*db=json.loads(gzip.decompress(cache.read_bytes()))
    return [routes]+[{int(i):v for i,v in obj.items()} for obj in db]

if __name__=='__main__': private_cache()
