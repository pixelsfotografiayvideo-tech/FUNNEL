/* =====================================================================
   PIXELS · Reuniones
   Script de la planilla. Hace tres cosas:
   1. Le pasa a la página /reunion/<codigo> los datos de esa reunión (doGet).
   2. Guarda las respuestas del cuestionario cuando el cliente toca Enviar (doPost).
   3. Atiende al panel /panel-reuniones, que entra con clave (doPost).
   Instalación: ver LEEME.md
   ===================================================================== */

const H_REU = 'Reuniones';
const H_RES = 'Respuestas';
const H_CFG = 'Config';

const ENCABEZADOS = ['Código', 'Link', 'Estado', 'Nombre', 'Fecha', 'Hora', 'Modalidad',
  'Link de Zoom', 'Lugar', 'Dirección', 'Respondió', 'Creada', 'Notas'];
const C = { codigo: 0, link: 1, estado: 2, nombre: 3, fecha: 4, hora: 5, modalidad: 6,
  zoom: 7, lugar: 8, direccion: 9, respondio: 10, creada: 11, notas: 12 };
const AUTOMATICAS = [C.codigo, C.link, C.respondio, C.creada];

const PREGUNTAS = [
  '1. Nombre completo de la novia', '2. ¿A qué se dedica? (novia)', '3. Color del vestido',
  '4. ¿Ya eligió el vestido?', '5. Música favorita (novia)', '6. Canción que no puede faltar',
  '7. Nombre completo del novio', '8. ¿A qué se dedica? (novio)', '9. Color del traje',
  '10. ¿Ya eligió el traje?', '11. Música favorita (novio)', '12. ¿Cómo se conocieron?',
  '13. ¿Hace cuánto están juntos?', '14. ¿Tienen mascotas?', '15. Composición familiar',
  '16. Temática de la boda', '17. Sorpresa o detalle especial', '18. ¿Qué les hace más ilusión?',
  '19. ¿Qué les genera nervios?', '20. ¿Qué buscan en un fotógrafo?',
  '21. Boda con fotos que les encantaron', '22. ¿Qué quieren sentir en 20 años?'
];

const RE_CODIGO = /^[a-z0-9]{8}$/;
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
const CACHE_SEG = 21600;      // 6 horas
const PROP_CLAVE = 'panelClave';
const MAX_FALLOS = 8;         // claves mal seguidas antes de bloquear
const BLOQUEO_SEG = 900;      // 15 minutos
const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const MESES = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/* ---------- página pública ---------- */

function doGet(e) {
  const codigo = String((e && e.parameter && e.parameter.codigo) || '').toLowerCase();
  if (!RE_CODIGO.test(codigo)) return responder({ ok: false });
  try {
    const guardada = CacheService.getScriptCache().get('r:' + codigo);
    if (guardada) return responderTexto(guardada);
    const fila = buscarFila(codigo);
    const datos = fila ? datosPublicos(fila.valores) : { ok: false };
    const json = JSON.stringify(datos);
    if (datos.ok) CacheService.getScriptCache().put('r:' + codigo, json, CACHE_SEG);
    return responderTexto(json);
  } catch (err) {
    return responder({ ok: false });
  }
}

function datosPublicos(v) {
  if (texto(v[C.estado]) === 'Pausada') return { ok: false, pausada: true };
  const cfg = config();
  return {
    ok: true,
    nombre: texto(v[C.nombre]),
    cuando: cuando(v[C.fecha], v[C.hora]),
    modalidad: texto(v[C.modalidad]) === 'Presencial' ? 'Presencial' : 'Zoom',
    zoom: texto(v[C.zoom]),
    lugar: texto(v[C.lugar]),
    direccion: texto(v[C.direccion]),
    whatsapp: texto(cfg.WhatsApp).replace(/\D/g, '')
  };
}

/* ---------- pedidos POST: respuestas del cliente y panel ---------- */

