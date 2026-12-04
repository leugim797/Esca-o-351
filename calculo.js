// Cálculo del % de coincidencia (DOCUMENTO-DISENO.md, apdo. 5). Sin DOM: se usa desde la web y desde las pruebas.
//
// Entrada:
//   preguntas  -> el array "preguntas" de preguntas.json (cada una con "votos": {partido: {voto, dividido}}).
//   respuestas -> array paralelo a preguntas; cada elemento es
//                 {voto: "a favor" | "en contra" | "abstención", importancia: "poco" | "normal" | "mucho"}
//                 o {voto: "saltar"} (también vale null/undefined: sin responder = saltada).
// Salida: array de {partido, porcentaje (entero o null), comparadas, pocasComparables, empatado},
//   ordenado de mayor a menor porcentaje (los null, al final; a igualdad, por nombre
//   alfabético: la interfaz trata a los empatados por igual).

(function (global) {
  'use strict';

  // Peso de cada importancia.
  const PESO_IMPORTANCIA = { poco: 1, normal: 2, mucho: 3 };
  // Menos de este número de preguntas comparables se avisa junto al % (aprobado: < 10).
  const UMBRAL_POCAS_COMPARABLES = 10;

  // Mismo voto = 1; abstención frente a a favor o en contra = 0,5; votos opuestos = 0.
  function coincidencia(votoUsuario, votoPartido) {
    if (votoUsuario === votoPartido) return 1;
    if (votoUsuario === 'abstención' || votoPartido === 'abstención') return 0.5;
    return 0;
  }

  function calcularResultados(preguntas, respuestas) {
    // Todos los partidos que aparecen en alguna pregunta, en orden de aparición.
    const partidos = [];
    preguntas.forEach(function (pregunta) {
      Object.keys(pregunta.votos).forEach(function (partido) {
        if (partidos.indexOf(partido) === -1) partidos.push(partido);
      });
    });

    const resultados = partidos.map(function (partido) {
      let puntos = 0, pesos = 0, comparadas = 0;
      preguntas.forEach(function (pregunta, indice) {
        const respuesta = respuestas[indice];
        const voto = pregunta.votos[partido];
        // Saltadas, "no estaba" y "empate" (o partido ausente) no cuentan para este partido.
        if (!respuesta || respuesta.voto === 'saltar') return;
        if (!voto || voto.voto === 'no estaba' || voto.voto === 'empate') return;
        const peso = PESO_IMPORTANCIA[respuesta.importancia];
        puntos += peso * coincidencia(respuesta.voto, voto.voto);
        pesos += peso;
        comparadas += 1;
      });
      return {
        partido: partido,
        porcentaje: pesos === 0 ? null : Math.round(puntos / pesos * 100),
        comparadas: comparadas,
        pocasComparables: comparadas < UMBRAL_POCAS_COMPARABLES,
        empatado: false
      };
    });

    // Empate: mismo % (el que ve el usuario) que otro partido.
    resultados.forEach(function (resultado) {
      resultado.empatado = resultado.porcentaje !== null && resultados.some(function (otro) {
        return otro !== resultado && otro.porcentaje === resultado.porcentaje;
      });
    });

    // Orden estable: de mayor a menor; sin porcentaje, al final.
    return resultados
      .map(function (resultado, posicion) { return { resultado: resultado, posicion: posicion }; })
      .sort(function (a, b) {
        const pa = a.resultado.porcentaje === null ? -1 : a.resultado.porcentaje;
        const pb = b.resultado.porcentaje === null ? -1 : b.resultado.porcentaje;
        // A igual % redondeado, por nombre (comparten puesto).
        return pb - pa || a.resultado.partido.localeCompare(b.resultado.partido, 'es');
      })
      .map(function (elemento) { return elemento.resultado; });
  }

  const Calculo = { calcularResultados: calcularResultados, UMBRAL_POCAS_COMPARABLES: UMBRAL_POCAS_COMPARABLES };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calculo;
  else global.Calculo = Calculo;
})(typeof window !== 'undefined' ? window : globalThis);
