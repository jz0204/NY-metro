"""Compile NYCT track centerlines, survey matches, platforms, entrances and car numbers.

The first two dimensions of DOS_Track_Network have real spatial coordinates.
Z is zero in this release. M contains engineering chainage, not elevation.
Never incorporate the internal edit log, editor names or administrative fields.
"""
from pathlib import Path
from collections import defaultdict
from itertools import groupby
import gzip, json, subprocess, math, re, zipfile

import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d, median_filter

cache = Path('.cache')
cache.mkdir(exist_ok=True)
def get(name, url):
    dest = cache/name
    if not dest.exists():
        subprocess.run(['curl','-fsSL','--retry','3',url,'-o',dest],check=True)
    return dest

def rows(name,id,limit):
    return json.loads(get(name+'.json',f'https://data.ny.gov/resource/{id}.json?$limit={limit}').read_text())

def lines():
    archive=get('lrs.zip','https://data.ny.gov/download/dyuj-5if7/application%2Fx-zip-compressed')
    name=next(x.split('/')[0] for x in zipfile.ZipFile(archive).namelist() if '.gdb/' in x)
    src='/vsizip/'+str(archive.resolve())+'/'+name
    result=cache/'tracks.geojson'
    if not result.exists():
        subprocess.run(['ogr2ogr','-f','GeoJSON','-t_srs','EPSG:4326','-select','RouteId,RouteName,From_Station,To_Station,SHAPE_Length,ToDate',
                       result,src,'DOS_Track_Network'],check=True)
    return json.loads(result.read_text())['features']

def project(lon,lat):
    return (round(((float(lon)+180)/360*4096-1206)*4096,2),
            round(((1-math.asinh(math.tan(math.radians(float(lat))))/math.pi)*2048-1539)*4096,2))

def visible_lines():
    paths=[]
    for row in lines():
        pr=row['properties']
        if pr['ToDate'] or not row.get('geometry'): continue
        name=pr['RouteId']
        geometry=row['geometry']
        for section in geometry['coordinates'] if geometry['type']=='MultiLineString' else [geometry['coordinates']]:
            points=[k for k,g in groupby([project(x,y) for x,y,*z in section])]
            if len(points)>1:paths.append((name,points))
    return paths

def geometry(xy):
    v=np.diff(xy,axis=0)
    l=np.maximum(.0001,np.linalg.norm(v,axis=1))
    d=np.r_[0,np.cumsum(l)]
    return v/l[:,None],l,d
def sample(xy,d,at):
    return np.c_[np.interp(at,d,xy[:,0]),np.interp(at,d,xy[:,1])]