function doPost(e) {
  let pedido;
  try {
    pedido = JSON.parse(e.postData.contents);
  } catch (err) {
    return responder({ ok: false });
  }
  if (pedido.accion === 'responder') return guardarRespuestas(pedido);

  // de acá para abajo, solo el panel con clave
  const cache = CacheService.getScriptCache();
  if (cache.get('bloqueo')) return responder({ ok: false, error: 'Demasiados intentos. Probá en 15 minutos.' });
  if (!claveCorrecta(pedido.clave)) {
    const fallos = Number(cache.get('fallos') || 0) + 1;
    cache.put('fallos', String(fallos), BLOQUEO_SEG);
    if (fallos >= MAX_FALLOS) cache.put('bloqueo', '1', BLOQUEO_SEG);
    return responder({ ok: false, clave: true });
  }
  cache.remove('fallos');

  const acciones = { entrar: function () { return true; }, listar: listar, guardar: guardar };
  if (!Object.prototype.hasOwnProperty.call(acciones, pedido.accion)) return responder({ ok: false });

  const candado = LockService.getScriptLock();
  if (!candado.tryLock(20000)) return responder({ ok: false, error: 'Hay otro cambio en curso. Probá de nuevo.' });
  try {
    return responder({ ok: true, datos: acciones[pedido.accion](pedido.datos || {}) });
  } catch (err) {
    return responder({ ok: false, error: err.message });
  } finally {
    candado.releaseLock();
  }
}

// todas las respuestas llegan juntas, en un solo pedido, cuando el cliente toca Enviar
function guardarRespuestas(pedido) {
  const codigo = String(pedido.codigo || '').toLowerCase();
  if (!RE_CODIGO.test(codigo) || !Array.isArray(pedido.respuestas)) return responder({ ok: false });

  // freno anti-abuso: hasta 10 envíos por hora por reunión
  const cache = CacheService.getScriptCache();
  const envios = Number(cache.get('env:' + codigo) || 0);
  if (envios >= 10) return responder({ ok: false });
  cache.put('env:' + codigo, String(envios + 1), 3600);

  const candado = LockService.getScriptLock();
  if (!candado.tryLock(20000)) return responder({ ok: false });
  try {
    const fila = buscarFila(codigo);
    if (!fila || texto(fila.valores[C.estado]) === 'Pausada') return responder({ ok: false });
    const respuestas = PREGUNTAS.map(function (_, i) { return limpiar(pedido.respuestas[i]); });
    hoja(H_RES).appendRow([new Date(), codigo, texto(fila.valores[C.nombre])].concat(respuestas));
    hoja(H_REU).getRange(fila.numero, C.respondio + 1).setValue(new Date());
    return responder({ ok: true });
  } finally {
    candado.releaseLock();
  }
}

/* ---------- acciones del panel ---------- */

function listar() {
  const sh = hoja(H_REU);
  const ultima = sh.getLastRow();
  if (ultima < 2) return [];
  return sh.getRange(2, 1, ultima - 1, ENCABEZADOS.length).getValues()
    .filter(function (v) { return texto(v[C.codigo]) !== ''; })
    .map(filaParaPanel)
    .reverse()
    .slice(0, 300);
}

function filaParaPanel(v) {
  return {
    codigo: texto(v[C.codigo]),
    link: texto(v[C.link]),
    estado: texto(v[C.estado]) || 'Activa',
    nombre: texto(v[C.nombre]),
    fecha: fechaISO(v[C.fecha]),
    hora: horaTexto(v[C.hora]),
    cuando: cuando(v[C.fecha], v[C.hora]),
    modalidad: texto(v[C.modalidad]) === 'Presencial' ? 'Presencial' : 'Zoom',
    zoom: texto(v[C.zoom]),
    lugar: texto(v[C.lugar]),
    direccion: texto(v[C.direccion]),
    respondio: v[C.respondio] instanceof Date ? formatear(v[C.respondio], 'dd/MM/yyyy HH:mm') : texto(v[C.respondio]),
    notas: texto(v[C.notas])
  };
}

