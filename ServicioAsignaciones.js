/**
 * ServicioAsignaciones.js
 * Asignacion de alumnos a dictaminadores dentro de cada tramite:
 *   - por lista: columna dictaminador del CSV al habilitar alumnos;
 *   - por alumno: el Administrador cambia la asignacion en el expediente;
 *   - masiva: pasar todos los alumnos de un dictaminador a otro.
 * El dictaminador ve a todos los alumnos del tramite, primero los suyos,
 * y puede dictaminar a un alumno ajeno para cubrir a un companero; el
 * Historial registra quien lo hizo.
 */

/* ------------------------------------------------------------------ */
/* Personal que puede tener alumnos asignados                          */
/* ------------------------------------------------------------------ */

/**
 * Dictaminadores y administradores activos, ordenados por nombre.
 */
function leerPersonalAsignable() {
  return leerHoja(HOJAS.USUARIOS).filter(function (usuario) {
    return esCorreoTrabajador(usuario.correo) && esUsuarioActivo(usuario.activo) &&
      ROLES_GESTIONABLES.indexOf(normalizarRol(usuario.rol)) !== -1;
  }).map(function (usuario) {
    const correo = normalizarCorreo(usuario.correo);
    return { correo: correo, nombre: String(usuario.nombre || '').trim() || correo };
  }).sort(function (a, b) {
    return a.nombre.localeCompare(b.nombre);
  });
}

/**
 * Nombre de cada usuario del personal (incluidos los inactivos, para
 * mostrar a quien sigue asignado un alumno aunque ya este de baja).
 */
function leerNombresPersonal() {
  const nombres = {};
  leerHoja(HOJAS.USUARIOS).forEach(function (usuario) {
    const correo = normalizarCorreo(usuario.correo);
    if (correo) {
      nombres[correo] = String(usuario.nombre || '').trim() || correo;
    }
  });
  return nombres;
}

/**
 * Normaliza el correo de un dictaminador a asignar. Vacio = sin asignar.
 * Solo se acepta personal activo para que ningun alumno quede con alguien
 * que no puede entrar al sistema (RNF-06).
 */
function validarDictaminadorAsignable(correo, personal) {
  const normalizado = normalizarCorreo(correo);
  if (!normalizado) {
    return '';
  }
  const existe = personal.some(function (persona) { return persona.correo === normalizado; });
  if (!existe) {
    throw crearError('VALIDACION', normalizado + ' no es un dictaminador o administrador activo.');
  }
  return normalizado;
}

/* ------------------------------------------------------------------ */
/* Datos de asignacion en los expedientes                              */
/* ------------------------------------------------------------------ */

function agregarDatosAsignacion(expediente, nombres) {
  const correo = expediente.dictaminador_asignado;
  expediente.nombre_dictaminador_asignado = correo ? (nombres[correo] || correo) : '';
  return expediente;
}

/**
 * Grupo del expediente respecto al usuario: propio, sin asignar u otro.
 */
function obtenerGrupoAsignacion(expediente, correoUsuario) {
  if (!expediente.dictaminador_asignado) {
    return ORDEN_ASIGNACION.SIN_ASIGNAR;
  }
  return expediente.dictaminador_asignado === correoUsuario ? ORDEN_ASIGNACION.PROPIO : ORDEN_ASIGNACION.OTRO;
}

/**
 * Primero los alumnos del usuario, luego los sin asignar y al final los de
 * otros dictaminadores; dentro de cada grupo se respeta el orden original.
 */
function ordenarPorAsignacion(expedientes, correoUsuario) {
  return expedientes.map(function (expediente, indice) {
    return { expediente: expediente, indice: indice, grupo: obtenerGrupoAsignacion(expediente, correoUsuario) };
  }).sort(function (a, b) {
    return a.grupo - b.grupo || a.indice - b.indice;
  }).map(function (item) {
    return item.expediente;
  });
}

function coincideFiltroAsignacion(expediente, filtro, correoUsuario) {
  if (filtro === FILTROS_ASIGNACION.MIOS) {
    return expediente.dictaminador_asignado === correoUsuario;
  }
  if (filtro === FILTROS_ASIGNACION.SIN_ASIGNAR) {
    return !expediente.dictaminador_asignado;
  }
  return true;
}

/**
 * Carga de trabajo por dictaminador en un tramite (para Reportes). La fila
 * con correo vacio son los alumnos sin asignar.
 */
