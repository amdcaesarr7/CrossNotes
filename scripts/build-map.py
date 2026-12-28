import json,math,urllib.request as u
B='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
get=lambda n:json.load(u.urlopen(B+n+'.geojson'))['features']
a0=get('ne_10m_admin_0_countries_ind');a1=get('ne_10m_admin_1_states_provinces')
rings=lambda g:[p[0] for p in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']])]
for c,f in (('India','india'),('Brazil','brazil')):
    o=[r for x in a0 if x['properties']['ADMIN']==c for r in rings(x['geometry'])]
    xs=[p[0] for r in o for p in r];ys=[p[1] for r in o for p in r]
    x0,x1,y0,y1=min(xs),max(xs),min(ys),max(ys);cs=math.cos(math.radians((y0+y1)/2));k=1000/((x1-x0)*cs)
    def path(rs):
        d=''
        for r in rs:
            q=[]
            for p in r:
                t=(round((p[0]-x0)*cs*k,1),round((y1-p[1])*k,1))
                if not q or math.dist(t,q[-1])>2:q.append(t)
            if len(q)>2:d+='M'+'L'.join(f'{a},{b}' for a,b in q)+'Z'
            elif len(rs)<40:d+=f'M{q[0][0]},{q[0][1]}h3v3h-3Z'
        return d
    st=[{'n':x['properties']['name'],'d':path(rings(x['geometry']))} for x in a1 if x['properties']['admin']==c]
    json.dump({'w':1000,'h':round((y1-y0)*k),'x0':x0,'y1':y1,'cs':cs,'k':k,'outline':path(o),'states':st},open(f'public/data/map/{f}.json','w'),separators=(',',':'),ensure_ascii=False)
    print(f,sorted(s['n'] for s in st))
