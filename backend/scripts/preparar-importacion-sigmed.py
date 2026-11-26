"""Prepare a conservative relational import from the extracted SIGMED snapshot.
Never writes to INTEGRA; all intermediate files are kept in the private backup dir.
"""
import argparse, collections, csv, datetime as dt, json, pathlib, re, sqlite3, unicodedata

CUTOFF=dt.date(2026,9,17)
REGIONS={'LA PAZ':'LP-REGIONAL-SOPOCACHI','COCHABAMBA':'CB-REGIONAL','SANTA CRUZ':'SC-REGIONAL','ORURO':'OR-REGIONAL','POTOSI':'PT-REGIONAL','SUCRE':'CH-REGIONAL','TARIJA':'TJ-REGIONAL','TRINIDAD':'BN-REGIONAL','COBIJA':'PD-REGIONAL','TUPIZA':'PT-REGIONAL-TUPIZA','RIBERALTA':'BN-REGIONAL-RIBERALTA'}
REG_CODES=dict(zip(REGIONS,['01','02','03','04','05','06','07','08','09','10','21']))

def clean(v):
    s=' '.join(str(v or '').split()).strip()
    return s if s.upper() not in ('','-','N/A','NULL','S/D','0','NO','.') else None

def up(v): return (clean(v) or '').upper()
def key(v): return ''.join(c for c in unicodedata.normalize('NFKD',up(v)) if not unicodedata.combining(c))
def region(v):
    s=key(v)
    return s if s in REGIONS else None

def date(v, birth=False):
    v=clean(v)
    if not v: return None
    try:
        if re.match(r'^\d{4}-\d{2}-\d{2}',v): d=dt.date.fromisoformat(v[:10])
        elif re.fullmatch(r'\d{1,2}/\d{1,2}/\d{4}',v): d=dt.datetime.strptime(v,'%d/%m/%Y').date()
        else: return None
        return d.isoformat() if dt.date(1900,1,1)<=d<=CUTOFF else None
    except ValueError: return None

def name(r,n,p,s): return (key(r[n]),key(r[p]),key(r[s]))
def sex(v): return {'M':'M','F':'F','MASCULINO':'M','FEMENINO':'F'}.get(key(v))
def document(r):
    ci=up(r['ci']); comp=up(r['complemento']); pas=up(r['pasaporte']); exp=up(r['exp']).rstrip('.')
    if comp in ('0','-','N/A','NULL','S/D'): comp=''
    if ci and not ci.strip('0'): ci=''
    if ci:
        m=re.fullmatch(r'(\d{4,12})(?:\s*-?\s*(\d[A-Z]))?(?:\s+([A-Z]{2,3}))?',ci)
        if not m: return ('CI',None,None,None,'DOCUMENTO_ILEGIBLE')
        n,c,e=m.groups()
        if (comp and not re.fullmatch(r'\d[A-Z]',comp)) or (c and comp and c!=comp): return ('CI',None,None,None,'DOCUMENTO_ILEGIBLE')
        exp=e or exp
        return ('CI',n,c or comp or None, exp if exp in {'LP','CB','SC','OR','PT','CH','TJ','BN','PD','TR','CO'} else None,None)
    if pas and re.fullmatch(r'[A-Z0-9][A-Z0-9-]{3,24}',pas): return ('PAS',pas,None,None,None)
    return ('CI',None,None,None,None)

def civil(x):
    return {'SOLTER@':'SOLTERO','SOTER@':'SOLTERO','SOLTERO':'SOLTERO','SOLTERA':'SOLTERO','CASAD@':'CASADO','CASADO':'CASADO','CASADA':'CASADO','VIUD@':'VIUDO','VIUDO':'VIUDO','VIUDA':'VIUDO','DIVORCIAD@':'DIVORCIADO','DIVORCIADO':'DIVORCIADO','DIVORCIADA':'DIVORCIADO'}.get(up(x))