function construirCargaPorDictaminador(expedientes, nombres) {
  const porCorreo = {};
  expedientes.forEach(function (expediente) {
    const correo = expediente.dictaminador_asignado || '';
    const fila = porCorreo[correo] || (porCorreo[correo] = {
      correo: correo,
      nombre: correo ? (nombres[correo] || correo) : 'Sin asignar',
      alumnos: 0,
      documentosPorRevisar: 0,
      conObservaciones: 0,
      completos: 0
    });
    fila.alumnos++;
    fila.documentosPorRevisar += expediente.conteos.enRevision;
    if (expediente.conteos.observados > 0) {
      fila.conObservaciones++;
    }
    if (expediente.estatus === ESTATUS_EXPEDIENTE.COMPLETO) {
      fila.completos++;
    }
  });
  return Object.keys(porCorreo).map(function (correo) {
    return porCorreo[correo];
  }).sort(function (a, b) {
    // Los sin asignar al final: son un pendiente, no un dictaminador.
    return (a.correo ? 0 : 1) - (b.correo ? 0 : 1) || a.nombre.localeCompare(b.nombre);
  });
}

/* ------------------------------------------------------------------ */
/* Cambios de asignacion (Administrador)                               */
/* ------------------------------------------------------------------ */

/**
 * Asigna (o quita, con correo vacio) el dictaminador de un alumno en un tramite.
 */
function apiAsignarDictaminador(datos) {
  return protegerApi(function () {
    const usuario = asegurarRol([ROLES.ADMINISTRADOR]);
    const personal = leerPersonalAsignable();
    const asignado = validarDictaminadorAsignable(datos && datos.correoDictaminador, personal);

    const resultado = conBloqueoEscritura(function () {
      const estudiante = obtenerEstudianteObligatorio(datos && datos.matricula);
      const contexto = obtenerContextoProceso(estudiante.matricula, datos && datos.idProceso, false);
      const anterior = contexto.inscripcion.dictaminador;
      if (anterior === asignado) {
        return { sinCambios: true };
      }
      actualizarRegistro(HOJAS.ALUMNOS_PROCESO, contexto.inscripcion._fila, { dictaminador: asignado });
      registrarEnHistorial({
        usuario: usuario.correo,
        matricula: String(estudiante.matricula),
        tipo_documento: TIPO_HISTORIAL_ASIGNACION,
        estatus_anterior: anterior || 'Sin asignar',
        estatus_nuevo: asignado || 'Sin asignar',
        observacion: 'Cambio de dictaminador asignado (' + contexto.proceso.nombre + ')'
      });
      return { sinCambios: false };
    });

    const nombres = leerNombresPersonal();
    return {
      ok: true,
      mensaje: resultado.sinCambios ? 'El alumno ya tenía esa asignación.' : 'Asignación actualizada.',
      dictaminador_asignado: asignado,
      nombre_dictaminador_asignado: asignado ? (nombres[asignado] || asignado) : ''
    };
  });
}

/**
 * Asigna (o quita, con correo vacio) el mismo dictaminador a varios alumnos
 * elegidos de un tramite. Una sola escritura de la columna (RNF-04).
 */
function apiAsignarDictaminadorVarios(datos) {
  return protegerApi(function () {
    const usuario = asegurarRol([ROLES.ADMINISTRADOR]);
    const asignado = validarDictaminadorAsignable(datos && datos.correoDictaminador, leerPersonalAsignable());
    const matriculas = normalizarMatriculasRecibidas(datos && datos.matriculas);

    const resultado = conBloqueoEscritura(function () {
      const proceso = obtenerProceso(datos && datos.idProceso);
      const pendientes = {};
      matriculas.forEach(function (matricula) { pendientes[matricula] = true; });
      let movidos = 0;
      const valores = leerHoja(HOJAS.ALUMNOS_PROCESO).map(function (fila) {
        const actual = normalizarCorreo(fila.dictaminador);
        const clave = String(fila.matricula || '').trim().toLowerCase();
        if (String(fila.id_proceso || '').trim() !== proceso.id_proceso || !pendientes[clave]) {
          return actual;
        }
        delete pendientes[clave];
        if (actual !== asignado) {
          movidos++;
        }
        return asignado;
      });
      const noEncontradas = Object.keys(pendientes);
      if (noEncontradas.length) {
        throw crearError('VALIDACION', 'Estas matrículas no están habilitadas en ' + proceso.nombre + ': ' +
          noEncontradas.slice(0, 10).join(', ') + (noEncontradas.length > 10 ? '…' : ''));
      }
      if (movidos) {
        escribirColumna(HOJAS.ALUMNOS_PROCESO, 'dictaminador', valores);
        registrarEnHistorial({
          usuario: usuario.correo,
          tipo_documento: TIPO_HISTORIAL_ASIGNACION,
          estatus_anterior: 'Selección de ' + matriculas.length + ' alumno(s)',
          estatus_nuevo: asignado || 'Sin asignar',
          observacion: 'Asignación de ' + movidos + ' alumno(s) en ' + proceso.nombre + ': ' +
            matriculas.slice(0, 20).join(', ') + (matriculas.length > 20 ? '…' : '')
        });
      }
      return { movidos: movidos };
    });

    const nombres = leerNombresPersonal();
    const destino = asignado ? (nombres[asignado] || asignado) : 'sin asignar';
    return {
      ok: true,
      movidos: resultado.movidos,
      mensaje: resultado.movidos
        ? 'Se asignaron ' + resultado.movidos + ' alumno(s) a ' + destino + '.'
        : 'Los alumnos elegidos ya estaban con ' + destino + '.'
    };
  });
}

