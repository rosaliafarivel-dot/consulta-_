"""Package the validated SIGMED staging load as a self-contained psql script.
The output includes confidential affiliation data: keep it under backups/.
"""
from pathlib import Path
import hashlib, re, shutil, json

BACKEND=Path(__file__).resolve().parents[1]
BASE=BACKEND/'backups'/'sigmed-20261126'
TEMPLATE=BACKEND/'scripts'/'importar-afiliacion-sigmed.sql'
OUT=BASE/'INTEGRA-afiliaciones-SIGMED-Hyperium.sql'

sql=TEMPLATE.read_text(encoding='utf-8-sig')
sql=sql.replace('\\set ON_ERROR_STOP on','''-- DATOS CONFIDENCIALES. Carga de afiliaciones SIGMED, corte 17/09/2026.
-- Usar exclusivamente psql sobre el servidor principal INTEGRA.
-- Sin -v aplicar=true, demuestra la carga y revierte la transacción.
\\set ON_ERROR_STOP on
\\encoding UTF8
\\if :{?aplicar}
\\else
  \\set aplicar false
\\endif''',1)
sql=sql.replace('-- The importer is only for the consolidated local INTEGRA, not branch replicas.','-- Importación exclusiva para la base de datos central consolidada, no para sucursales.')
sql=sql.replace('LOCK TABLE personas, padron_legado, afiliaciones, relaciones_familiares, empresas','LOCK TABLE establecimientos, personas, padron_legado, afiliaciones, relaciones_familiares, empresas',1)
# Ensure the new regional can be created in the same transaction if not yet
# present. The subsequent regional check aborts rather than guessing site IDs.
migration=(BACKEND/'prisma'/'migrations'/'20261126123000_regional_tupiza'/'migration.sql').read_text(encoding='utf8')
sql=sql.replace('CREATE TEMP TABLE regiones AS',migration+'\nCREATE TEMP TABLE regiones AS',1)
# Make duplicate checking efficient even on a fully imported database. Compare
# existing IDs only for source rows that still have to be imported.
start=sql.index('CREATE TEMP TABLE conflictos AS')
end=sql.index('ALTER TABLE conflictos ADD PRIMARY KEY(id);',start)
sql=sql[:start]+'''CREATE TEMP TABLE pendientes AS
 SELECT s.id,s.tipo,s.doc,s.comp,s.mat_legada FROM sp s
 WHERE NOT EXISTS (SELECT 1 FROM padron_legado p WHERE p.pld_legado_id=-s.id);
CREATE INDEX ON pendientes(tipo,doc,comp);
CREATE INDEX ON pendientes(mat_legada);
ANALYZE pendientes;
CREATE TEMP TABLE conflictos AS
 SELECT id,min(persona_existente) AS persona_existente FROM (
  SELECT s.id,p.per_id AS persona_existente FROM pendientes s JOIN personas p
   ON s.doc IS NOT NULL AND p.per_tipo_documento=s.tipo
    AND upper(trim(p.per_numero_documento))=s.doc
    AND coalesce(upper(trim(p.per_complemento)),'')=coalesce(s.comp,'')
  UNION ALL
  SELECT s.id,p.per_id AS persona_existente FROM pendientes s JOIN personas p
   ON s.mat_legada IS NOT NULL AND upper(trim(p.per_matricula))=s.mat_legada
 ) coincidencias GROUP BY id;
'''+sql[end:]
sql=sql.replace('FROM cand c ON CONFLICT DO NOTHING RETURNING mpr_id)', 'FROM cand c WHERE NOT EXISTS (SELECT 1 FROM empresas e WHERE e.mpr_nit=c.nit) ON CONFLICT DO NOTHING RETURNING mpr_id)',1)
# COPY inline data for compatibility with psql, without separate CSV files.
pattern=re.compile(r"^\\copy (\w+) FROM 'backups/sigmed-20261126/([^']+)' WITH \(FORMAT csv, ENCODING 'UTF8'\)\s*$",re.M)
expected={'sp':('personas.csv',200687),'se':('empresas.csv',2852),'sa':('afiliaciones.csv',74318),'sr':('relaciones.csv',21446)}
parts=list(pattern.finditer(sql)); assert len(parts)==4
pos=0; counters={}; sha=hashlib.sha256()
# Write in a temporary sibling, then replace only our output file on success.
tmp=OUT.with_suffix('.sql.tmp')
with tmp.open('wb') as f:
 for match in parts:
  table,filename=match.groups(); assert expected[table][0]==filename
  f.write(sql[pos:match.start()].encode('utf8'))
  f.write(f"COPY {table} FROM STDIN WITH (FORMAT csv, ENCODING 'UTF8');\n".encode('ascii'))
  source=BASE/filename
  # The generated CSVs have one physical line per row. Check the counts and
  # reject the psql data terminator in the body, so no data is interpreted as SQL.
  n=0
  with source.open('rb') as src:
   for line in src:
    if line.rstrip(b'\r\n')==b'\\.': raise ValueError(f'Terminador inesperado en {filename}')
    if not line.endswith(b'\n'): raise ValueError(f'Fila sin salto final en {filename}')
    f.write(line); n+=1
  if n!=expected[table][1]: raise ValueError(f'Cantidad de líneas inesperada en {filename}: {n}')
  counters[table]=n
  f.write(b'\\.\n'); pos=match.end()
 f.write(sql[pos:].encode('utf8'))
tmp.replace(OUT)
with OUT.open('rb') as f:
 for chunk in iter(lambda:f.read(1024*1024),b''): sha.update(chunk)
result={'archivo':str(OUT),'bytes':OUT.stat().st_size,'sha256':sha.hexdigest(),'filas':counters}
(BASE/'INTEGRA-afiliaciones-SIGMED-Hyperium.sha256').write_text(f"{result['sha256']}  {OUT.name}\n",encoding='ascii')
print(json.dumps(result,ensure_ascii=False))
