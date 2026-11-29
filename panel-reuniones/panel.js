/* Panel de reuniones: crea y edita reuniones en la planilla.
   No guarda campo por campo: todo viaja junto al tocar "Guardar". */
(function () {
  'use strict';

  var API = window.REUNIONES_API;
  var LLAVE = 'panel-reuniones-clave';
  var $ = function (id) { return document.getElementById(id); };
  var reuniones = [];
  var actual = null; // reunión abierta en el formulario (null = nueva)

  /* ---------- comunicación con la planilla ---------- */

  function pedir(accion, datos) {
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: accion, clave: leerClave(), datos: datos || {} })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res.clave) { borrarClave(); mostrar('vEntrar'); throw new Error('Clave incorrecta.'); }
      if (!res.ok) throw new Error(res.error || 'No se pudo completar. Probá de nuevo.');
      return res.datos;
    });
  }

  function leerClave() { try { return localStorage.getItem(LLAVE) || ''; } catch (e) { return memoria || ''; } }
  var memoria = '';
  function guardarClave(c) { memoria = c; try { localStorage.setItem(LLAVE, c); } catch (e) {} }
  function borrarClave() { memoria = ''; try { localStorage.removeItem(LLAVE); } catch (e) {} }

  /* ---------- vistas ---------- */

  function mostrar(id) {
    ['vEntrar', 'vLista', 'vForm'].forEach(function (v) { $(v).hidden = v !== id; });
    $('salir').hidden = id === 'vEntrar';
    window.scrollTo(0, 0);
  }

  function velo(si) { $('velo').hidden = !si; }

  var relojAviso;
  function aviso(texto, mal) {
    var a = $('aviso');
    a.textContent = texto;
    a.className = 'aviso' + (mal ? ' mal' : '');
    a.hidden = false;
    clearTimeout(relojAviso);
    relojAviso = setTimeout(function () { a.hidden = true; }, 3500);
  }

  /* ---------- lista ---------- */

  function cargarLista() {
    velo(true);
    return pedir('listar').then(function (datos) {
      reuniones = datos;
      pintarLista();
      mostrar('vLista');
    }).catch(function (e) { aviso(e.message, true); }).finally(function () { velo(false); });
  }

  function pintarLista() {
    var filtro = $('buscar').value.trim().toLowerCase();
    var cont = $('lista');
    cont.textContent = '';
    var visibles = reuniones.filter(function (r) { return r.nombre.toLowerCase().indexOf(filtro) >= 0; });
    if (!visibles.length) {
      var v = document.createElement('p');
      v.className = 'vacio';
      v.textContent = reuniones.length ? 'No hay reuniones con ese nombre.' : 'Todavía no hay reuniones. Tocá "+ Nueva".';
      cont.appendChild(v);
      return;
    }
    visibles.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'item';
      var izq = document.createElement('div');
      var n = document.createElement('div'); n.className = 'item-nombre'; n.textContent = r.nombre;
      var s = document.createElement('div'); s.className = 'item-sub';
      s.textContent = [r.cuando || 'Sin fecha', r.modalidad === 'Presencial' ? (r.lugar || 'Presencial') : 'Zoom'].join(' · ');
      izq.appendChild(n); izq.appendChild(s);
      var chips = document.createElement('div'); chips.className = 'chips';
      if (r.tipo === 'XV') chips.appendChild(chip('XV', ''));
      if (r.estado === 'Pausada') chips.appendChild(chip('Pausada', 'pausa'));
      chips.appendChild(r.respondio ? chip('Respondió', 'ok') : chip('Sin respuestas', ''));
      b.appendChild(izq); b.appendChild(chips);
      b.addEventListener('click', function () { abrirForm(r); });
      cont.appendChild(b);
    });
  }

  function chip(texto, clase) {
    var c = document.createElement('span');
    c.className = 'chip ' + clase;
    c.textContent = texto;
    return c;
  }

  /* ---------- formulario ---------- */

  function abrirForm(r) {
    actual = r || null;
    var f = $('fReunion');
    f.reset();
    Array.prototype.forEach.call(f.querySelectorAll('input[name=tipo]'), function (i) { i.disabled = !!r; });
    $('formTitulo').innerHTML = r ? 'Editar <em>reunión</em>' : 'Nueva <em>reunión</em>';
    if (r) {
      f.querySelector('input[name=tipo][value="' + (r.tipo || 'Boda') + '"]').checked = true;
      f.nombre.value = r.nombre;
      f.fecha.value = r.fecha;
      f.hora.value = /^\d{1,2}:\d{2}$/.test(r.hora) ? r.hora.padStart(5, '0') : '';
      f.querySelector('input[value="' + r.modalidad + '"]').checked = true;
      f.zoom.value = r.zoom;
      f.lugar.value = r.lugar;
      f.direccion.value = r.direccion;
      f.notas.value = r.notas;
      f.pausada.checked = r.estado === 'Pausada';
      mostrarListo(r);
    } else {
      $('listo').hidden = true;
    }
    cambiarModalidad();
    mostrar('vForm');
    if (!r) f.nombre.focus();
  }

  function cambiarModalidad() {
    var presencial = $('fReunion').querySelector('input[name=modalidad]:checked').value === 'Presencial';
    $('bZoom').hidden = presencial;
    $('bPresencial').hidden = !presencial;
  }

  function guardar(e) {
    e.preventDefault();
    var f = $('fReunion');
    if (!f.nombre.value.trim()) {
      f.nombre.classList.add('error');
      f.nombre.focus();
      return aviso('Falta el nombre.', true);
    }
    f.nombre.classList.remove('error');
    var modalidad = f.querySelector('input[name=modalidad]:checked').value;
    if (modalidad === 'Zoom' && f.zoom.value.trim() && !/^https?:\/\//i.test(f.zoom.value.trim())) {
      return aviso('El link de Zoom tiene que empezar con https://', true);
    }

    var datos = {
      codigo: actual ? actual.codigo : '',
      tipo: actual ? (actual.tipo || 'Boda') : f.querySelector('input[name=tipo]:checked').value,
      nombre: f.nombre.value.trim(),
      fecha: f.fecha.value,
      hora: f.hora.value,
      modalidad: modalidad,
      zoom: f.zoom.value.trim(),
      lugar: f.lugar.value.trim(),
      direccion: f.direccion.value.trim(),
      notas: f.notas.value.trim(),
      estado: f.pausada.checked ? 'Pausada' : 'Activa'
    };

    $('guardar').disabled = true;
    velo(true);
    pedir('guardar', datos).then(function (r) {
      var i = reuniones.findIndex(function (x) { return x.codigo === r.codigo; });
      if (i >= 0) reuniones[i] = r; else reuniones.unshift(r);
      actual = r;
      $('formTitulo').innerHTML = 'Editar <em>reunión</em>';
      mostrarListo(r);
      aviso('Guardado.');
      $('listo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function (err) { aviso(err.message, true); })
      .finally(function () { velo(false); $('guardar').disabled = false; });
  }

  function mostrarListo(r) {
    $('linkTexto').textContent = r.link;
    $('abrir').href = r.link;
    var texto = '¡Hola ' + r.nombre + '! Te dejo la página de nuestra reunión, con todos los datos y una encuesta para completar antes: ' + r.link;
    $('compartir').href = 'https://wa.me/?text=' + encodeURIComponent(texto);
    $('respondio').textContent = r.respondio ? 'Respondió la encuesta: ' + r.respondio : 'Todavía no respondió la encuesta.';
    $('verResp').hidden = !r.respondio;
    $('verResp').textContent = 'Ver respuestas';
    $('respuestas').hidden = true;
    $('respuestas').textContent = '';
    $('listo').hidden = false;
  }

  function verRespuestas() {
    var cont = $('respuestas');
    if (!cont.hidden) { cont.hidden = true; $('verResp').textContent = 'Ver respuestas'; return; }
    velo(true);
    pedir('respuestas', { codigo: actual.codigo }).then(function (res) {
      cont.textContent = '';
      if (!res.items.length) {
        var vacio = document.createElement('p');
        vacio.className = 'nota';
        vacio.textContent = 'No encontré las respuestas en la planilla.';
        cont.appendChild(vacio);
      } else {
        var fecha = document.createElement('p');
        fecha.className = 'resp-fecha';
        fecha.textContent = 'Recibidas: ' + res.cuando;
        cont.appendChild(fecha);
        res.items.forEach(function (it) {
          var bloque = document.createElement('div');
          var p = document.createElement('div'); p.className = 'resp-p'; p.textContent = it.pregunta;
          var r = document.createElement('div'); r.className = 'resp-r' + (it.respuesta ? '' : ' vacia'); r.textContent = it.respuesta || '—';
          bloque.appendChild(p); bloque.appendChild(r);
          cont.appendChild(bloque);
        });
      }
      cont.hidden = false;
      $('verResp').textContent = 'Ocultar respuestas';
    }).catch(function (err) { aviso(err.message, true); })
      .finally(function () { velo(false); });
  }

  function copiar() {
    var link = $('linkTexto').textContent;
    var listo = function () { aviso('Link copiado.'); };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(link).then(listo, function () { copiarViejo(link); listo(); });
    } else { copiarViejo(link); listo(); }
  }

  function copiarViejo(t) {
    var a = document.createElement('textarea');
    a.value = t; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); } catch (e) {}
    a.remove();
  }

  /* ---------- arranque ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    if (!API || API.indexOf('/exec') < 0) {
      mostrar('vEntrar');
      return aviso('Falta pegar la URL de la planilla en /reunion/config.js', true);
    }

    $('fEntrar').addEventListener('submit', function (e) {
      e.preventDefault();
      guardarClave($('clave').value.trim().toLowerCase());
      velo(true);
      pedir('entrar').then(function () { $('clave').value = ''; return cargarLista(); })
        .catch(function (err) { aviso(err.message, true); velo(false); });
    });
    $('salir').addEventListener('click', function () { borrarClave(); mostrar('vEntrar'); });
    $('nueva').addEventListener('click', function () { abrirForm(null); });
    $('volver').addEventListener('click', function () { pintarLista(); mostrar('vLista'); });
    $('buscar').addEventListener('input', pintarLista);
    $('fReunion').addEventListener('submit', guardar);
    $('fReunion').addEventListener('change', function (e) { if (e.target.name === 'modalidad') cambiarModalidad(); });
    $('copiar').addEventListener('click', copiar);
    $('verResp').addEventListener('click', verRespuestas);

    if (leerClave()) cargarLista(); else mostrar('vEntrar');
  });
})();
