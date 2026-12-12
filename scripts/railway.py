"""Match the MTA's stop-to-stop service patterns to OSM's directional tracks."""
from osm import directory, private_cache
from landmarks import sidings
from pathlib import Path
from collections import defaultdict, Counter
import numpy as np, shapely as shp, gzip, json, math
from shapely import LineString, Polygon, Point, STRtree
from scipy.spatial import cKDTree

routes,ways,nodes,platforms=private_cache()
network=json.load(gzip.open('public/network.gz'))
mta={x['gtfs_stop_id']:x for x in json.loads((directory/'stations.json').read_text())}
stops={k:np.array(v[1:3])*1.81 for k,v in network['stops'].items()}

# The Flushing-bound local from east of 74 St to 111 St shares the
# Roosevelt Av viaduct with track 1, the express and the yard leads.
# Its OSM way uses a different layer number along that entire span.
# Normalize the shared deck only. The flyover at 111 St stays on layer 3.
def deck(key):
    level=int((ways[key][1].get('layer') or '0').split(';')[0])
    return 2 if key==813466508 and level==1 else level

def orient(r):
    order=r['ways']
    path=[]
    spans=[]
    for i,key in enumerate(order):
        points,tags,ends=ways[key]
        reverse=(ends[0] in ways[order[i+1]][2]) if not i else ends[0]!=last
        first,last=ends[::-1] if reverse else ends
        seq=points[::-1] if reverse else points
        if path:
            assert path[-1]==seq[0]
            seq=seq[1:]
        path.extend(seq)
        level=deck(key)
        sky=tags.get('tunnel')!='yes' and tags.get('location')!='underground'
        spans.append([len(path)-1,level,sky,key])
    P=np.array(path)*1.81
    line=LineString(P)
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]
    valid=[(n,p) for n,p in r['stops'] if n in nodes]
    pts=np.array([nodes[n][0] for n,p in valid])*1.81
    # OSM stop nodes normally mark the cab end. GTFS points describe
    # the platform centre, so match like to like.
    for i,(n,q) in enumerate(valid):
        if q in platforms:
            outline=platforms[q][0]
            mid=LineString(np.array(outline)*1.81).centroid
            if np.linalg.norm(pts[i]-mid.coords[0])<225:pts[i]=mid.coords[0]
    ds=shp.line_locate_point(line,shp.points(pts))
    r.update(line=line,xy=pts,ds=ds,positions=valid,spans=spans,at=d,points=P)
for r in routes:orient(r)
# Service tracks are needed for cross sections but must not become
# passenger route candidates, change stop distances or enter the timetable.
for key,entry in sidings():ways.setdefault(key,entry)
railkeys=[k for k,(_,t,_) in ways.items() if t.get('operator','') in ('New York City Transit Authority','Staten Island Rapid Transit Operating Authority')]
rails=[LineString(np.array(ways[k][0])*1.81) for k in railkeys]
levels=np.array([deck(k) for k in railkeys])
tree=STRtree(rails)
def tangent(line,d):
    a=np.array(line.interpolate(max(0,d-7)).coords[0])
    b=np.array(line.interpolate(min(line.length,d+7)).coords[0])
    t=(b-a)/max(.001,np.linalg.norm(b-a))
    return t,np.array([-t[1],t[0]])
def platform(r,i):
    d=r['ds'][i];g=r['line']
    node,way=r['positions'][i]
    P=np.array(g.interpolate(d).coords[0])
    t,v=tangent(g,d)
    fmt=nodes[node][1]
    side=-1 if fmt.get('side')=='left' else 1
    W=5.2;L=0;offset=0
    if way in platforms:
        poly,tags=platforms[way]
        a=np.array(poly)*1.81
        x=(a-P)@v
        if abs(np.median(x))>.55:side=-1 if np.median(x)<0 else 1
        if len(a)>=3:
            q=Polygon(a).buffer(0)
            L=round(np.ptp((a-P)@t),1)
            if q.area>50:
                W=float(q.area/max(L,1))
                for s in [0.,25.,-25.,48.,-48.]:
                    origin=P+t*s
                    cut=LineString([origin-v*22,origin+v*22]).intersection(q)
                    if cut.length<2.3:continue
                    mid=cut.centroid
                    side=-1 if (np.array(mid.coords[0])-P)@v<0 else 1
                    W=cut.length;break
                offset=np.median(x)
    return [side,round(np.clip(W,3.8,10.5),1),round(L,1),way]

def family(k):return 'S' if k in {'H','GS','FS'} else k.rstrip('X')