// crea o actualiza una reunión con todos sus datos de una sola vez
function guardar(d) {
  if (!texto(d.nombre)) throw new Error('Falta el nombre.');
  const sh = hoja(H_REU);
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  let fecha = '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto(d.fecha))) fecha = Utilities.parseDate(d.fecha + ' 12:00', tz, 'yyyy-MM-dd HH:mm');
  const modalidad = d.modalidad === 'Presencial' ? 'Presencial' : 'Zoom';
  const estado = d.estado === 'Pausada' ? 'Pausada' : 'Activa';

  let numero, codigo = String(d.codigo || '').toLowerCase();
  if (codigo) {
    const fila = buscarFila(codigo);
    if (!fila) throw new Error('No encontré esa reunión en la planilla.');
    numero = fila.numero;
  } else {
    codigo = codigoNuevo();
    numero = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(numero, C.codigo + 1, 1, 2).setValues([[codigo, link(codigo)]]);
    sh.getRange(numero, C.creada + 1).setValue(new Date());
  }
  sh.getRange(numero, C.estado + 1, 1, 8).setValues([[
    estado, limpiar(d.nombre), fecha, limpiar(d.hora), modalidad,
    limpiar(d.zoom), limpiar(d.lugar), limpiar(d.direccion)
  ]]);
  sh.getRange(numero, C.notas + 1).setValue(limpiar(d.notas));
  CacheService.getScriptCache().remove('r:' + codigo);
  return filaParaPanel(sh.getRange(numero, 1, 1, ENCABEZADOS.length).getValues()[0]);
}

/* ---------- edición a mano en la planilla ----------
   Si escribís un Nombre en una fila sin código, se crean solos el código y el link.
   Cualquier cambio borra la copia rápida de esa reunión, así el cliente ve lo nuevo. */

function onEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== H_REU || e.range.getRow() < 2) return;
  const desde = e.range.getRow();
  const filas = e.range.getNumRows();
  const valores = sh.getRange(desde, 1, filas, ENCABEZADOS.length).getValues();
  valores.forEach(function (v, i) {
    let codigo = texto(v[C.codigo]);
    if (!codigo && texto(v[C.nombre])) {
      codigo = codigoNuevo();
      sh.getRange(desde + i, C.codigo + 1, 1, 3).setValues([[codigo, link(codigo), texto(v[C.estado]) || 'Activa']]);
      if (!texto(v[C.modalidad])) sh.getRange(desde + i, C.modalidad + 1).setValue('Zoom');
      sh.getRange(desde + i, C.creada + 1).setValue(new Date());
    }
    if (codigo) CacheService.getScriptCache().remove('r:' + codigo);
  });
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Reuniones')
    .addItem('Crear clave nueva del panel', 'menuClave')
    .addToUi();
}

function menuClave() {
  const ui = SpreadsheetApp.getUi();
  const seguir = ui.alert('Clave del panel', 'Si creás una clave nueva, la anterior deja de funcionar en todos los celulares. ¿Seguís?', ui.ButtonSet.YES_NO);
  if (seguir !== ui.Button.YES) return;
  ui.alert('Clave del panel', 'Copiala ahora, no se vuelve a mostrar:\n\n' + crearClave(), ui.ButtonSet.OK);
}

/* ---------- instalación ---------- */

function setup() {
  const ss = SpreadsheetApp.getActive();

  const reu = hoja(H_REU) || ss.insertSheet(H_REU, 0);
  reu.getRange(1, 1, 1, ENCABEZADOS.length).setValues([ENCABEZADOS])
    .setFontWeight('bold').setBackground('#1a1a1a').setFontColor('#e2c9a0');
  AUTOMATICAS.forEach(function (c) { reu.getRange(1, c + 1).setBackground('#7a1f1f').setFontColor('#ffffff'); });
  reu.setFrozenRows(1);
  reu.getRange('A2:A').setNumberFormat('@');
  reu.getRange('E2:E').setNumberFormat('dd/mm/yyyy');
  reu.getRange('F2:F').setNumberFormat('@');
  reu.getRange('K2:L').setNumberFormat('dd/mm/yyyy hh:mm');
  reu.getRange('C2:C').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Activa', 'Pausada'], true).build());
  reu.getRange('G2:G').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Zoom', 'Presencial'], true).build());
  reu.getRange('E2:E').setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  [110, 260, 80, 140, 95, 70, 95, 240, 160, 220, 120, 120, 200].forEach(function (w, i) { reu.setColumnWidth(i + 1, w); });

  const res = hoja(H_RES) || ss.insertSheet(H_RES);
  res.getRange(1, 1, 1, PREGUNTAS.length + 3).setValues([['Recibida', 'Código', 'Nombre'].concat(PREGUNTAS)])
    .setFontWeight('bold').setBackground('#1a1a1a').setFontColor('#e2c9a0').setWrap(true);
  res.setFrozenRows(1);
  res.setFrozenColumns(3);

  const cfg = hoja(H_CFG) || ss.insertSheet(H_CFG);
  if (cfg.getLastRow() < 2) {
    cfg.getRange(1, 1, 3, 2).setValues([
      ['Dato', 'Valor'],
      ['Dominio', 'pixelsfotografiayvideo.com'],
      ['WhatsApp', '5493512518671']
    ]);
    cfg.getRange(1, 1, 1, 2).setFontWeight('bold');
    cfg.getRange('B2:B').setNumberFormat('@');
    cfg.setColumnWidth(1, 120);
    cfg.setColumnWidth(2, 260);
  }

  // borra la hoja vacía que trae la planilla nueva
  ss.getSheets().forEach(function (s) {
    if ([H_REU, H_RES, H_CFG].indexOf(s.getName()) < 0 && s.getLastRow() === 0) ss.deleteSheet(s);
  });

  if (!PropertiesService.getScriptProperties().getProperty(PROP_CLAVE)) {
    console.log('CLAVE DEL PANEL (copiala, no se vuelve a mostrar): ' + crearClave());
  } else {
    console.log('La planilla ya tenía clave. Para crear otra: menú Reuniones → Crear clave nueva del panel.');
  }
}