def phone(v,mobile):
    s=re.sub(r'\D','',str(v or ''))
    return s if re.fullmatch(r'[67]\d{7}' if mobile else r'[234]\d{6,7}',s) else None

def money(v):
    try:
        from decimal import Decimal
        d=Decimal(str(v)); return str(d.quantize(Decimal('0.01'))) if d.is_finite() and 0<=d<=Decimal('999999999999.99') else None
    except Exception: return None

def writer(out,filename):
    f=(out/filename).open('w',encoding='utf8',newline='')
    return f,csv.writer(f,lineterminator='\n')

def raw(r):
    return json.dumps(dict(r),ensure_ascii=False,separators=(',',':'))

def condition(r):
    s=key(r['tseguro']);
    if s in ('SEGURO PATRONAL','PATRONAL'): return 'TRABAJADOR',None
    if s in ('RENTISTA','JUBILADO','PASIVO','PASIVO TITULAR','SEGURO DE VEJEZ'): return 'RENTISTA',None
    if s in ('DERECHO AMBIENTE','DERECHOHABIENTE','DERECHO HABIENTE'): return 'DERECHOHABIENTE',None
    return 'OTROS',clean(r['tseguro']) or 'SIN CLASIFICACION EN SIGMED'

def kin(v):
    s=key(v)
    if re.match(r'^HIJ[OA]( |$)',s): return 'HIJO'
    if s in ('ESPOSA','ESPOSO','CONYUGE'): return 'CONYUGE'
    if s in ('PADRE','MADRE','HERMANO','HERMANA'): return 'HERMANO' if s=='HERMANA' else s
    return 'OTRO' if s else None

