// Escaño 351: carga de preguntas, estado en sessionStorage y pantallas Inicio, Pregunta y Resultado (marcador).
(function () {
  'use strict';

  // Claves de sessionStorage: respuestas en el formato de ejemplo.respuestas (una por pregunta; null = sin responder)
  const CLAVE_RESPUESTAS = 'escano351.respuestas';
  const CLAVE_ORIGEN = 'escano351.origen';
  const DATOS_POR_DEFECTO = 'datos/preguntas.json';
  // Solo se aceptan los ejemplos de la carpeta de la app: nunca una dirección externa
  const RUTA_EJEMPLO = /^ejemplo\/[a-z-]+\.json$/;

  let datos = null;
  let respuestas = [];
  let indice = 0;
  let importancia = 'normal';

  const pantallas = document.querySelectorAll('.pantalla');
  const botonEmpezar = document.getElementById('botonEmpezar');
  const botonAtras = document.getElementById('botonAtras');
  const botonesAyuda = [document.getElementById('botonQueSeVotaba'), document.getElementById('botonExplicamelo')];
  const panelAyuda = document.getElementById('panelAyuda');
  const botonesImportancia = document.querySelectorAll('[data-importancia]');
  const botonesRespuesta = document.querySelectorAll('[data-voto]');

  // sessionStorage puede estar bloqueado: la app sigue funcionando, solo sin conservar al recargar
  function leerAlmacen(clave) {
    try { return sessionStorage.getItem(clave); } catch (error) { return null; }
  }
  function escribirAlmacen(clave, valor) {
    try { sessionStorage.setItem(clave, valor); } catch (error) { /* sin almacenamiento */ }
  }
  function borrarAlmacen() {
    try { sessionStorage.removeItem(CLAVE_RESPUESTAS); sessionStorage.removeItem(CLAVE_ORIGEN); } catch (error) { /* nada */ }
  }

  function mostrarPantalla(id) {
    pantallas.forEach(function (pantalla) { pantalla.hidden = pantalla.id !== id; });
    window.scrollTo(0, 0);
  }

  function respuestaValida(respuesta) {
    if (!respuesta) return false;
    if (respuesta.voto === 'saltar') return true;
    return ['a favor', 'en contra', 'abstención'].indexOf(respuesta.voto) !== -1 &&
      ['poco', 'normal', 'mucho'].indexOf(respuesta.importancia) !== -1;
  }

  // Una entrada por pregunta; lo que no sea una respuesta válida cuenta como sin responder
  function normalizarRespuestas(lista) {
    const resultado = [];
    for (let posicion = 0; posicion < datos.preguntas.length; posicion++) {
      const respuesta = Array.isArray(lista) ? lista[posicion] : null;
      resultado.push(respuestaValida(respuesta) ? respuesta : null);
    }
    return resultado;
  }

  function guardarRespuestas() {
    escribirAlmacen(CLAVE_RESPUESTAS, JSON.stringify(respuestas));
  }

  function formatearFecha(fechaIso) {
    const fecha = new Date(fechaIso + 'T00:00:00Z');
    if (isNaN(fecha)) return fechaIso;
    return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  // Carga preguntas.json (o el ejemplo pedido en ?datos=) y restaura o precarga las respuestas
  async function cargarDatos() {
    const pedido = new URLSearchParams(location.search).get('datos');
    const esEjemplo = RUTA_EJEMPLO.test(pedido || '');
    const ruta = esEjemplo ? 'datos/' + pedido : DATOS_POR_DEFECTO;
    const respuesta = await fetch(ruta);
    if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
    const contenido = await respuesta.json();
    if (!contenido || !Array.isArray(contenido.preguntas)) throw new Error('JSON sin preguntas');
    datos = contenido;

    // Un ejemplo precarga sus respuestas una sola vez: al recargar manda lo que ya haya cambiado el usuario
    if (esEjemplo && leerAlmacen(CLAVE_ORIGEN) !== pedido) {
      escribirAlmacen(CLAVE_ORIGEN, pedido);
      respuestas = normalizarRespuestas(contenido.ejemplo && contenido.ejemplo.respuestas);
      guardarRespuestas();
    } else if (!esEjemplo && leerAlmacen(CLAVE_ORIGEN)) {
      borrarAlmacen();
      respuestas = normalizarRespuestas(null);
    } else {
      let guardadas = null;
      try { guardadas = JSON.parse(leerAlmacen(CLAVE_RESPUESTAS)); } catch (error) { guardadas = null; }
      respuestas = normalizarRespuestas(guardadas);
    }
  }

  function primeraSinResponder() {
    const posicion = respuestas.findIndex(function (respuesta) { return !respuesta; });
    return posicion === -1 ? 0 : posicion;
  }

  function mostrarResultado() {
    const respondidas = respuestas.filter(function (respuesta) { return respuesta && respuesta.voto !== 'saltar'; }).length;
    document.getElementById('resumenResultado').textContent =
      'Has respondido ' + respondidas + ' de ' + datos.preguntas.length + ' preguntas.';
    mostrarPantalla('resultado');
    document.getElementById('tituloResultado').focus();
  }

  function cerrarAyuda() {
    botonesAyuda.forEach(function (boton) {
      boton.setAttribute('aria-expanded', 'false');
      boton.textContent = boton.dataset.texto;
    });
    panelAyuda.hidden = true;
  }

  // Solo una ayuda abierta a la vez; pulsar la abierta la cierra
  function alternarAyuda(boton, texto) {
    const estabaAbierta = boton.getAttribute('aria-expanded') === 'true';
    cerrarAyuda();
    if (estabaAbierta) return;
    boton.setAttribute('aria-expanded', 'true');
    boton.textContent = boton.dataset.texto + ' ▴';
    panelAyuda.textContent = texto;
    panelAyuda.hidden = false;
  }

  function marcarImportancia() {
    botonesImportancia.forEach(function (boton) {
      boton.setAttribute('aria-pressed', String(boton.dataset.importancia === importancia));
    });
  }

  function mostrarPregunta(posicion) {
    indice = posicion;
    const pregunta = datos.preguntas[posicion];
    const anterior = respuestas[posicion];
    importancia = anterior && anterior.importancia ? anterior.importancia : 'normal';
    const total = datos.preguntas.length;

    document.getElementById('temaPregunta').textContent = pregunta.tema + ' (' + pregunta.legislatura + ')';
    document.getElementById('numeroPregunta').textContent = posicion + 1;
    document.getElementById('totalPreguntas').textContent = total;
    const barra = document.getElementById('barraProgreso');
    barra.setAttribute('aria-valuenow', posicion + 1);
    barra.setAttribute('aria-valuemax', total);
    barra.firstElementChild.style.width = ((posicion + 1) / total * 100) + '%';
    document.getElementById('enunciadoPregunta').textContent = pregunta.enunciado;
    cerrarAyuda();
    marcarImportancia();
    botonesRespuesta.forEach(function (boton) {
      boton.setAttribute('aria-pressed', String(Boolean(anterior) && anterior.voto === boton.dataset.voto));
    });
    mostrarPantalla('pregunta');
    document.getElementById('enunciadoPregunta').focus();
  }

  // Responder guarda (con la importancia elegida) y avanza; la última lleva al Resultado
  function responder(voto) {
    respuestas[indice] = voto === 'saltar' ? { voto: 'saltar' } : { voto: voto, importancia: importancia };
    guardarRespuestas();
    if (indice + 1 < datos.preguntas.length) mostrarPregunta(indice + 1);
    else mostrarResultado();
  }

  function empezar() {
    if (datos.preguntas.length === 0) mostrarResultado();
    else mostrarPregunta(primeraSinResponder());
  }

  // Acciones de las pantallas
  botonEmpezar.addEventListener('click', empezar);
  botonAtras.addEventListener('click', function () {
    if (indice > 0) mostrarPregunta(indice - 1);
    else mostrarPantalla('inicio');
  });
  botonesAyuda[0].addEventListener('click', function () {
    alternarAyuda(botonesAyuda[0], datos.preguntas[indice].explicacion);
  });
  botonesAyuda[1].addEventListener('click', function () {
    alternarAyuda(botonesAyuda[1], datos.preguntas[indice].explicame);
  });
  botonesImportancia.forEach(function (boton) {
    boton.addEventListener('click', function () {
      importancia = boton.dataset.importancia;
      marcarImportancia();
    });
  });
  botonesRespuesta.forEach(function (boton) {
    boton.addEventListener('click', function () { responder(boton.dataset.voto); });
  });
  document.getElementById('botonVolverPreguntas').addEventListener('click', function () {
    if (datos.preguntas.length > 0) mostrarPregunta(datos.preguntas.length - 1);
    else mostrarPantalla('inicio');
  });
  document.getElementById('botonRepetir').addEventListener('click', function () {
    respuestas = normalizarRespuestas(null);
    guardarRespuestas();
    mostrarPantalla('inicio');
  });
  document.getElementById('botonReintentar').addEventListener('click', iniciar);

  // Arranque: si falla la carga, se ve el aviso de error y nunca una pantalla vacía
  async function iniciar() {
    botonEmpezar.disabled = true;
    botonEmpezar.textContent = 'Cargando…';
    mostrarPantalla('inicio');
    try {
      await cargarDatos();
    } catch (error) {
      mostrarPantalla('error');
      return;
    }
    document.querySelectorAll('.fechaDatos').forEach(function (campo) {
      campo.textContent = datos.actualizado ? formatearFecha(datos.actualizado) : '';
    });
    botonEmpezar.disabled = false;
    botonEmpezar.textContent = 'Empezar';
  }

  iniciar();
})();