def pair(p,j):
    start,end=p['stops'][j:j+2]
    a,b=stops[start],stops[end]
    shape=network['shapes'][p['shape']]
    segment=np.array(shape[p['indices'][j]:p['indices'][j+1]+1])*1.81
    expected=LineString(segment)
    length=expected.length
    # These two GTFS shapes repeat a connector and reverse immediately.
    # Match on the direct track between the same two station platforms.
    if p['line']=='N' and {start,end}=={'R22','R23'}:
        length=math.dist(a,b)
    def score(route,cross):
        i0,i1=hits[route['id']].get(start),hits[route['id']].get(end)
        if not i0 or not i1:return
        i,u=i0;k,w=i1
        if k<=i:return
        ds=route['ds']
        diff=abs((ds[k]-ds[i])-length)
        if diff>max(191,.18*length) or ds[k]-ds[i]<100:return
        at=[.22,.49,.76]
        samples=shp.line_interpolate_point(route['line'],ds[i]+np.array(at)*(ds[k]-ds[i]))
        worst=max(shp.distance(samples,expected))
        if worst>max(72,length*.04):return
        if cross and worst>42:return
        cost= u+w+diff*.3+worst*1.35+(k-i-1)*.8
        if p['line']!=route['key']:
            cost+=5.5
            # A peak-direction express can start with local stops. Once
            # it begins skipping stations prefer the express relation,
            # even where a single track change would otherwise outweigh
            # the small separation between the parallel centrelines.
            if p['line'] in {'6X','7X','FX'} and k-i>1:
                cost+=155
        return cost,i,k
    options=[(c[0],ix,c[1],c[2]) for ix,r in enumerate(routes) if family(r['key'])==family(p['line']) and (c:=score(r,False))]
    if not options:
        options=[(c[0],ix,c[1],c[2]) for ix,r in enumerate(routes) if (c:=score(r,True))]
    return [tuple(q) for q in options]

hits={}
ids=list(stops)
positions=np.array(list(stops.values()))
for r in routes:
    dist,idx=cKDTree(r['xy']).query(positions)
    hits[r['id']]={s:(int(i),float(d)) for s,i,d in zip(ids,idx,dist) if d<164}
    r['platforms']=[platform(r,j) for j in range(len(r['ds']))]
matched={};misses=Counter();stats=Counter();pairs={}
for p in network['patterns']:
    # Choose a continuous alignment over the entire run. A few service
    # patterns splice segments from different shared-track relations.
    paths={-1:(0,[])}
    for j,(a,b) in enumerate(zip(p['stops'],p['stops'][1:])):
        key=(p['line'],a,b)
        if key not in pairs:pairs[key]=pair(p,j)
        options=pairs[key]
        if not options:misses[key]+=p['count']
        stats[bool(options)]+=p['count']
        next_paths={}
        for cost,ix,i,k in options:
            def penalty(item):
                prev,(total,seq)=item
                if not seq or prev==ix:return total
                other=seq[-1][2]
                h=routes[prev]
                start=routes[ix]
                gap=h['line'].interpolate(h['ds'][other]).distance(start['line'].interpolate(start['ds'][i]))
                return total+75+3*gap
            prev,(total,seq)=min(paths.items(),key=penalty)
            next_paths[ix]=(cost+penalty((prev,(total,seq))),seq+[[ix,i,k]])
        if not next_paths:
            print('no continuous track:',key)
            next_paths[-1]=(0,min(paths.values(),key=lambda x:x[0])[1]+[None])
        paths=next_paths
    segments=min(paths.values(),key=lambda x:x[0])[1]
    matched[p['shape']]=segments
print('Mapped directed station pairs',sum(bool(x) for x in pairs.values()),'/',len(pairs),'scheduled segments',stats)
print('Unmatched',misses.most_common(6))
print('Mapped platforms',len(set([r['positions'][i][1] for r in routes for i in range(len(r['positions']))])))
print('Service patterns fully mapped',sum(all(v) for v in matched.values()),'/',len(matched))
print('Changed relation between pairs:',sum(1 for seq in matched.values() for a,b in zip(seq,seq[1:]) if a and b and a[0]!=b[0]))