def main(source,out):
    db=sqlite3.connect(source); db.row_factory=sqlite3.Row
    counts=collections.Counter(); records={}; doc_groups=collections.defaultdict(list); mat_groups=collections.defaultdict(list)
    for r in db.execute('SELECT * FROM afinal'):
        sid=int(r['id']); assert sid>0 and sid not in records
        rg=region(r['regional']); mat=up(r['matricula']) or None; dob=date(r['fnacimiento'],True); sx=sex(r['sexo']); nm=name(r,'nombres','papellido','sapellido'); typ,doc,comp,exp,err=document(r)
        if not rg: err=err or 'DATOS_INCOMPLETOS'
        if not nm[0] or not nm[1]: err=err or 'NOMBRE_INCOMPLETO'
        if not dob: err=err or 'FECHA_INVALIDA'
        if not sx: err=err or 'SEXO_INVALIDO'
        if not doc and not mat: err=err or 'DATOS_INCOMPLETOS'
        p={'id':sid,'rg':rg,'mat':mat,'dob':dob,'sx':sx,'nm':nm,'typ':typ,'doc':doc,'comp':comp,'exp':exp,'err':err,'state':up(r['estado']),'role':up(r['tafiliado'])}
        records[sid]=p
        if doc: doc_groups[(typ,doc,comp)].append(p)
        if mat: mat_groups[mat].append(p)
    # Never merge different people with the same CI; same identity/region is deduped.
    for g in doc_groups.values():
        if len(g)<2: continue
        identities={(p['rg'],p['dob'],p['sx'],p['nm']) for p in g}
        valid=[p for p in g if not p['err']]
        if len(identities)==1 and valid:
            winner=max(valid,key=lambda p:(p['state']=='ACTIVO',p['id']))
            for p in g:
                if p is not winner: p['err']=p['err'] or 'DOCUMENTO_DUPLICADO'
        else:
            for p in g: p['err']=p['err'] or 'DOCUMENTO_DUPLICADO'
    for mat,g in mat_groups.items():
        eligible=[p for p in g if not p['err']]
        if len(eligible)>1:
            for p in eligible:
                if not p['doc']: p['err']='DATOS_INCOMPLETOS'
    # Primary person rows; every source record is archived in PadronLegado.
    f,w=writer(out,'personas.csv')
    with f:
        for r in db.execute('SELECT * FROM afinal'):
            p=records[int(r['id'])]; mat=p['mat']; unique_mat=mat if mat and len([q for q in mat_groups[mat] if not q['err']])==1 else None
            data=dict(r); data.update({'origen':'SIGMED.afinal','cedula':r['ci'],'name':r['nombres'],'lastname':' '.join(v for v in (r['papellido'],r['sapellido']) if v),'day_of_birth':r['fnacimiento'],'gender':r['sexo']})
            w.writerow([p['id'],p['rg'],p['typ'],p['doc'],p['comp'],p['exp'],up(r['nombres']) or None,up(r['papellido']) or None,up(r['sapellido']) or None,p['dob'],p['sx'],up(r['nacionalidad']) or None,civil(r['ecivil']),phone(r['telefono'],False),phone(r['movil'],True) or phone(r['telefono'],True),clean(r['direccion']),unique_mat,mat,p['role'],p['state'],p['err'],json.dumps(data,ensure_ascii=False,separators=(',',':'))])
            counts['personas_'+(p['err'] or 'candidata')]+=1
    # Matching relationships requires same original regional and matrícula, plus
    # identity data. In particular, never match on naked CI or ID_AFI.
    route=collections.defaultdict(list)
    for p in records.values():
        if not p['err'] and p['rg'] and p['mat']: route[(p['rg'],p['mat'])].append(p)
    def match(rg,mat,nm,dob=None,sx=None):
        g=route.get((rg,up(mat)),[])
        matches=[p for p in g if p['nm']==nm and (dob is None or p['dob']==dob) and (sx is None or p['sx']==sx)]
        return matches[0] if len(matches)==1 else None
    # Employer NIT is global in INTEGRA. Multiple source branches of the same
    # legal company retain their original employer number on the affiliation.
    groups=collections.defaultdict(list)
    for r in db.execute('SELECT * FROM empresas'):
        nit=up(r['nit']); nm=key(r['nomempresa'])
        if nit and re.fullmatch(r'[1-9]\d{3,19}',nit) and nm and date(r['fechaing']): groups[nit].append(r)
        else: counts['empresa_sin_datos']+=1
    emp_map={}; patron_map=collections.defaultdict(set)
    f,w=writer(out,'empresas.csv')
    with f:
        for nit,g in groups.items():
            if len({key(r['nomempresa']) for r in g})!=1:
                counts['empresa_nit_ambiguo']+=len(g); continue
            r=max(g,key=lambda x:(up(x['estado']) in ('ACTIVO','ALTA'),date(x['fechaing'])))
            pats={up(x['npatronal']) for x in g if up(x['npatronal'])}; pat=next(iter(pats)) if len(pats)==1 else None
            rg=region(r['regional']); typ=key(r['tempresa']); typ={'PUBLICA':'PUBLICO','PUBLICO':'PUBLICO','PRIVADA':'PRIVADO','PRIVADO':'PRIVADO','MIXTA':'MIXTO','MIXTO':'MIXTO','EMPRESA UNIPERSONAL':'INDEPENDIENTE','UNIPERSONAL':'INDEPENDIENTE'}.get(typ,'NO_ESPECIFICADO')
            estado={'ACTIVO':'alta','ALTA':'alta','BAJA':'baja','BAJA TEMPORAL':'baja_temporal'}.get(up(r['estado']))
            if not estado: counts['empresa_estado_desconocido']+=len(g); continue
            w.writerow([nit,up(r['nomempresa']),pat,rg,REG_CODES.get(rg),typ,clean(r['direccion']),clean(r['fonoempresa']),clean(r['sector']),estado,min(date(x['fechaing']) for x in g),date(r['fconstitucion']),clean(r['replegal']),clean(r['fonorlegal']),clean(r['mailemp'])])
            emp_map[nit]=key(r['nomempresa'])
            for p in pats: patron_map[p].add(nit)
            counts['empresa_candidata']+=1
    def employer(r):
        nit=up(r['nit']); pat=up(r['npatronal']); nm=key(r['empresa']);
        if nit in emp_map and emp_map[nit]==nm:return nit
        group=patron_map.get(pat,set()); valid=[n for n in group if emp_map[n]==nm]
        return valid[0] if len(valid)==1 else None
    active=collections.defaultdict(set); closed=set()
    for r in db.execute('SELECT * FROM regafiliado'):
        rg=region(r['regional']); dob=date(r['fnacimiento']); sx=sex(r['sexo']); nm=name(r,'nombres','papellido','sapellido')
        p=match(rg,r['matriculat'],nm,dob,sx) if dob and sx else None
        if not p: counts['afiliacion_sin_identidad_univoca']+=1;continue
        start=date(r['ficsc']) or date(r['fregistro']); end=date(r['fbaja']); st=up(r['estado']);
        if not start or start<p['dob']: counts['afiliacion_sin_fecha_valida']+=1;continue
        cond,detail=condition(r); nit=employer(r); pat=up(r['npatronal']) or None
        row=(p['id'],rg,nit,pat,cond,detail,money(r['salario']),up(r['ocupacion']) or None,start,end)
        if st=='ACTIVO' and p['state']=='ACTIVO' and p['role']=='TITULAR' and not end:
            active[p['id']].add(row)
        elif st in ('BAJA','BAJO') and end and end>=start:
            closed.add(row)
        else: counts['afiliacion_estado_fecha_no_concluyente']+=1
    f,w=writer(out,'afiliaciones.csv')
    active_ids=set()
    with f:
        for row in sorted(closed,key=lambda x:(x[0],x[8],x[9])):
            w.writerow([*row,'DESAFILIADA']);counts['afiliacion_historica_candidata']+=1
        for sid,g in active.items():
            if len(g)!=1: counts['afiliacion_activa_ambigua']+=len(g);continue
            row=next(iter(g)); w.writerow([*row,'ACTIVA']);active_ids.add(sid);counts['afiliacion_activa_candidata']+=1
    active_rel=collections.defaultdict(set); closed_rel=set()
    for r in db.execute('SELECT * FROM regben'):
        rg=region(r['regional']); dob=date(r['fnacib']); sx=sex(r['sexob']);
        b=match(rg,r['matriculab'],name(r,'nombresb','papellidob','sapellidob'),dob,sx) if dob and sx else None
        t=match(rg,r['matriculat'],name(r,'nombrest','papellidot','sapellidot'))
        if not b or not t or b['id']==t['id']: counts['relacion_sin_identidad_univoca']+=1;continue
        start=date(r['fingresob']); end=date(r['fextinsionb']); st=up(r['estadob']); k=kin(r['parentescob'])
        if not start or not k or start<b['dob']: counts['relacion_sin_fecha_parentesco']+=1;continue
        row=(t['id'],b['id'],rg,k,start,end,clean(r['parentescob']))
        if st=='ACTIVO' and b['state']=='ACTIVO' and b['role']=='BENEFICIARIO' and not end and t['id'] in active_ids:
            active_rel[b['id']].add(row)
        elif st=='BAJA' and end and end>=start: closed_rel.add(row)
        else: counts['relacion_estado_fecha_no_concluyente']+=1
    f,w=writer(out,'relaciones.csv')
    with f:
        for row in sorted(closed_rel,key=lambda x:(x[1],x[4],x[5])): w.writerow([*row,'TERMINADA']);counts['relacion_historica_candidata']+=1
        # One open relationship per beneficiary. No invented parental proof.
        for sid,g in active_rel.items():
            if len(g)!=1:counts['relacion_activa_ambigua']+=len(g);continue
            w.writerow([*next(iter(g)),'PENDIENTE']);counts['relacion_activa_candidata']+=1
    (out/'preparacion.json').write_text(json.dumps(counts,indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(counts,ensure_ascii=False),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);a=p.parse_args();main(a.source,a.out)
