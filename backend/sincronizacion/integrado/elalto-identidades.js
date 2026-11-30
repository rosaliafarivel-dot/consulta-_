// Appended to the lossless HMAC row guard by the El Alto packager.
async function prepararIdentidades(c){
  if(c.nodo!=='elalto')return;
  await c.p.$transaction(async tx=>{
    await A.guardarAlias(tx,'principal',c.metas.get('Establecimiento'),'{"stb_id":31}','{"stb_id":32}','SEDE_VERIFICADA',false);
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET confirmado=true WHERE id=1`);
  });
}
async function documentoInicial(c){
  if(c.docInicial)return c.docInicial;
  const [prev]=await c.p.$queryRawUnsafe(`SELECT datos FROM ${A.TAB}v3_migraciones WHERE id='identidades-elalto-v1'`);
  if(prev)return c.docInicial=prev.datos;
  const listas=await c.p.$transaction(async tx=>{
    const filas=[];
    for(const m of c.metas.values()){
      if(!m.global||m.referencia||require('./politica').locales.has(m.modelo))continue;
      const rows=await tx.$queryRawUnsafe(`SELECT ${V.exprFila('t',m)} AS fila FROM public.${V.q(m.tabla)} t`);
      for(const {fila} of rows)filas.push({modelo:m.modelo,clave:V.clave(fila,m),guarda:guarda(m,fila,c.key)});
    }
    const doc={version:1,nodo:'elalto',sede:32,filas};
    if(Buffer.byteLength(V.canon(doc))>4*1024*1024)V.parar('CATALOGO_INICIAL_GRANDE');
    await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_migraciones(id,datos) VALUES('identidades-elalto-v1',$1::jsonb)`,V.canon(doc));
    return doc;
  },{timeout:90000,isolationLevel:'RepeatableRead'});
  return c.docInicial=listas;
}
async function importarConfirmacion(c,doc){
  if(c.nodo!=='principal')return;
  const [prev]=await c.p.$queryRawUnsafe(`SELECT confirmado FROM ${A.TAB}v3_control WHERE id=1`);
  if(prev.confirmado)return;
  if(doc?.version!==1||doc.nodo!=='elalto'||doc.sede!==32||!Array.isArray(doc.filas)||doc.filas.length>40000)
    V.parar('IDENTIDADES_ELALTO_INVALIDAS');
  await c.p.$transaction(async tx=>{
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74120330)');
    const [ctrl]=await tx.$queryRawUnsafe(`SELECT confirmado FROM ${A.TAB}v3_control WHERE id=1 FOR UPDATE`);
    if(ctrl.confirmado)return;
    await A.guardarAlias(tx,'elalto',c.metas.get('Establecimiento'),'{"stb_id":32}','{"stb_id":31}','SEDE_VERIFICADA',false);
    const indices=new Map();
    for(const r of doc.filas){
      const m=c.metas.get(r.modelo);
      if(!m?.global||m.referencia||typeof r.clave!=='string'||!/^[a-f0-9]{64}$/.test(r.guarda))V.parar('CATALOGO_INVALIDO');
      if(!indices.has(m.modelo)){
        const index=new Map();
        const rows=await tx.$queryRawUnsafe(`SELECT ${V.exprFila('t',m)} AS fila FROM public.${V.q(m.tabla)} t`);
        for(const {fila} of rows){const h=guarda(m,fila,c.key),k=V.clave(fila,m);if(!index.has(h))index.set(h,[]);index.get(h).push(k);}
        indices.set(m.modelo,index);
      }
      const candidatos=indices.get(m.modelo).get(r.guarda)||[];
      // Exact content verifies copied identities; ambiguity is left to the
      // normal conflict resolver instead of choosing a person or row by ID.
      const local=candidatos.includes(r.clave)?r.clave:candidatos.length===1?candidatos[0]:null;
      if(!local)continue;
      const cuerpo={modelo:m.modelo,remota:r.clave,local,guardaHospital:r.guarda,raizModificada:false};
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_semillas(id,cuerpo) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING`,V.sha(V.canon(cuerpo)),V.canon(cuerpo));
    }
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET confirmado=true WHERE id=1`);
  },{timeout:900000,isolationLevel:'Serializable'});
}
