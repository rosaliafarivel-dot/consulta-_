const email = require('./email.canal');
const whatsapp = require('./whatsapp.canal');
const ciudadania = require('./ciudadania-digital.canal');

const CANALES = { EMAIL: email, WHATSAPP: whatsapp, CIUDADANIA_DIGITAL: ciudadania };
/** Canales que usa el barrido automático (Ciudadanía Digital aún no tiene integración). */
const CANALES_AUTOMATICOS = ['EMAIL', 'WHATSAPP'];

module.exports = { CANALES, CANALES_AUTOMATICOS };
