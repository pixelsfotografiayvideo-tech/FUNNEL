/* Página de reunión de XV: lee el código de la dirección (/xv/<codigo>),
   pide los datos a la planilla y completa la página. */
(function () {
  'use strict';

  var API = window.REUNIONES_API;
  var WHATSAPP_RESPALDO = '5493512518671'; // por si la planilla no trae el número

  var PREGUNTAS = [
    { label: '👑 SOBRE LA QUINCEAÑERA Y LA FAMILIA', id: null },
    { label: '1. Nombre de la quinceañera', id: 'q1' },
    { label: '2. Nombre de mamá y papá', id: 'q2' },
    { label: '3. Composición familiar', id: 'q3' },
    { label: '4. Mascotas', id: 'q4' },
    { label: '🎉 SOBRE LA FIESTA', id: null },
    { label: '5. Color del vestido', id: 'q5' },
    { label: '6. Temática de la fiesta', id: 'q6' },
    { label: '7. Artista / música favorita', id: 'q7' },
    { label: '8. Canción que no puede faltar', id: 'q8' },
    { label: '✨ LO MÁS IMPORTANTE', id: null },
    { label: '9. ¿Qué les hace más ilusión?', id: 'q9' },
    { label: '10. ¿Qué les genera nervios?', id: 'q10' },
    { label: '11. ¿Qué buscan en un fotógrafo?', id: 'q11' },
    { label: '12. Fiesta de 15 que les encantó', id: 'q12' },
    { label: '13. ¿Qué quieren sentir en 10 años?', id: 'q13' }
  ];
  var CAMPOS = PREGUNTAS.filter(function (p) { return p.id; }).map(function (p) { return p.id; });

  var $ = function (id) { return document.getElementById(id); };
  var codigo = (location.pathname.split('/').filter(Boolean)[1] || '').toLowerCase();
  var datos = null;
  var BORRADOR = 'xv-borrador-' + codigo;

  function mostrarEstado(texto) {
    document.body.classList.remove('cargando');
    document.body.classList.add('sin-datos');
    $('estadoTexto').textContent = texto;
  }

  function completar(d) {
    datos = d;
    document.title = 'Reunión · ' + d.nombre + ' · Marcos Reyes Fotografía · XV Años';
    $('rNombre').textContent = d.nombre;
    $('rCuando').textContent = d.cuando || 'A confirmar';

    var boton = $('rBoton');
    if (d.modalidad === 'Presencial') {
      $('rLugar').textContent = d.lugar ? 'Reunión en ' + d.lugar : 'Reunión presencial';
      if (d.direccion) {
        $('rDireccion').textContent = d.direccion;
        $('rDireccion').hidden = false;
        boton.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([d.lugar, d.direccion].filter(Boolean).join(', '));
        $('rBotonTexto').textContent = 'CÓMO LLEGAR';
        boton.hidden = false;
      }
    } else {
      $('rLugar').textContent = 'Reunión por Zoom';
      if (/^https?:\/\//i.test(d.zoom)) {
        boton.href = d.zoom;
        $('rBotonTexto').textContent = 'UNIRSE A ZOOM';
        boton.hidden = false;
      }
    }

    recuperarBorrador();
    document.body.classList.remove('cargando');
    activarAnimaciones();
  }

  function activarAnimaciones() {
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach(function (el) { obs.observe(el); });
  }

  /* ---------- borrador local: se guarda en el dispositivo al instante, sin esperar a nadie ---------- */

  function guardarBorrador() {
    try {
      var b = {};
      CAMPOS.forEach(function (id) { b[id] = $(id).value; });
      localStorage.setItem(BORRADOR, JSON.stringify(b));
    } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }

  function recuperarBorrador() {
    try {
      var b = JSON.parse(localStorage.getItem(BORRADOR) || '{}');
      CAMPOS.forEach(function (id) { if (b[id]) $(id).value = b[id]; });
    } catch (e) { /* nada guardado */ }
  }

  var espera;
  document.addEventListener('input', function (e) {
    if (!e.target.matches('.q-input, .q-textarea')) return;
    clearTimeout(espera);
    espera = setTimeout(guardarBorrador, 400);
  });

  /* ---------- enviar: guarda todo en la planilla de una vez y abre WhatsApp ---------- */

  function enviar() {
    var q1 = $('q1');
    if (!q1.value.trim()) {
      q1.classList.add('error');
      q1.focus();
      return;
    }
    q1.classList.remove('error');

    var respuestas = CAMPOS.map(function (id) { return $(id).value.trim(); });

    // 1. a la planilla, en un solo pedido; sigue aunque se abra WhatsApp
    try {
      fetch(API, {
        method: 'POST',
        mode: 'no-cors',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ accion: 'responder', codigo: codigo, respuestas: respuestas })
      }).catch(function () { /* WhatsApp igual lleva todo */ });
    } catch (e) { /* idem */ }

    // 2. WhatsApp, como siempre
    var msg = '✨ *ENCUESTA PRE-REUNIÓN XV · PIXELS FOTOGRAFÍA* ✨\n';
    msg += '_Reunión de ' + datos.nombre + ' (' + codigo + ')_\n\n';
    PREGUNTAS.forEach(function (p) {
      if (!p.id) { msg += '*' + p.label + '*\n'; return; }
      var val = $(p.id).value.trim();
      msg += '*' + p.label + '*\n' + (val || '-') + '\n\n';
    });
    msg += '─────────────────────\n_Enviado desde la página de reunión_';

    var numero = (datos.whatsapp || WHATSAPP_RESPALDO).replace(/\D/g, '');
    window.open('https://wa.me/' + numero + '?text=' + encodeURIComponent(msg), '_blank');

    var aviso = document.querySelector('.send-ok');
    if (!aviso) {
      aviso = document.createElement('p');
      aviso.className = 'send-ok';
      aviso.setAttribute('role', 'status');
      $('enviar').insertAdjacentElement('afterend', aviso);
    }
    aviso.textContent = '¡Gracias! Si WhatsApp no se abrió, tocá el botón otra vez.';
  }

  /* ---------- arranque ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    $('enviar').addEventListener('click', enviar);

    if (!/^[a-z0-9]{8}$/.test(codigo)) return mostrarEstado('Este link no es válido. Pedile a Marcos uno nuevo.');
    if (!API || API.indexOf('/exec') < 0) return mostrarEstado('Falta configurar la planilla.');

    var corte = new AbortController();
    var reloj = setTimeout(function () { corte.abort(); }, 15000);
    fetch(API + '?codigo=' + encodeURIComponent(codigo), { signal: corte.signal })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        clearTimeout(reloj);
        if (d.ok && d.tipo === 'XV') return completar(d);
        mostrarEstado(d.pausada
          ? 'Esta reunión no está disponible por ahora. Escribile a Marcos si tenés dudas.'
          : 'No encontramos esta reunión. Revisá el link o pedile a Marcos uno nuevo.');
      })
      .catch(function () {
        clearTimeout(reloj);
        mostrarEstado('No pudimos cargar la página. Revisá tu conexión y recargá.');
      });
  });
})();
