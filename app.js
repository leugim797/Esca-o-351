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

  // Texto de "preguntas comparadas" de un partido (compartido por el Resultado y la imagen)
  function textoComparadas(resultado) {
    if (resultado.comparadas === 0) return { texto: '⚠ Sin preguntas comparadas', pocas: true };
    if (resultado.pocasComparables) {
      return { texto: '⚠ Solo ' + resultado.comparadas + ' pregunta' + (resultado.comparadas === 1 ? '' : 's') +
        ' comparada' + (resultado.comparadas === 1 ? '' : 's'), pocas: true };
    }
    return { texto: resultado.comparadas + ' preguntas comparadas', pocas: false };
  }

  // Puesto de cada resultado: los empatados (mismo %) lo comparten; sin % no hay puesto (null)
  function calcularPuestos(resultados) {
    let puesto = 0;
    let porcentajeAnterior = null;
    return resultados.map(function (resultado, posicion) {
      if (resultado.porcentaje !== null && resultado.porcentaje !== porcentajeAnterior) puesto = posicion + 1;
      porcentajeAnterior = resultado.porcentaje;
      return resultado.porcentaje === null ? null : puesto;
    });
  }

  // Ranking: los empatados (mismo %) comparten puesto; los partidos sin % van al final sin puesto
  function pintarRanking() {
    const lista = document.getElementById('rankingPartidos');
    lista.textContent = '';
    const resultados = Calculo.calcularResultados(datos.preguntas, respuestas);
    const puestos = calcularPuestos(resultados);
    resultados.forEach(function (resultado, posicion) {
      const puesto = puestos[posicion];
      const fila = document.createElement('li');
      const nombre = crearElemento('span', 'nombre', resultado.partido);
      if (resultado.empatado) nombre.appendChild(crearElemento('span', 'etiqueta', '= empate'));
      const barra = document.createElement('i');
      barra.style.setProperty('--p', (resultado.porcentaje || 0) + '%');
      barra.setAttribute('aria-hidden', 'true');
      const comparadas = textoComparadas(resultado);
      const detalle = crearElemento('small', comparadas.pocas ? 'pocas' : '', comparadas.texto);
      fila.append(
        crearElemento('span', 'pos', puesto === null ? '–' : puesto + '.º'),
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

  // Inicio con el foco en su título, como el resto de pantallas
  function mostrarInicio() {
    mostrarPantalla('inicio');
    document.getElementById('tituloInicio').focus();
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
    else mostrarInicio();
  }

  function mostrarRanking() {
    const respondidas = contarRespondidas();
    const saltadas = datos.preguntas.length - respondidas;
    document.getElementById('resumenResultado').textContent = '';
    const resumen = document.getElementById('resumenResultado');
    resumen.append(crearElemento('strong', '', 'Orientativo. '),
      (respondidas === 1 ? 'Compara tu 1 respuesta' : 'Compara tus ' + respondidas + ' respuestas') + ' (saltaste ' + saltadas + ') con lo que votó cada partido en esas ' +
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

  // Compartir: imagen PNG 1080×1350 pintada en un canvas (medidas de DESIGN-compartir.md, en píxeles del canvas).
  // Solo lleva el ranking: nunca respuestas, importancia ni URL.
  const LIENZO_ANCHO = 1080;
  const LIENZO_ALTO = 1350;
  const MARGEN_IMAGEN = 76; // padding 72 + borde interior 4
  const NOMBRE_ARCHIVO = 'escano-351-resultado.png';
  const botonCompartirImagen = document.getElementById('botonCompartirImagen');
  const botonDescargarImagen = document.getElementById('botonDescargarImagen');
  const lienzoCompartir = document.getElementById('lienzoCompartir');
  const estadoCompartir = document.getElementById('estadoCompartir');
  const errorCompartir = document.getElementById('errorCompartir');

  // Colores leídos de las variables de la hoja: la imagen no lleva ninguno propio
  function leerColores() {
    const estilo = getComputedStyle(document.documentElement);
    const leer = function (nombre) { return estilo.getPropertyValue(nombre).trim(); };
    return { fuente: leer('--fuente'), superficie: leer('--superficie'), borde: leer('--borde'),
      bordeCampo: leer('--borde-campo'), texto: leer('--texto'), secundario: leer('--texto-secundario'),
      accion: leer('--accion'), sobreAccion: leer('--sobre-accion'), avisoFondo: leer('--aviso-fondo'),
      pista: leer('--neutro-100') };
  }

  function trazarRectanguloRedondeado(contexto, x, y, ancho, alto, radio) {
    contexto.beginPath();
    contexto.moveTo(x + radio, y);
    contexto.arcTo(x + ancho, y, x + ancho, y + alto, radio);
    contexto.arcTo(x + ancho, y + alto, x, y + alto, radio);
    contexto.arcTo(x, y + alto, x, y, radio);
    contexto.arcTo(x, y, x + ancho, y, radio);
    contexto.closePath();
  }

  // Parte un texto en líneas por palabras para que quepa en anchoMaximo (con la fuente ya fijada)
  function partirEnLineas(contexto, texto, anchoMaximo) {
    const lineas = [];
    let actual = '';
    texto.split(' ').forEach(function (palabra) {
      const prueba = actual ? actual + ' ' + palabra : palabra;
      if (actual && contexto.measureText(prueba).width > anchoMaximo) { lineas.push(actual); actual = palabra; }
      else actual = prueba;
    });
    lineas.push(actual);
    return lineas;
  }

  // Una fila del top 5 desde la posición y; devuelve la altura que ocupa (136, más 56 por cada línea extra del nombre)
  function pintarFilaImagen(contexto, colores, fila, puesto, y) {
    const xNombre = MARGEN_IMAGEN + 96;
    const xDerecha = LIENZO_ANCHO - MARGEN_IMAGEN;
    contexto.textBaseline = 'top';
    contexto.font = '700 48px ' + colores.fuente;
    const textoPorcentaje = fila.porcentaje + ' %';
    const anchoPorcentaje = contexto.measureText(textoPorcentaje).width;
    contexto.font = '400 36px ' + colores.fuente;
    const anchoPildora = fila.empatado ? contexto.measureText('= empate').width + 32 : 0;
    const anchoNombre = xDerecha - xNombre - anchoPorcentaje - 24 - (fila.empatado ? anchoPildora + 16 : 0);

    // Nombre: baja de 48 a 40; si aun así no cabe, se parte en dos líneas (nunca se recorta)
    let tamano = 48;
    contexto.font = '600 ' + tamano + 'px ' + colores.fuente;
    while (tamano > 40 && contexto.measureText(fila.partido).width > anchoNombre) {
      tamano -= 2;
      contexto.font = '600 ' + tamano + 'px ' + colores.fuente;
    }
    const lineas = contexto.measureText(fila.partido).width > anchoNombre
      ? partirEnLineas(contexto, fila.partido, anchoNombre) : [fila.partido];

    contexto.fillStyle = colores.secundario;
    contexto.font = '600 48px ' + colores.fuente;
    contexto.fillText(puesto + '.º', MARGEN_IMAGEN, y + 4);
    contexto.font = '600 ' + tamano + 'px ' + colores.fuente;
    contexto.fillStyle = colores.texto;
    lineas.forEach(function (linea, posicion) { contexto.fillText(linea, xNombre, y + 4 + posicion * 56); });
    contexto.font = '700 48px ' + colores.fuente;
    contexto.textAlign = 'right';
    contexto.fillText(textoPorcentaje, xDerecha, y + 4);
    contexto.textAlign = 'left';

    // Etiqueta "= empate" en píldora, tras la última línea del nombre
    if (fila.empatado) {
      contexto.font = '600 ' + tamano + 'px ' + colores.fuente;
      const xPildora = xNombre + contexto.measureText(lineas[lineas.length - 1]).width + 16;
      const yPildora = y + (lineas.length - 1) * 56 + 6;
      contexto.lineWidth = 1;
      contexto.strokeStyle = colores.bordeCampo;
      trazarRectanguloRedondeado(contexto, xPildora + 0.5, yPildora + 0.5, anchoPildora - 1, 43, 21.5);
      contexto.stroke();
      contexto.font = '400 36px ' + colores.fuente;
      contexto.fillStyle = colores.texto;
      contexto.textBaseline = 'middle';
      contexto.fillText('= empate', xPildora + 16, yPildora + 22);
      contexto.textBaseline = 'top';
    }

    // Barra de 20 px sobre fondo neutro y, debajo, las preguntas comparadas
    const yBarra = y + lineas.length * 56 + 8;
    const anchoBarra = xDerecha - xNombre;
    contexto.fillStyle = colores.pista;
    trazarRectanguloRedondeado(contexto, xNombre, yBarra, anchoBarra, 20, 10);
    contexto.fill();
    const anchoRelleno = anchoBarra * fila.porcentaje / 100;
    if (anchoRelleno > 0) {
      contexto.fillStyle = colores.accion;
      trazarRectanguloRedondeado(contexto, xNombre, yBarra, anchoRelleno, 20, Math.min(10, anchoRelleno / 2));
      contexto.fill();
    }
    const comparadas = textoComparadas(fila);
    contexto.font = (comparadas.pocas ? '600' : '400') + ' 36px ' + colores.fuente;
    contexto.fillStyle = comparadas.pocas ? colores.texto : colores.secundario;
    contexto.fillText(comparadas.texto, xNombre, yBarra + 28);
    return 136 + (lineas.length - 1) * 56;
  }

  // "Imagen del resultado: 1.º A y B, 68 %, 3.º C, 61 %…" con los tres primeros puestos
  function describirImagen(resultados, puestos) {
    const partes = [];
    for (let posicion = 0; posicion < resultados.length && partes.length < 3; posicion++) {
      if (puestos[posicion] === null) break;
      const mismoPuesto = resultados.filter(function (_, otra) { return puestos[otra] === puestos[posicion]; });
      if (posicion !== puestos.indexOf(puestos[posicion])) continue;
      const nombres = mismoPuesto.map(function (resultado) { return resultado.partido; });
      const lista = nombres.length > 1 ? nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1] : nombres[0];
      partes.push(puestos[posicion] + '.º ' + lista + ', ' + resultados[posicion].porcentaje + ' %');
    }
    return 'Imagen del resultado: ' + partes.join('; ');
  }

  async function dibujarImagen() {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const colores = leerColores();
    const contexto = lienzoCompartir.getContext('2d');
    const xDerecha = LIENZO_ANCHO - MARGEN_IMAGEN;
    contexto.clearRect(0, 0, LIENZO_ANCHO, LIENZO_ALTO);
    contexto.fillStyle = colores.superficie;
    contexto.fillRect(0, 0, LIENZO_ANCHO, LIENZO_ALTO);
    contexto.strokeStyle = colores.borde;
    contexto.lineWidth = 4;
    contexto.strokeRect(2, 2, LIENZO_ANCHO - 4, LIENZO_ALTO - 4);
    contexto.textBaseline = 'top';
    contexto.textAlign = 'left';

    // Título y subtítulo
    contexto.fillStyle = colores.texto;
    contexto.font = '700 72px ' + colores.fuente;
    contexto.fillText('Escaño 351', MARGEN_IMAGEN, MARGEN_IMAGEN);
    contexto.fillStyle = colores.secundario;
    contexto.font = '400 40px ' + colores.fuente;
    contexto.fillText('Con qué partidos coincido más', MARGEN_IMAGEN, MARGEN_IMAGEN + 79);

    // Top 5 con los mismos puestos que el Resultado (solo partidos con %)
    const resultados = Calculo.calcularResultados(datos.preguntas, respuestas);
    const puestos = calcularPuestos(resultados);
    const conPorcentaje = resultados.filter(function (resultado) { return resultado.porcentaje !== null; });
    let y = MARGEN_IMAGEN + 79 + 52 + 48;
    conPorcentaje.slice(0, 5).forEach(function (fila, posicion) { y += pintarFilaImagen(contexto, colores, fila, puestos[posicion], y); });
    // Si el empate de la fila 5 sigue más abajo, se dice cuántos partidos más lo comparten
    const ultima = conPorcentaje.length >= 5 ? conPorcentaje[4] : null;
    const masEmpatados = ultima ? conPorcentaje.slice(5).filter(function (resultado) { return resultado.porcentaje === ultima.porcentaje; }).length : 0;
    if (masEmpatados > 0) {
      contexto.fillStyle = colores.secundario;
      contexto.font = '400 36px ' + colores.fuente;
      contexto.fillText('Hay ' + masEmpatados + (masEmpatados === 1 ? ' partido más con el mismo porcentaje.' : ' partidos más con el mismo porcentaje.'),
        MARGEN_IMAGEN, y + 8);
    }

    // Pie anclado abajo (fuente y fecha, sin URL) y aviso justo encima
    // Si con los textos completos no cabe entre las filas y el pie, se prueban versiones más cortas (el texto no baja de 36 px)
    const sufijoFecha = datos.actualizado ? ', actualizados el ' + formatearFecha(datos.actualizado) + '.' : '.';
    const textosPie = [
      'Fuente: datos abiertos del Congreso de los Diputados (congreso.es)' + sufijoFecha,
      'Fuente: Congreso de los Diputados' + sufijoFecha,
      'Fuente: congreso.es' + sufijoFecha
    ];
    const textosAviso = [
      'Orientativo: 22 votaciones no resumen lo que defiende un partido.',
      'Orientativo: solo 22 votaciones.'
    ];
    const xTextoAviso = MARGEN_IMAGEN + 8 + 32 + 44 + 16;
    const finContenido = y + (masEmpatados > 0 ? 8 + 54 : 0);
    let lineasPie, lineasAviso, yPie, altoAviso, yAviso;
    [[0, 0], [1, 0], [2, 1]].some(function (combinacion) {
      contexto.font = '400 36px ' + colores.fuente;
      lineasPie = partirEnLineas(contexto, textosPie[combinacion[0]], xDerecha - MARGEN_IMAGEN);
      yPie = LIENZO_ALTO - MARGEN_IMAGEN - lineasPie.length * 54;
      contexto.font = '600 40px ' + colores.fuente;
      lineasAviso = partirEnLineas(contexto, textosAviso[combinacion[1]], xDerecha - 32 - xTextoAviso);
      altoAviso = 64 + Math.max(44, lineasAviso.length * 52);
      yAviso = yPie - 24 - altoAviso;
      return yAviso >= finContenido + 16;
    });
    contexto.font = '400 36px ' + colores.fuente;
    contexto.fillStyle = colores.secundario;
    lineasPie.forEach(function (linea, posicion) { contexto.fillText(linea, MARGEN_IMAGEN, yPie + posicion * 54 + 7); });
    contexto.font = '600 40px ' + colores.fuente;
    contexto.fillStyle = colores.avisoFondo;
    contexto.fillRect(MARGEN_IMAGEN, yAviso, xDerecha - MARGEN_IMAGEN, altoAviso);
    contexto.fillStyle = colores.accion;
    contexto.fillRect(MARGEN_IMAGEN, yAviso, 8, altoAviso);
    contexto.beginPath();
    contexto.arc(MARGEN_IMAGEN + 8 + 32 + 22, yAviso + 32 + 22, 22, 0, Math.PI * 2);
    contexto.fill();
    contexto.fillStyle = colores.sobreAccion;
    contexto.font = '700 28px ' + colores.fuente;
    contexto.textAlign = 'center';
    contexto.textBaseline = 'middle';
    contexto.fillText('i', MARGEN_IMAGEN + 8 + 32 + 22, yAviso + 32 + 23);
    contexto.textAlign = 'left';
    contexto.textBaseline = 'top';
    contexto.fillStyle = colores.texto;
    contexto.font = '600 40px ' + colores.fuente;
    lineasAviso.forEach(function (linea, posicion) { contexto.fillText(linea, xTextoAviso, yAviso + 32 + posicion * 52 + 6); });

    lienzoCompartir.setAttribute('aria-label', describirImagen(resultados, puestos));
  }

  function crearArchivoImagen() {
    return new Promise(function (resolver, rechazar) {
      lienzoCompartir.toBlob(function (blob) {
        if (blob) resolver(new File([blob], NOMBRE_ARCHIVO, { type: 'image/png' }));
        else rechazar(new Error('sin imagen'));
      }, 'image/png');
    });
  }

  // "Compartir" solo si el navegador puede compartir archivos; si no, "Descargar imagen" pasa a primario
  function puedeCompartirArchivos() {
    try {
      return typeof navigator.canShare === 'function' && typeof navigator.share === 'function' &&
        navigator.canShare({ files: [new File([''], NOMBRE_ARCHIVO, { type: 'image/png' })] });
    } catch (error) { return false; }
  }

  function mostrarErrorCompartir(hay) {
    errorCompartir.hidden = !hay;
  }

  // Ejecuta una acción con el botón en "Creando imagen…"; cancelar el diálogo de compartir (AbortError) no es un error
  async function conBotonOcupado(boton, accion) {
    const textoOriginal = boton.textContent;
    estadoCompartir.textContent = '';
    mostrarErrorCompartir(false);
    botonCompartirImagen.disabled = true;
    botonDescargarImagen.disabled = true;
    boton.textContent = 'Creando imagen…';
    try {
      await accion();
    } catch (error) {
      if (!error || error.name !== 'AbortError') mostrarErrorCompartir(true);
    }
    boton.textContent = textoOriginal;
    botonCompartirImagen.disabled = false;
    botonDescargarImagen.disabled = false;
  }

  async function compartirImagen() {
    const archivo = await crearArchivoImagen();
    await navigator.share({ files: [archivo] });
  }

  async function descargarImagen() {
    const archivo = await crearArchivoImagen();
    const direccion = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = direccion;
    enlace.download = NOMBRE_ARCHIVO;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(function () { URL.revokeObjectURL(direccion); }, 1000);
    estadoCompartir.textContent = 'Imagen descargada.';
  }

  async function mostrarCompartir() {
    const compartible = puedeCompartirArchivos();
    botonCompartirImagen.hidden = !compartible;
    botonDescargarImagen.className = 'boton ' + (compartible ? 'secundario-b' : 'primario');
    estadoCompartir.textContent = '';
    mostrarErrorCompartir(false);
    mostrarPantalla('compartir');
    document.getElementById('tituloCompartir').focus();
    // Los botones esperan a que la imagen esté pintada; si falla, siguen apagados y se ve el error
    botonCompartirImagen.disabled = true;
    botonDescargarImagen.disabled = true;
    try {
      await dibujarImagen();
      botonCompartirImagen.disabled = false;
      botonDescargarImagen.disabled = false;
    } catch (error) { mostrarErrorCompartir(true); }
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
    else mostrarInicio();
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
    else mostrarInicio();
  }
  document.getElementById('botonVolverPreguntas').addEventListener('click', volverALasPreguntas);
  document.getElementById('botonVolverPreguntasFiable').addEventListener('click', volverALasPreguntas);
  document.getElementById('botonVerDetalle').addEventListener('click', mostrarDetalle);
  document.getElementById('botonCompartirResultado').addEventListener('click', mostrarCompartir);
  document.getElementById('botonVolverDeCompartir').addEventListener('click', mostrarRanking);
  botonCompartirImagen.addEventListener('click', function () { conBotonOcupado(botonCompartirImagen, compartirImagen); });
  botonDescargarImagen.addEventListener('click', function () { conBotonOcupado(botonDescargarImagen, descargarImagen); });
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
    mostrarInicio();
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
      // Sin fecha se omite la frase entera, nunca "Actualizados el ."
      campo.closest('.fraseFecha').hidden = !datos.actualizado;
    });
    botonEmpezar.disabled = false;
    botonEmpezar.textContent = 'Empezar';
  }

  iniciar();
})();
