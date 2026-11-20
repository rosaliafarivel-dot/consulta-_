const path=require('node:path');
const fs=require('node:fs');
const archivo=path.resolve(__dirname,'../../.local/demo-compartida/backend.env');
if(!fs.existsSync(archivo)) throw Error('Primero ejecute npm run demo:restaurar para preparar una base independiente.');
require('dotenv').config({path:archivo,override:true});
const u=new URL(process.env.DATABASE_URL);
if(!['localhost','127.0.0.1'].includes(u.hostname)||!/^\/integra_demo_[a-z0-9_]+$/.test(u.pathname)) throw Error('El entorno no corresponde a una base local de demostración.');
require('../src/server');
