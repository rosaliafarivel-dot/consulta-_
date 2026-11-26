const {spawnSync}=require('child_process');
require('dotenv').config();
const u=new URL(process.env.DATABASE_URL);
if(!['localhost','127.0.0.1'].includes(u.hostname)||u.pathname!='/integra') throw Error('Destino inesperado: solo INTEGRA local');
const apply=process.argv.includes('--aplicar');
const args=['-X','-h',u.hostname,'-p',u.port||'5432','-U',decodeURIComponent(u.username),'-d','integra','-v','ON_ERROR_STOP=1','-v',`aplicar=${apply?'true':'false'}`,'-f','scripts/importar-afiliacion-sigmed.sql'];
const r=spawnSync('C:/Program Files/PostgreSQL/18/bin/psql.exe',args,{env:{...process.env,PGPASSWORD:decodeURIComponent(u.password),PGCLIENTENCODING:'UTF8'},stdio:'inherit'});
process.exitCode=r.status ?? 1;