def calibration(paths,rail):
    # A dense neighbour index only proposes candidates. Compute perpendicular
    # distance on the actual line segment and compare direction at both ends.
    src=[]; unit=[]; lengths=[]; tracks=[]; database=[]; gids=[]
    for idx, (name,points) in enumerate(paths):
        xy=np.array(points)*1.81
        u,l,d=geometry(xy)
        if d[-1]<14 or '_' in name:continue
        for k,v in enumerate(l):
            n=math.ceil(v/3.25)
            gids.extend([len(src)]*n)
            src.append(xy[k]);unit.append(u[k]);lengths.append(v);tracks.append(idx)
            database.extend(xy[k]+u[k][None,:]*((np.arange(n)+.5)*v/n)[:,None])
    print('DOS reference samples',len(database))
    tree=cKDTree(database)
    A=np.array(src); U=np.array(unit); L=np.array(lengths)
    ids=np.array(tracks); gids=np.array(gids)
    refs={};stats=[];lock=[];corrected=0
    for points,platforms,profile,rel,guide in rail['alignments']:
        xy=np.array(points)*1.81
        _,_,d=geometry(xy)
        at=np.linspace(0,d[-1],int(d[-1]//5)+2)
        p=sample(xy,d,at)
        direction=sample(xy,d,at+7.)-sample(xy,d,at-7.)
        direction/=np.maximum(.001,np.linalg.norm(direction,axis=1))[:,None]
        _,srcIdx=tree.query(p,k=12)
        idx=gids[srcIdx]
        a=A[idx];u=U[idx]
        local=np.maximum(0,np.minimum(L[idx],np.sum((p[:,None,:]-a)*u,axis=2)))
        targets=a+u*local[:,:,None]
        delta=targets-p[:,None,:]
        dist=np.linalg.norm(delta,axis=2)
        cosine=np.abs((direction[:,None,:]*u).sum(axis=2))
        score=dist+np.minimum(15,(1-cosine)*228)
        best=np.argmin(score,axis=1)
        row=np.arange(len(p))
        distance=dist[row,best]
        bestcos=cosine[row,best]
        names=ids[idx[row,best]]
        # Accept a small correction only when a nearly parallel track is
        # within half a track spacing, away from junctions and sharp bends.
        offset=delta[row,best]
        trust=(distance<1.68)&(bestcos>.9969)
        normal=np.c_[-direction[:,1], direction[:,0]]
        planar=np.sum(offset*normal,axis=1)
        smooth=gaussian_filter1d(planar*trust,2.38)
        same=(np.roll(names,2)==names)&(np.roll(names,-2)==names)
        usable=same&trust&(np.abs(planar-smooth)<.395)
        correction=gaussian_filter1d(smooth*usable,2.24)
        strength=gaussian_filter1d(usable.astype(float),2.24)
        correction*=np.minimum(1,np.maximum(0,(strength-.35)/.53))
        selection=np.where(gaussian_filter1d(trust.astype(float),2.48)>.684,median_filter(names,size=7),-1)
        segments=[]
        for pos,n in zip(at,selection):
            if not segments or segments[-1][1]!=n:segments.append((round(pos,1),int(n)))
        # Keep the original nodes and splice points. Gate shifts at both ends
        # and cap adjustments to avoid pulling a track across to an adjacent one.
        correction*=np.minimum(1,np.minimum(at,d[-1]-at)/16.)
        shifts=sample(normal*correction[:,None]/1.81,at,d)
        xyshift=[[int(i),int(round(sx*100)),int(round(sy*100))] for i,(sx,sy) in enumerate(shifts) if abs(sx)+abs(sy)>.013]
        refs[rel]=[segments,xyshift]
        corrected+=len(xyshift)
        stats.extend(distance)
        lock.extend(strength>.55)
    print('Median offset (m)',np.round(np.percentile(stats,[50,75,90,95,99]),2),'close matches',round(100*np.mean(lock),1),'%',corrected,'adjustments')
    return refs

def map_assets(rail):
    platforms=[]
    polys=json.load(gzip.open(cache/'osm-tracks.json.gz'))[-1]
    used={str(row[-1]) for _,stops,*more in rail['alignments'] for row in stops}
    for key,(poly,props) in polys.items():
        if key not in used or len(poly)<3:continue
        if np.ptp(np.array(poly)[:,0])>275 or np.ptp(np.array(poly)[:,1])>275:continue
        platforms.append(poly)
    return platforms

def exits():
    def ids(s):return re.findall(r'[0-9A-Z]{3}',s)
    mta=rows('stations','39hk-dx4f',2000)
    complexes=defaultdict(list)
    for row in mta:complexes[row['complex_id']].append(row['gtfs_stop_id'])
    locations=[]
    for z in rows('exits','i9wp-a4ja',10000):
        if not z.get('entrance_longitude'):continue
        opt=ids(z.get('gtfs_stop_id',''))
        cid=z.get('complex_id','')
        eligible=list(dict.fromkeys(opt+complexes.get(cid,[])))
        if not eligible:continue
        enter=z.get('entry_allowed')=='YES'
        leave=z.get('exit_allowed')=='YES'
        locations.append([*project(z['entrance_longitude'],z['entrance_latitude']),z.get('entrance_type','Entrance'),eligible,int(enter)+2*int(leave)])
    return dict(complexes),locations

def roster():
    fleet=defaultdict(dict)
    for r in rows('fleet','kir5-i9xt',50000):
        if r.get('retirement_date')!='In-Service':continue
        model=r['car_class']
        if model not in {'R62','R62A','R142','R142A','R188','R211A','R211T','R179','R160','R143','R68','R68A','R46'}:continue
        num=r.get('car_number','')
        if not num.isdigit():continue
        lead=' A' in r.get('object_description','')
        fleet[model][int(num)]=1 if lead else 0
    return {k:sorted(n*2+b for n,b in d.items()) for k,d in fleet.items()}

def export():
    rail=json.load(gzip.open('public/railway.gz'))
    survey=visible_lines()
    match=calibration(survey,rail)
    platforms=map_assets(rail)
    groups,locations=exits()
    inventory=roster()
    payload=dict(tracks=survey,corrections=match,platforms=platforms,complexes=groups,entrances=locations,inventory=inventory)
    out=Path('public/survey.gz')
    out.write_bytes(gzip.compress(json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    print('Wrote',out,out.stat().st_size,{k:len(v) for k,v in payload.items()})
if __name__=='__main__':export()
