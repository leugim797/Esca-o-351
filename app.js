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

  // Respuestas con voto (las saltadas no cuentan)
  function contarRespondidas() {
    return respuestas.filter(function (respuesta) { return respuesta && respuesta.voto !== 'saltar'; }).length;
  }

  function crearElemento(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  // Ranking: los empatados (mismo %) comparten puesto; los partidos sin % van al final sin puesto
  function pintarRanking() {
    const lista = document.getElementById('rankingPartidos');
    lista.textContent = '';
    let puesto = 0;
    let porcentajeAnterior = null;
    Calculo.calcularResultados(datos.preguntas, respuestas).forEach(function (resultado, posicion) {
      const fila = document.createElement('li');
      const nombre = crearElemento('span', 'nombre', resultado.partido);
      if (resultado.empatado) nombre.appendChild(crearElemento('span', 'etiqueta', '= empate'));
      if (resultado.porcentaje !== null && resultado.porcentaje !== porcentajeAnterior) puesto = posicion + 1;
      porcentajeAnterior = resultado.porcentaje;
      const barra = document.createElement('i');
      barra.style.setProperty('--p', (resultado.porcentaje || 0) + '%');
      barra.setAttribute('aria-hidden', 'true');
      let detalle;
      if (resultado.comparadas === 0) detalle = crearElemento('small', 'pocas', '⚠ Sin preguntas comparadas');
      else if (resultado.pocasComparables) {
        detalle = crearElemento('small', 'pocas', '⚠ Solo ' + resultado.comparadas + ' pregunta' +
          (resultado.comparadas === 1 ? '' : 's') + ' comparada' + (resultado.comparadas === 1 ? '' : 's'));
      } else detalle = crearElemento('small', '', resultado.comparadas + ' preguntas comparadas');
      fila.append(
        crearElemento('span', 'pos', resultado.porcentaje === null ? '–' : puesto + '.º'),
        nombre,
        crearElemento('span', 'pc', resultado.porcentaje === null ? '' : resultado.porcentaje + ' %'),
        barra, detalle);
      lista.appendChild(fila);
    });
  }

  // Detalle: lo que respondí, lo que votó cada partido y si coincidimos (misma regla que calculo.js)
  const TEXTO_RESPUESTA = { 'a favor': '✓ A favor', 'en contra': '✗ En contra', 'abstención': '— Me abstendría' };
  const TEXTO_VOTO = { 'a favor': 'A favor', 'en contra': 'En contra', 'abstención': 'Abstención', 'empate': 'Empate', 'no estaba': 'No estaba' };

  function filaVotoPartido(partido, voto, respuesta) {
    const fila = document.createElement('li');
    const columnaVoto = crearElemento('span', voto.voto === 'no estaba' ? 'nc' : '', TEXTO_VOTO[voto.voto] || voto.voto);
    // "dividido" se dice con texto, no solo con color
    if (voto.dividido) columnaVoto.append(' ', crearElemento('span', 'secundario', '(dividido)'));
    let clase, texto;
    if (voto.voto === 'no estaba' || voto.voto === 'empate') { clase = 'nc'; texto = '— No cuenta'; }
    else if (voto.voto === respuesta.voto) { clase = 'si'; texto = '✓ Coincide'; }
    else if (voto.voto === 'abstención' || respuesta.voto === 'abstención') { clase = 'no'; texto = '½ En parte'; }
    else { clase = 'no'; texto = '✗ No coincide'; }
    fila.append(crearElemento('span', '', partido), columnaVoto, crearElemento('span', clase, texto));
    return fila;
  }

  function tarjetaDetalle(pregunta, respuesta) {
    const tarjeta = crearElemento('article', 'tarjeta');
    tarjeta.append(
      crearElemento('p', 'secundario', pregunta.tema + ' (' + pregunta.legislatura + '), ' + formatearFecha(pregunta.fecha)),
      crearElemento('h2', '', pregunta.enunciado));
    const tuRespuesta = crearElemento('p', '', 'Tú: ');
    if (!respuesta || respuesta.voto === 'saltar') {
      tuRespuesta.append(crearElemento('b', '', 'Saltaste esta pregunta'), '; no cuenta para el resultado.');
      tarjeta.appendChild(tuRespuesta);
      return tarjeta;
    }
    tuRespuesta.append(crearElemento('b', '', TEXTO_RESPUESTA[respuesta.voto]), ', te importa ' + respuesta.importancia);
    const lista = crearElemento('ul', 'votos');
    Object.keys(pregunta.votos).forEach(function (partido) {
      lista.appendChild(filaVotoPartido(partido, pregunta.votos[partido], respuesta));
    });
    const enlace = crearElemento('a', '', 'Ver la votación en congreso.es');
    enlace.href = pregunta.enlace;
    enlace.target = '_blank';
    enlace.rel = 'noopener noreferrer';
    tarjeta.append(tuRespuesta, lista, enlace);
    return tarjeta;
  }

  // Pinta las tarjetas del tema elegido ('' = todos) y actualiza contador y botón "Quitar filtro"
  function pintarDetalle(tema) {
    const contenedor = document.getElementById('listaDetalle');
    contenedor.textContent = '';
    let mostradas = 0;
    datos.preguntas.forEach(function (pregunta, posicion) {
      if (tema && pregunta.tema !== tema) return;
      contenedor.appendChild(tarjetaDetalle(pregunta, respuestas[posicion]));
      mostradas += 1;
    });
    const total = datos.preguntas.length;
    document.getElementById('contadorDetalle').textContent = tema
      ? 'Mostrando ' + mostradas + ' de ' + total + ' preguntas'
      : 'Mostrando las ' + total + ' preguntas';
    document.getElementById('botonQuitarFiltro').hidden = !tema;
    document.getElementById('filtroTema').classList.toggle('activo', Boolean(tema));
  }

  // Opciones "Tema (n)" en orden alfabético, más "Todos los temas (total)"
  function rellenarTemas() {
    const selector = document.getElementById('selectTema');
    const cuentas = {};
    datos.preguntas.forEach(function (pregunta) { cuentas[pregunta.tema] = (cuentas[pregunta.tema] || 0) + 1; });
    selector.textContent = '';
    const todos = crearElemento('option', '', 'Todos los temas (' + datos.preguntas.length + ')');
    todos.value = '';
    selector.appendChild(todos);
    Object.keys(cuentas).sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (tema) {
      const opcion = crearElemento('option', '', tema + ' (' + cuentas[tema] + ')');
      opcion.value = tema;
      selector.appendChild(opcion);
    });
    selector.value = '';
  }

  function mostrarDetalle() {
    rellenarTemas();
    pintarDetalle('');
    mostrarPantalla('detalle');
    document.getElementById('tituloDetalle').focus();
  }

  // Cómo se calcula: vuelve a la pantalla desde la que se entró
  let pantallaOrigenCalculo = 'inicio';
  function mostrarCalculo() {
    const visible = Array.prototype.find.call(pantallas, function (pantalla) { return !pantalla.hidden; });
    pantallaOrigenCalculo = visible && visible.id !== 'calculo' ? visible.id : 'inicio';
    mostrarPantalla('calculo');
    document.getElementById('tituloCalculo').focus();
  }
  function salirDeCalculo() {
    if (pantallaOrigenCalculo === 'resultado') mostrarRanking();
    else mostrarPantalla('inicio');
  }

  function mostrarRanking() {
    const respondidas = contarRespondidas();
    const saltadas = datos.preguntas.length - respondidas;
    document.getElementById('resumenResultado').textContent = '';
    const resumen = document.getElementById('resumenResultado');
    resumen.append(crearElemento('strong', '', 'Orientativo. '),
      'Compara tus ' + respondidas + (respondidas === 1 ? ' respuesta' : ' respuestas') + ' (saltaste ' + saltadas + ') con lo que votó cada partido en esas ' +
      datos.preguntas.length + ' votaciones, no con todo su programa. ');
    const enlaceCalculo = crearElemento('button', 'enlace', 'Cómo se calcula');
    enlaceCalculo.addEventListener('click', mostrarCalculo);
    resumen.appendChild(enlaceCalculo);
    pintarRanking();
    // Nota de partidos sin votaciones previas: solo si hay alguno
    const sinVotaciones = Array.isArray(datos.sin_votaciones_previas) ? datos.sin_votaciones_previas : [];
    document.getElementById('listaSinVotaciones').textContent = sinVotaciones.join(', ');
    document.getElementById('notaSinVotaciones').hidden = sinVotaciones.length === 0;
    mostrarPantalla('resultado');
    document.getElementById('tituloResultado').focus();
  }

  // Con menos de 5 respuestas se avisa primero; el usuario decide si ve el resultado igualmente
  function mostrarResultado() {
    const respondidas = contarRespondidas();
    if (respondidas >= 5) { mostrarRanking(); return; }
    document.getElementById('respondidasFiable').textContent = respondidas;
    document.getElementById('totalFiable').textContent = datos.preguntas.length;
    mostrarPantalla('fiable');
    document.getElementById('tituloFiable').focus();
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
  function volverALasPreguntas() {
    if (datos.preguntas.length > 0) mostrarPregunta(datos.preguntas.length - 1);
    else mostrarPantalla('inicio');
  }
  document.getElementById('botonVolverPreguntas').addEventListener('click', volverALasPreguntas);
  document.getElementById('botonVolverPreguntasFiable').addEventListener('click', volverALasPreguntas);
  document.getElementById('botonVerDetalle').addEventListener('click', mostrarDetalle);
  document.getElementById('botonVolverResultado').addEventListener('click', mostrarRanking);
  document.getElementById('enlaceCalculoInicio').addEventListener('click', mostrarCalculo);
  document.getElementById('botonAtrasCalculo').addEventListener('click', salirDeCalculo);
  document.getElementById('botonVolverCalculo').addEventListener('click', salirDeCalculo);
  // El filtro se aplica al cambiar; "Quitar filtro" devuelve el foco al select
  document.getElementById('selectTema').addEventListener('change', function (evento) {
    pintarDetalle(evento.target.value);
  });
  document.getElementById('botonQuitarFiltro').addEventListener('click', function () {
    const selector = document.getElementById('selectTema');
    selector.value = '';
    pintarDetalle('');
    selector.focus();
  });
  document.getElementById('botonVerIgualmente').addEventListener('click', mostrarRanking);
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
      document.getElementById('tituloError').focus();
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