/**
 * Lista de matriculas del navegador: sin vacias ni repetidas y con tope (RNF-06).
 */
function normalizarMatriculasRecibidas(lista) {
  if (!Array.isArray(lista) || !lista.length) {
    throw crearError('VALIDACION', 'Selecciona al menos un alumno.');
  }
  const unicas = {};
  lista.forEach(function (valor) {
    const matricula = String(valor === undefined || valor === null ? '' : valor).trim().toLowerCase();
    if (matricula) {
      unicas[matricula] = true;
    }
  });
  const matriculas = Object.keys(unicas);
  if (!matriculas.length) {
    throw crearError('VALIDACION', 'Selecciona al menos un alumno.');
  }
  if (matriculas.length > MAXIMO_ASIGNACION_MULTIPLE) {
    throw crearError('VALIDACION', 'Selecciona como máximo ' + MAXIMO_ASIGNACION_MULTIPLE + ' alumnos a la vez.');
  }
  return matriculas;
}

/**
 * Pasa a otro dictaminador todos los alumnos de un tramite que tenia
 * asignados datos.desde (vacio = los sin asignar). Una sola escritura de
 * la columna para no agotar el tiempo con muchos alumnos (RNF-04).
 */
function apiReasignarAlumnos(datos) {
  return protegerApi(function () {
    const usuario = asegurarRol([ROLES.ADMINISTRADOR]);
    const personal = leerPersonalAsignable();
    const hacia = validarDictaminadorAsignable(datos && datos.hacia, personal);
    const desde = normalizarCorreo(datos && datos.desde);
    if (!hacia) {
      throw crearError('VALIDACION', 'Elige a quién se pasarán los alumnos.');
    }
    if (hacia === desde) {
      throw crearError('VALIDACION', 'Elige a una persona distinta de la actual.');
    }

    const resultado = conBloqueoEscritura(function () {
      const proceso = obtenerProceso(datos && datos.idProceso);
      const filas = leerHoja(HOJAS.ALUMNOS_PROCESO);
      let movidos = 0;
      const valores = filas.map(function (fila) {
        const actual = normalizarCorreo(fila.dictaminador);
        if (String(fila.id_proceso || '').trim() === proceso.id_proceso && actual === desde) {
          movidos++;
          return hacia;
        }
        return actual;
      });
      if (!movidos) {
        throw crearError('VALIDACION', 'No hay alumnos de ' + (desde || 'sin asignar') + ' en el trámite ' + proceso.nombre + '.');
      }
      escribirColumna(HOJAS.ALUMNOS_PROCESO, 'dictaminador', valores);
      registrarEnHistorial({
        usuario: usuario.correo,
        tipo_documento: TIPO_HISTORIAL_ASIGNACION,
        estatus_anterior: desde || 'Sin asignar',
        estatus_nuevo: hacia,
        observacion: 'Reasignación de ' + movidos + ' alumno(s) en ' + proceso.nombre
      });
      return { movidos: movidos, nombreProceso: proceso.nombre };
    });

    return {
      ok: true,
      movidos: resultado.movidos,
      mensaje: 'Se reasignaron ' + resultado.movidos + ' alumno(s) de ' + resultado.nombreProceso + '.'
    };
  });
}

/**
 * Alumnos asignados a una persona en todos los tramites; se avisa al darla
 * de baja para que el Administrador los reasigne.
 */
function contarAlumnosAsignados(correo) {
  const buscado = normalizarCorreo(correo);
  return leerHoja(HOJAS.ALUMNOS_PROCESO).filter(function (fila) {
    return normalizarCorreo(fila.dictaminador) === buscado;
  }).length;
}