def corridor(r):
    # Take cross sections perpendicular to the running track at twelve
    # metre intervals. Reject neighbouring lines above and below a crossing.
    g=r['line']
    D=np.arange(0,g.length+12,12)
    xy=shp.get_coordinates(shp.line_interpolate_point(g,D))
    back=shp.get_coordinates(shp.line_interpolate_point(g,np.maximum(0,D-6)))
    fwd=shp.get_coordinates(shp.line_interpolate_point(g,D+6))
    normal=(fwd-back)[:,[1,0]]*[-1,1]
    normal/=np.maximum(.01,np.linalg.norm(normal,axis=1))[:,None]
    cuts=shp.linestrings(np.stack([xy-normal*22,xy+normal*22],axis=1))
    indices=np.minimum(len(r['spans'])-1,np.searchsorted(r['at'][np.array(r['spans'])[:,0]],D))
    spans=np.array(r['spans'])[indices]
    terrain=spans[:,2]
    a,b=tree.query(cuts,'intersects')
    ok=(levels[b]==spans[a,1])
    a,b=a[ok],b[ok]
    adjacent=shp.intersection(cuts[a],np.array(rails,dtype=object)[b])
    adj,id=shp.get_coordinates(adjacent,return_index=True)
    dx=np.einsum('ij,ij->i',adj-xy[a[id]],normal[a[id]])
    sides=[[] for _ in range(len(D))]
    for i,x in zip(a[id],dx):
        if abs(x)>3.13:sides[i].append(round(float(x),1))
    sections=[]
    last=None
    for i,(outdoor,side) in enumerate(zip(terrain,sides)):
        side.sort(key=abs)
        result=[]
        for x in side:
            if all(abs(x-y)>3.05 for y in result):result.append(x)
        section=[int(outdoor),*sorted(result[:5])]
        if section!=last:
            last=section
            sections.append([int(D[i]),*section])
    return sections

def facilities(r):
    """Store the mapped sections separately so speed changes keep their true distances."""
    segments=[]
    previous=0
    for last,layer,sky,key in r['spans']:
        tags=ways[key][1]
        speed=tags.get('maxspeed','')
        if speed:
            parts=speed.split()
            speed=round(float(parts[0])*(1 if parts[-1]=='mph' else 1/1.609344),1)
        tunnel=tags.get('tunnel:name','')
        bridge=tags.get('bridge:name','')
        if not sky:
            # The 63rd Street crossing is an immersed rectangular box.
            tube=tunnel in {
                'Steinway Tunnel','Montague Street Tunnel','Cranberry Street Tunnel',
                'Clark Street Tunnel','Joralemon Street Tunnel','Rutgers Street Tunnel',
                '14th Street Tunnel','53rd Street Tunnel','60th Street Tunnel',
                'Greenpoint Tunnel'}
            kind='tube' if tube else 'subway'
        elif bridge:kind='bridge'
        elif tags.get('cutting')=='yes':kind='cut'
        elif tags.get('embankment')=='yes':kind='embankment'
        elif tags.get('bridge')=='yes':kind='elevated'
        else:kind='surface'
        feature=[kind,tunnel or bridge or '',tags.get('railway:track_ref',''),speed or None,layer]
        if not segments or segments[-1][1:]!=feature:
            segments.append([round(float(previous),2),*feature])
        previous=r['at'][last]
    return segments

def unused_platforms():
    # A station can temporarily have no service in one direction. Keep
    # its platform on the map without creating a scheduled stop or trip.
    called=set()
    skipped=set()
    for segments in matched.values():
        for ix,start,end in segments:
            r=routes[ix]
            called.update(r['positions'][j][1] for j in (start,end))
            skipped.update((ix,j) for j in range(start+1,end))
    extra=defaultdict(list)
    for ix,j in sorted(skipped):
        r=routes[ix]
        if not r['positions'][j][1] or r['positions'][j][1] in called:continue
        matches=[(dist,id) for id,(i,dist) in hits[r['id']].items() if i==j and dist<80]
        if matches:
            extra[ix].append([j,min(matches)[1]])
    return extra

def export():
    routings=[]
    for i,r in enumerate(routes):
        sections=corridor(r)
        points=np.round(r['points']/1.81,2).tolist()
        pts=[[round(float(d),2),*p] for d,p in zip(r['ds'],r['platforms'])]
        routings.append([points,pts,sections,r['id'],facilities(r)])
    info={}
    transfers=defaultdict(set)
    for st in mta.values():
        if st['gtfs_stop_id'] in stops:transfers[st['complex_id']].update(st['daytime_routes'].split())
    for id in stops:
        st=mta[id]
        info[id]=[st['division'],st['line'],st['borough'],st['north_direction_label'],st['south_direction_label'],
                  sorted(transfers[st['complex_id']]),st['ada']]
    result=dict(alignments=routings,patterns=matched,info=info,unused=unused_platforms())
    output=Path('public/railway.gz')
    output.write_bytes(gzip.compress(json.dumps(result,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    print('Wrote',output,output.stat().st_size)
if __name__=='__main__':export()
