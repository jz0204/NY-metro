"""Build a compact set of geolocated facades alongside outdoor subway corridors."""
from osm import *
import numpy as np
from scipy.spatial import cKDTree
import shapely as shp
from math import floor
import re

out=Path('public/corridors.gz')
routes,ways,nodes,platforms=private_cache()
meters=1.81
track=[]
for pts,tag,*_ in ways.values():
    if tag.get('operator','') not in ('New York City Transit Authority','Staten Island Rapid Transit Operating Authority'):continue
    if tag.get('tunnel')=='yes' or tag.get('location')=='underground':continue
    line=shp.LineString(pts)
    track.extend(shp.get_coordinates(shp.line_interpolate_point(line,np.arange(0,line.length,6))))
tree=cKDTree(track)
lookup=set()
for x,y in track:
    for i in range(-3,4):
        for j in range(-3,4):lookup.add((floor(x/32)+i,floor(y/32)+j))

def numeric(s):
    if not s:return
    m=re.match(r'^\s*([0-9.]+)',s)
    if not m:return
    try:return float(m[1])*(.3048 if 'ft' in s or "'" in s else 1)
    except ValueError:return

def facade(t,code):
    key=t.get('building')
    h=numeric(t.get('height'))
    level=numeric(t.get('building:levels'))
    if h is None:
        if level:h=3.13*level+.65
        elif key in ['garage','shed','garages','hut','roof','service','greenhouse']:h=3.2
        elif key in ['house','residential','detached','terrace','semidetached_house']:h=7.2
        elif key in ['commercial','apartments','retail','industrial','office']:h=13.7
        else:h=8.9
    skin=0 if key in ['house','detached','terrace'] else 1 if h<13 else 2 if key=='office' else code%4
    return round(min(390,h),1),skin

# Filter non-rail neighbourhoods in cosine-projected grid space first. Keep
# only the building footprints a traveller could see along an outdoor route.
build=[]
f=osmium.FileProcessor(src).with_locations('flex_mem').with_filter(osmium.filter.KeyFilter('building')).with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
sources=0
for w in f:
    if len(w.nodes)<4 or not w.nodes[0].location.valid():continue
    first=w.nodes[0]
    x,y=project(first.lon,first.lat)
    if (floor(x/32),floor(y/32)) not in lookup:continue
    if w.tags.get('building') in {'no','construction'}:continue
    outline=[project(n.lon,n.lat) for n in w.nodes if n.location.valid()]
    if len(outline)<4:continue
    sources+=1
    build.append((facade(w.tags,w.id),outline))
print('Candidate buildings',sources,'track points',len(track),flush=True)
tiles=defaultdict(list)
count=tall=facades=0
for idx in range(0,len(build),2048):
    part=build[idx:idx+2048]
    poly=shp.simplify([shp.Polygon(p) for _,p in part],.48,preserve_topology=False)
    good=np.nonzero(shp.area(poly)>6.7)[0]
    poly=poly[good]
    centers=shp.get_coordinates(shp.centroid(poly))
    dist,near=tree.query(centers)
    edges=shp.distance(poly,shp.points(tree.data[near]))
    for j,pt in enumerate(centers):
        h,t=part[good[j]][0]
        if dist[j]*meters>min(335,99+max(0,h-10)*3) or edges[j]*meters<6.8:continue
        g=poly[j]
        if g.geom_type!='Polygon':continue
        path=np.asarray(g.exterior.coords)[:-1]
        if len(path)<3:continue
        x,y=pt
        # Footprints quantized to 18 cm, typically finer than the source survey.
        coord=np.rint(path*10).astype(np.int32)
        values=np.diff(coord,axis=0,prepend=np.zeros((1,2),np.int32)).ravel().tolist()
        tiles[str(floor(x/128))+','+str(floor(y/128))].append([h,t,*values])
        facades+=len(path)
        count+=1
        if h>50:tall+=1
out.write_bytes(gzip.compress(json.dumps(tiles,separators=(',',':')).encode(),mtime=0))
print('Buildings',count,'above 50m',tall,'facades',facades,'tiles',len(tiles),'size',out.stat().st_size)