/* ---------- clave ---------- */

function crearClave() {
  const bytes = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  let clave = '';
  for (let i = 0; i < 12; i++) {
    if (i && i % 4 === 0) clave += '-';
    clave += LETRAS[parseInt(bytes.substr(i * 2, 2), 16) % LETRAS.length];
  }
  PropertiesService.getScriptProperties().setProperty(PROP_CLAVE, huella(clave));
  return clave;
}

function huella(clave) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, clave, Utilities.Charset.UTF_8));
}

function claveCorrecta(clave) {
  const guardada = PropertiesService.getScriptProperties().getProperty(PROP_CLAVE);
  return !!guardada && typeof clave === 'string' && huella(clave.trim().toLowerCase()) === guardada;
}

/* ---------- utilidades ---------- */

function hoja(nombre) {
  return SpreadsheetApp.getActive().getSheetByName(nombre);
}

function buscarFila(codigo) {
  const sh = hoja(H_REU);
  const ultima = sh.getLastRow();
  if (ultima < 2) return null;
  const valores = sh.getRange(2, 1, ultima - 1, ENCABEZADOS.length).getValues();
  for (let i = 0; i < valores.length; i++) {
    if (texto(valores[i][C.codigo]).toLowerCase() === codigo) return { numero: i + 2, valores: valores[i] };
  }
  return null;
}

function codigoNuevo() {
  const sh = hoja(H_REU);
  const usados = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return texto(r[0]); }) : [];
  let codigo;
  do {
    const azar = Utilities.getUuid().replace(/-/g, '');
    codigo = '';
    for (let i = 0; i < 8; i++) codigo += LETRAS[parseInt(azar.substr(i * 2, 2), 16) % LETRAS.length];
  } while (usados.indexOf(codigo) >= 0);
  return codigo;
}

function link(codigo) {
  const dominio = texto(config().Dominio).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return 'https://' + dominio + '/reunion/' + codigo;
}

function config() {
  const sh = hoja(H_CFG);
  const salida = {};
  if (!sh || sh.getLastRow() < 2) return salida;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { salida[texto(r[0])] = r[1]; });
  return salida;
}

// "Miércoles 12 de diciembre · 18:30 hs"
function cuando(fecha, hora) {
  let dia = '';
  if (fecha instanceof Date) {
    dia = DIAS[Number(formatear(fecha, 'u'))] + ' ' + formatear(fecha, 'd') + ' de ' + MESES[Number(formatear(fecha, 'M'))];
  } else {
    dia = texto(fecha);
  }
  const h = horaTexto(hora);
  return [dia, h ? h + ' hs' : ''].filter(Boolean).join(' · ');
}

function fechaISO(fecha) {
  return fecha instanceof Date ? formatear(fecha, 'yyyy-MM-dd') : '';
}

function horaTexto(hora) {
  if (hora instanceof Date) return formatear(hora, 'HH:mm');
  return texto(hora).replace(/\s*hs?\.?$/i, '');
}

function formatear(fecha, patron) {
  return Utilities.formatDate(fecha, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), patron);
}

function texto(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

// corta textos larguísimos y evita que algo escrito con "=" se vuelva una fórmula
function limpiar(v) {
  const t = texto(v).slice(0, 3000);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function responder(obj) {
  return responderTexto(JSON.stringify(obj));
}

function responderTexto(json) {
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
