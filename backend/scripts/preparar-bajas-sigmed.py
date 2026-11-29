"""Recover only historical termination events with an exact identity and end date."""
import argparse, collections, csv, pathlib, runpy, sqlite3, re
m=runpy.run_path(str(pathlib.Path(__file__).with_name('preparar-importacion-sigmed.py')))
key,up,date,region,sex,clean,name=(m[x] for x in ('key','up','date','region','sex','clean','name'))

def causal(s):
    k=key(s)
    if k in ('RENUNCIA','RENUNCIA VOLUNTARIA','RETIRO VOLUNTARIO','VOLUNTARIO'): return 'RENUNCIA'
    if k in ('DESPIDO','RETIRO FORZOSO'): return 'DESPIDO'
    if k in ('FALLECIMIENTO','DEFUNCION'): return 'FALLECIMIENTO'
    if k in ('CONCLUSION DE CONTRATO','FINALIZACION DE CONTRATO','FIN DE CONTRATO','CONCLUSION DE OBRA','CONCLUCION DE CONTRATO','CULMINACION DE CONTRATO','CONCLUSION CONTRATO','TERMINO DE CONTRATO','CESE DE FUNCIONES'): return 'CESE_FUNCIONES'
    return None

def main(source,out):
    byid={}; ends=collections.defaultdict(set); counts=collections.Counter();
    with (out/'afiliaciones.csv').open(encoding='utf8',newline='') as f:
        for r in csv.reader(f):
            if r[-1]=='DESAFILIADA': ends[int(r[0])].add(r[9])
    with (out/'personas.csv').open(encoding='utf8',newline='') as f:
        for r in csv.reader(f):
            sid=int(r[0]);
            if sid not in ends or r[20]: continue
            if not r[17]: continue
            k=(r[1],r[17],(key(r[6]),key(r[7]),key(r[8])),r[9],r[10]); byid.setdefault(k,[]).append((sid,r[19]))
    db=sqlite3.connect(source);db.row_factory=sqlite3.Row
    candidates=collections.defaultdict(set)
    for r in db.execute('SELECT * FROM bajat'):
        k=(region(r['regional']),up(r['matricula']),name(r,'nombres','papellido','sapellido'),date(r['fnacimiento']),sex(r['sexo']))
        candidates_id=byid.get(k,[])
        if len(candidates_id)!=1: counts['identidad_sin_vinculo']+=1;continue
        sid,state=candidates_id[0]; fin=date(r['fbajat']); present=date(r['fpresbaja']); c=causal(r['mbaja'])
        if not fin or fin not in ends[sid] or not present or present<fin or not c or (c=='FALLECIMIENTO' and state=='ACTIVO'):
            counts['fecha_causal_no_concluyente']+=1;continue
        candidates[(sid,fin)].add((sid,fin,present,c,clean(r['mbaja'])))
    with (out/'bajas.csv').open('w',encoding='utf8',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        for g in candidates.values():
            if len(g)!=1:counts['baja_ambigua']+=len(g);continue
            w.writerow(next(iter(g)));counts['baja_candidata']+=1
    print(dict(counts))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);a=p.parse_args();main(a.source,a.out)
