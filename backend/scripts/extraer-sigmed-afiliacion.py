import argparse, json, re, sqlite3, pathlib, collections, datetime

ROOT=pathlib.Path(__file__).resolve().parents[2]
TARGETS=('afinal','regafiliado','regben','empresas','bajat','bajab','reafiliacion','parentesco')
INSERT=re.compile(rb'INSERT INTO `([^`]+)` VALUES \(')
VALUE=re.compile(r"('(?:\\.|''|[^'\\])*'|[^,()]+)(,|\)$)")
ESC={'0':'\x00','b':'\b','n':'\n','r':'\r','t':'\t','Z':'\x1a'}
def parse(line):
    # Solo datos: no se ejecutan las sentencias MySQL de la fuente.
    row=[]; offset=0
    while offset<len(line):
        while offset<len(line) and line[offset].isspace(): offset+=1
        m=VALUE.match(line,offset)
        if not m: raise ValueError('Tupla MySQL no reconocida')
        v=m[1]
        if v.startswith("'"):
            v=re.sub(r'\\(.)|\'\'',lambda x: ESC.get(x[1],x[1]) if x[1] is not None else "'",v[1:-1]).replace('\x00','')
        else: v=None if v.strip()=='NULL' else v.strip()
        row.append(v); offset=m.end()
    return row

def extract(source, dest):
    inventory=json.loads((ROOT/'docs/diagnostico-sigmed/inventario-esquemas.json').read_text(encoding='utf8'))
    columns=inventory['csccbbasalud_afiliacion.sql']['tables']
    db=sqlite3.connect(dest); db.execute('PRAGMA journal_mode=WAL')
    for t in TARGETS: db.execute('CREATE TABLE '+t+' ('+', '.join('"'+c+'" TEXT' for c in columns[t])+')')
    counters=collections.Counter(); batch=collections.defaultdict(list)
    statements={t:'INSERT INTO '+t+' VALUES ('+','.join('?' for _ in columns[t])+')' for t in TARGETS}
    with source.open('rb') as f:
        for l in f:
            m=INSERT.match(l)
            if not m: continue
            t=m[1].decode('ascii',errors='ignore')
            if t not in statements: continue
            try:
                row=parse(l[m.end():].rstrip().removesuffix(b';').decode('utf-8'))
                if len(row)!=len(columns[t]): raise ValueError('Cantidad de columnas incorrecta')
            except Exception as e: raise RuntimeError(f'{t}, fila {counters[t]+1}: {type(e).__name__}') from None
            batch[t].append(row); counters[t]+=1
            if len(batch[t])>=5000:
                db.executemany(statements[t],batch[t]); batch[t].clear()
        for t,rows in batch.items(): db.executemany(statements[t],rows)
    db.commit()
    for t,c in [('afinal','matricula'),('regafiliado','matriculat'),('regben','matriculab'),('empresas','npatronal'),('bajat','matricula'),('bajab','matricula'),('reafiliacion','matricula')]: db.execute(f'CREATE INDEX ix_{t} ON {t}({c})')
    db.commit(); db.close(); print(json.dumps(counters,ensure_ascii=False),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('source',type=pathlib.Path); p.add_argument('dest',type=pathlib.Path); a=p.parse_args()
    if a.dest.exists(): raise SystemExit('El destino ya existe; no sobrescribir')
    extract(a.source,a.dest)

