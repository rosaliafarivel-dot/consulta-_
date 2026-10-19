import { chromium } from 'playwright';
const APP='http://localhost:4211', API='http://localhost:3011/api';
const l=await (await fetch(`${API}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario:'admin',contrasena:'Admin@2026'})})).json();
const T=l.data.token, H={Authorization:`Bearer ${T}`};
const e=(await (await fetch(`${API}/establecimientos`,{headers:H})).json()).data;

// Reserva odontológica de hoy, admitida.
const pl=(await (await fetch(`${API}/planificaciones`,{headers:H})).json()).data.filter(x=>x.pln_especialidad_id===15)[0];
const r=await (await fetch(`${API}/reservas`,{method:'POST',headers:{...H,'Content-Type':'application/json'},body:JSON.stringify({ci:'7123456',planificacionId:pl.pln_id,hora:'11:30',modalidad:'presencial'})})).json();
if(r.error){console.log('reserva:',r.error.code);}
else{ await fetch(`${API}/reservas/${r.data.rsr_id}/estado`,{method:'PATCH',headers:{...H,'Content-Type':'application/json'},body:JSON.stringify({estado:'atendida'})}); }

const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1600,height:1400},locale:'es-BO'});
await c.addInitScript(([s,t])=>{localStorage.setItem('integra_sesion',s);localStorage.setItem('integra_tema',t);},[JSON.stringify({usuario:l.data.usuario,rol:l.data.rol,token:T,establecimientoSeleccionado:e[0]}),JSON.stringify('claro')]);
const p=await c.newPage();
const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await p.goto(`${APP}/consulta-externa/consulta`,{waitUntil:'networkidle'});
await p.waitForTimeout(2200);
await p.locator('ion-select').first().click(); await p.waitForTimeout(1200);
await p.locator('ion-action-sheet button:has-text("Odontología")').click(); await p.waitForTimeout(2500);
await p.locator('td:has-text("Mamani Quispe")').first().click({force:true});
await p.waitForTimeout(2500);
console.log('piezas:', await p.locator('button.diente').count(), '(esperado 32)');
const marcadas0 = await p.locator('button.diente:not(.pieza-sano)').count();
console.log('precarga del odontograma anterior:', marcadas0, 'piezas marcadas');
await p.locator('button.diente').nth(5).click(); await p.waitForTimeout(500);
console.log('tras marcar una mas:', await p.locator('button.diente:not(.pieza-sano)').count());
if(errs.length) console.log('CONSOLA:', errs.slice(0,3).join(' | '));
await b.close();
