/**
 * ServicioCarpetas.js
 * Estructura de carpetas en Google Drive (RF-32 a RF-34):
 *   Carpeta raiz -> Anio -> Tramite -> Carrera -> Matricula
 * El anio es el del tramite (su ciclo), no la generacion del alumno: asi un
 * tramite queda completo en una sola carpeta aunque tenga alumnos de varias
 * generaciones. Cada tramite tiene su carpeta, y un alumno que pasa por
 * varios tiene sus archivos separados por tramite. Los documentos que un
 * tramite reutiliza de otro aparecen como acceso directo al original.
 * La prueba de carga no lleva anio: su carpeta va directo en la raiz.
 * Las carpetas se crean al habilitar alumnos en un tramite; la carga de
 * archivos solo las busca (y las crea si faltara alguna).
 */

/* ------------------------------------------------------------------ */
/* Carpeta raiz                                                        */
/* ------------------------------------------------------------------ */

/**
 * Devuelve la carpeta raiz y guarda su ID en Propiedades del Script para
 * que todas las ejecuciones usen la misma.
 */
function obtenerCarpetaRaizDrive() {
  const propiedades = PropertiesService.getScriptProperties();
  const idGuardado = propiedades.getProperty(PROPIEDAD_CARPETA_RAIZ_DRIVE);
  if (idGuardado) {
    let guardada;
    try {
      guardada = DriveApp.getFolderById(idGuardado);
    } catch (error) {
      throw crearError(
        'DRIVE',
        'No se pudo abrir la carpeta raíz de Drive. Verifica que exista y que el ID guardado sea correcto.'
      );
    }
    if (!guardada.isTrashed()) {
      return guardada;
    }
    // Alguien la mando a la papelera (o se reinicio el sistema): se crea otra.
    propiedades.deleteProperty(PROPIEDAD_CARPETA_RAIZ_DRIVE);
  }
  const raiz = DriveApp.getRootFolder();
  const carpeta = buscarCarpetaActiva(raiz.getFoldersByName(NOMBRE_CARPETA_RAIZ_DRIVE)) ||
    raiz.createFolder(NOMBRE_CARPETA_RAIZ_DRIVE);
  propiedades.setProperty(PROPIEDAD_CARPETA_RAIZ_DRIVE, carpeta.getId());
  return carpeta;
}

/**
 * Primera carpeta del iterador que no este en la papelera, o null.
 * Drive sigue entregando carpetas de la papelera en busquedas y por ID; si
 * no se filtran, los archivos nuevos terminarian guardados en la papelera.
 */
function buscarCarpetaActiva(iterador) {
  while (iterador.hasNext()) {
    const carpeta = iterador.next();
    if (!carpeta.isTrashed()) {
      return carpeta;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Carpeta de cada estudiante                                          */
/* ------------------------------------------------------------------ */

/**
 * Datos que ubican la carpeta de un alumno en un tramite:
 * { matricula, carrera, grupo, anio } donde grupo es el nombre del tramite.
 */
function construirDatosCarpeta(estudiante, contexto) {
  return {
    matricula: String(estudiante.matricula || '').trim(),
    carrera: contexto.inscripcion.carrera || String(estudiante.carrera || '').trim(),
    grupo: contexto.proceso.id_proceso === ID_PROCESO_PRUEBA ? NOMBRE_GRUPO_PRUEBA : contexto.proceso.nombre,
    anio: obtenerAnioCarpeta(contexto.proceso)
  };
}

/**
 * Nombre de la carpeta del anio de un tramite ('' para la prueba de carga).
 */
function obtenerAnioCarpeta(proceso) {
  return proceso.id_proceso === ID_PROCESO_PRUEBA ? '' : String(proceso.anio || '').trim();
}

/**
 * Carpeta del tramite dentro de su anio; la crea si falta.
 */
function obtenerCarpetaTramite(raiz, anio, nombreTramite) {
  const anioLimpio = String(anio || '').trim();
  const padre = anioLimpio ? obtenerOCrearCarpeta(raiz, anioLimpio) : raiz;
  return obtenerOCrearCarpeta(padre, nombreTramite);
}

function obtenerNombreCarpetaGrupo(datosCarpeta) {
  return String(datosCarpeta.grupo || '').trim() || CARPETA_SIN_GENERACION;
}

function obtenerNombreCarpetaCarrera(datosCarpeta) {
  return String(datosCarpeta.carrera || '').trim() || CARPETA_SIN_CARRERA;
}

function obtenerClaveCacheCarpeta(datosCarpeta) {
  return PREFIJO_CACHE_CARPETA + String(datosCarpeta.anio || '').trim() + '|' +
    obtenerNombreCarpetaGrupo(datosCarpeta).toLowerCase() + '|' +
    String(datosCarpeta.matricula).trim().toLowerCase();
}

/**
 * Devuelve la carpeta Anio -> Tramite -> Carrera -> Matricula del alumno.
 * Primero usa el ID en cache; si no, la busca y solo crea lo que falte.
 */
function obtenerCarpetaExpediente(datosCarpeta) {
  const matricula = String(datosCarpeta.matricula || '').trim();
  if (!matricula) {
    throw crearError('VALIDACION', 'El estudiante no tiene matrícula registrada.');
  }
  const cache = CacheService.getScriptCache();
  const claveCache = obtenerClaveCacheCarpeta(datosCarpeta);
  const idEnCache = cache.get(claveCache);
  if (idEnCache) {
    try {
      const enCache = DriveApp.getFolderById(idEnCache);
      if (!enCache.isTrashed()) {
        return enCache;
      }
    } catch (error) {
      // La carpeta fue borrada definitivamente: se vuelve a resolver por nombre.
    }
    cache.remove(claveCache);
  }

  const carpetaGrupo = obtenerCarpetaTramite(obtenerCarpetaRaizDrive(), datosCarpeta.anio, obtenerNombreCarpetaGrupo(datosCarpeta));
  const carpetaCarrera = obtenerOCrearCarpeta(carpetaGrupo, obtenerNombreCarpetaCarrera(datosCarpeta));
  const carpetaMatricula = obtenerOCrearCarpeta(carpetaCarrera, matricula);
  cache.put(claveCache, carpetaMatricula.getId(), DURACION_CACHE_CARPETA_SEGUNDOS);
  return carpetaMatricula;
}

/**
 * Obtiene una subcarpeta por nombre o la crea si no existe.
 */
function obtenerOCrearCarpeta(carpetaPadre, nombre) {
  const nombreLimpio = String(nombre || '').trim() || CARPETA_SIN_GENERACION;
  return buscarCarpetaActiva(carpetaPadre.getFoldersByName(nombreLimpio)) || carpetaPadre.createFolder(nombreLimpio);
}

/**
 * Nombres de las subcarpetas que ya existen dentro de una carpeta.
 * Una sola lectura por carrera es mucho mas rapida que buscar alumno por alumno.
 */
function listarSubcarpetas(carpetaPadre) {
  const subcarpetas = {};
  const iterador = carpetaPadre.getFolders();
  while (iterador.hasNext()) {
    const carpeta = iterador.next();
    if (!carpeta.isTrashed()) {
      subcarpetas[carpeta.getName()] = carpeta;
    }
  }
  return subcarpetas;
}

/* ------------------------------------------------------------------ */
/* Creacion masiva al importar estudiantes                             */
/* ------------------------------------------------------------------ */

/**
 * Agrupa los datos de carpeta por anio y tramite, y luego por carrera:
 * { 'anio|tramite': { anio, grupo, carreras: { carrera: [matriculas] } } }
 */
function agruparEstudiantesPorCarrera(listaCarpetas) {
  const grupos = {};
  listaCarpetas.forEach(function (datosCarpeta) {
    const matricula = String(datosCarpeta.matricula || '').trim();
    if (!matricula) {
      return;
    }
    const anio = String(datosCarpeta.anio || '').trim();
    const grupo = obtenerNombreCarpetaGrupo(datosCarpeta);
    const clave = anio + '|' + grupo;
    const carrera = obtenerNombreCarpetaCarrera(datosCarpeta);
    grupos[clave] = grupos[clave] || { anio: anio, grupo: grupo, carreras: {} };
    grupos[clave].carreras[carrera] = grupos[clave].carreras[carrera] || [];
    grupos[clave].carreras[carrera].push(matricula);
  });
  return grupos;
}

/**
 * Crea las carpetas de carrera y de matricula que falten, hasta agotar el
 * plazo indicado. Es idempotente: volver a ejecutarla solo crea lo faltante.
 * Devuelve { creadas, pendientes, carreras }.
 */
function crearCarpetasDeEstudiantes(listaCarpetas, plazoMs) {
  const inicio = Date.now();
  const grupos = agruparEstudiantesPorCarrera(listaCarpetas);
  const resultado = { creadas: 0, pendientes: 0, carreras: 0 };
  const raiz = obtenerCarpetaRaizDrive();
  const cache = CacheService.getScriptCache();
  let sinTiempo = false;

  Object.keys(grupos).forEach(function (clave) {
    const grupo = grupos[clave];
    const carpetaGrupo = obtenerCarpetaTramite(raiz, grupo.anio, grupo.grupo);
    Object.keys(grupo.carreras).forEach(function (carrera) {
      const matriculas = grupo.carreras[carrera];
      if (sinTiempo) {
        resultado.pendientes += matriculas.length;
        return;
      }
      resultado.carreras++;
      const carpetaCarrera = obtenerOCrearCarpeta(carpetaGrupo, carrera);
      const existentes = listarSubcarpetas(carpetaCarrera);
      matriculas.forEach(function (matricula) {
        if (existentes[matricula]) {
          return;
        }
        if (sinTiempo || Date.now() - inicio > plazoMs) {
          sinTiempo = true;
          resultado.pendientes++;
          return;
        }
        const carpeta = carpetaCarrera.createFolder(matricula);
        existentes[matricula] = carpeta;
        cache.put(obtenerClaveCacheCarpeta({ matricula: matricula, grupo: grupo.grupo, anio: grupo.anio }),
          carpeta.getId(), DURACION_CACHE_CARPETA_SEGUNDOS);
        resultado.creadas++;
      });
    });
  });
  return resultado;
}

/**
 * Crea carpetas para los estudiantes recibidos y, si no alcanza el tiempo,
 * programa un activador que termine el trabajo. Nunca lanza errores: la
 * importacion ya quedo guardada y las carpetas tambien se crean al subir.
 */
function crearCarpetasConContinuacion(listaCarpetas, plazoMs) {
  try {
    const resultado = crearCarpetasDeEstudiantes(listaCarpetas, plazoMs);
    if (resultado.pendientes > 0) {
      programarContinuacionCarpetas();
    } else {
      eliminarActivadoresCarpetas();
    }
    return resultado;
  } catch (error) {
    console.error('No se pudieron crear las carpetas: ' + error.message);
    return { creadas: 0, pendientes: listaCarpetas.length, carreras: 0, error: error.message };
  }
}

/**
 * Carpetas de todos los alumnos habilitados en todos los tramites.
 */
function leerTodasLasCarpetas() {
  const procesos = {};
  leerHoja(HOJAS.PROCESOS).map(convertirProceso).forEach(function (proceso) {
    procesos[proceso.id_proceso] = proceso;
  });
  return leerHoja(HOJAS.ALUMNOS_PROCESO).map(function (fila) {
    const proceso = procesos[String(fila.id_proceso || '').trim()];
    if (!proceso) {
      return null;
    }
    return {
      matricula: String(fila.matricula || '').trim(),
      carrera: String(fila.carrera || '').trim(),
      grupo: proceso.id_proceso === ID_PROCESO_PRUEBA ? NOMBRE_GRUPO_PRUEBA : proceso.nombre,
      anio: obtenerAnioCarpeta(proceso)
    };
  }).filter(function (datosCarpeta) {
    return datosCarpeta && datosCarpeta.grupo;
  });
}

/**
 * Activador de tiempo: retoma la creacion con todos los alumnos habilitados.
 * Se reprograma solo mientras queden carpetas pendientes.
 */
function continuarCreacionCarpetas() {
  const resultado = crearCarpetasConContinuacion(leerTodasLasCarpetas(), TIEMPO_CARPETAS_SEGUNDO_PLANO_MS);
  console.log('Carpetas creadas: ' + resultado.creadas + ', pendientes: ' + resultado.pendientes);
}

function programarContinuacionCarpetas() {
  eliminarActivadoresCarpetas();
  ScriptApp.newTrigger(FUNCION_CONTINUAR_CARPETAS)
    .timeBased()
    .after(ESPERA_ACTIVADOR_CARPETAS_MS)
    .create();
}

function eliminarActivadoresCarpetas() {
  ScriptApp.getProjectTriggers().forEach(function (activador) {
    if (activador.getHandlerFunction() === FUNCION_CONTINUAR_CARPETAS) {
      ScriptApp.deleteTrigger(activador);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Mover carpetas de tramite (cambio de nombre o anio, migracion)      */
/* ------------------------------------------------------------------ */

/**
 * Mueve la carpeta de un tramite cuando cambia su nombre o su anio. Mover
 * en Drive no cambia los enlaces: los archivos guardados siguen abriendo.
 * Devuelve un aviso para el Administrador si Drive fallo ('' si todo bien).
 */
function reubicarCarpetaTramite(anterior, nuevo) {
  const anioAnterior = String(anterior.anio || '').trim();
  const anioNuevo = String(nuevo.anio || '').trim();
  if (anterior.nombre === nuevo.nombre && anioAnterior === anioNuevo) {
    return '';
  }
  try {
    const raiz = obtenerCarpetaRaizDrive();
    const padreAnterior = buscarCarpetaActiva(raiz.getFoldersByName(anioAnterior));
    const origen = (padreAnterior && buscarCarpetaActiva(padreAnterior.getFoldersByName(anterior.nombre))) ||
      buscarCarpetaActiva(raiz.getFoldersByName(anterior.nombre));
    if (!origen) {
      return '';
    }
    moverCarpetaCombinando(origen, obtenerOCrearCarpeta(raiz, anioNuevo), nuevo.nombre);
    return '';
  } catch (error) {
    console.error('No se pudo mover la carpeta del trámite ' + anterior.nombre + ': ' + error.message);
    return 'No se pudo mover su carpeta en Drive; ejecuta acomodarCarpetasPorAnio() desde el editor.';
  }
}

/**
 * Pone la carpeta origen dentro de destinoPadre con el nombre indicado. Si
 * alli ya existe una carpeta con ese nombre, junta su contenido en ella.
 */
function moverCarpetaCombinando(origen, destinoPadre, nombre) {
  const existente = buscarCarpetaActiva(destinoPadre.getFoldersByName(nombre));
  if (existente && existente.getId() !== origen.getId()) {
    combinarCarpetas(origen, existente);
    return existente;
  }
  if (origen.getName() !== nombre) {
    origen.setName(nombre);
  }
  origen.moveTo(destinoPadre);
  return origen;
}

/**
 * Pasa todo el contenido de origen a destino (juntando subcarpetas con el
 * mismo nombre) y manda origen, ya vacia, a la papelera.
 */
function combinarCarpetas(origen, destino) {
  const subcarpetas = origen.getFolders();
  while (subcarpetas.hasNext()) {
    const subcarpeta = subcarpetas.next();
    if (subcarpeta.isTrashed()) {
      continue;
    }
    const igual = buscarCarpetaActiva(destino.getFoldersByName(subcarpeta.getName()));
    if (igual) {
      combinarCarpetas(subcarpeta, igual);
    } else {
      subcarpeta.moveTo(destino);
    }
  }
  const archivos = origen.getFiles();
  while (archivos.hasNext()) {
    const archivo = archivos.next();
    if (!archivo.isTrashed()) {
      archivo.moveTo(destino);
    }
  }
  origen.setTrashed(true);
}

/**
 * Mueve a la carpeta de su anio las carpetas de tramite que siguen directo
 * en la raiz (estructura anterior). Devuelve cuantas movio.
 */
function moverCarpetasDeTramiteASuAnio() {
  const raiz = obtenerCarpetaRaizDrive();
  let movidas = 0;
  leerProcesos().forEach(function (proceso) {
    const suelta = buscarCarpetaActiva(raiz.getFoldersByName(proceso.nombre));
    if (suelta) {
      moverCarpetaCombinando(suelta, obtenerOCrearCarpeta(raiz, String(proceso.anio)), proceso.nombre);
      movidas++;
    }
  });
  return movidas;
}

/* ------------------------------------------------------------------ */
/* Accesos directos a documentos reutilizados                          */
/* ------------------------------------------------------------------ */

/**
 * Deja en la carpeta del alumno de cada tramite un acceso directo a los
 * documentos que ese tramite toma de otro (el original no se copia ni se
 * mueve), y quita los que ya no aplican.
 * opciones: { soloProceso, excluirProceso }. Una carpeta sin documentos
 * reutilizados solo se abre si es soloProceso (para quitar accesos viejos).
 * Nunca lanza errores: el dictamen o la carga ya quedaron guardados.
 */
function sincronizarAccesosDirectosDeAlumno(matricula, opciones) {
  const filtro = opciones || {};
  try {
    const inscripciones = leerInscripcionesDeAlumno(matricula).filter(function (inscripcion) {
      return inscripcion.id_proceso !== ID_PROCESO_PRUEBA &&
        inscripcion.id_proceso !== filtro.excluirProceso &&
        (!filtro.soloProceso || inscripcion.id_proceso === filtro.soloProceso);
    });
    if (!inscripciones.length) {
      return 0;
    }
    const documentos = leerDocumentosDeEstudiante(matricula);
    const requisitosPorProceso = leerRequisitosPorProceso();
    const estudiante = buscarPorClave(HOJAS.ESTUDIANTES, 'matricula', matricula) || { matricula: matricula };
    let ajustadas = 0;
    inscripciones.forEach(function (inscripcion) {
      const proceso = obtenerProceso(inscripcion.id_proceso);
      const objetivos = calcularArchivosReutilizados(requisitosPorProceso[proceso.id_proceso] || [], proceso, documentos);
      if (!Object.keys(objetivos).length && filtro.soloProceso !== proceso.id_proceso) {
        return;
      }
      const carpeta = obtenerCarpetaExpediente(construirDatosCarpeta(estudiante, { proceso: proceso, inscripcion: inscripcion }));
      ajustarAccesosDirectos(carpeta, objetivos);
      ajustadas++;
    });
    return ajustadas;
  } catch (error) {
    console.error('No se pudieron actualizar los accesos directos de ' + matricula + ': ' + error.message);
    return 0;
  }
}

/**
 * IDs de Drive de los archivos que el tramite toma de otro: { id: true }.
 */
function calcularArchivosReutilizados(requisitos, proceso, documentos) {
  const objetivos = {};
  requisitos.forEach(function (requisito) {
    const resuelto = resolverRequisito(requisito, proceso, documentos);
    if (resuelto.origen === ORIGEN_DOCUMENTO.REUTILIZADO) {
      const idArchivo = obtenerIdArchivoDrive(resuelto.registro.url_archivo);
      if (idArchivo) {
        objetivos[idArchivo] = true;
      }
    }
  });
  return objetivos;
}

/**
 * Crea los accesos directos que falten y manda a la papelera los que
 * apunten a otro archivo (o esten repetidos).
 */
function ajustarAccesosDirectos(carpeta, objetivos) {
  const presentes = {};
  const accesos = carpeta.getFilesByType(MimeType.SHORTCUT);
  while (accesos.hasNext()) {
    const acceso = accesos.next();
    if (acceso.isTrashed()) {
      continue;
    }
    const destino = acceso.getTargetId();
    if (objetivos[destino] && !presentes[destino]) {
      presentes[destino] = true;
    } else {
      acceso.setTrashed(true);
    }
  }
  Object.keys(objetivos).forEach(function (idArchivo) {
    if (!presentes[idArchivo]) {
      carpeta.createShortcut(idArchivo);
    }
  });
}

/**
 * Revisa los accesos directos de varios alumnos hasta agotar el plazo.
 * Solo toca a quienes tienen algun documento aprobado (los unicos que se
 * pueden reutilizar). Devuelve { revisados, pendientes }.
 */
function sincronizarAccesosDirectosDeVarios(matriculas, plazoMs, opciones) {
  const inicio = Date.now();
  const conAprobados = {};
  leerHoja(HOJAS.DOCUMENTOS).forEach(function (documento) {
    if (normalizarEstatusDocumento(documento.estatus) === ESTATUS_DOCUMENTO.APROBADO) {
      conAprobados[String(documento.matricula || '').trim()] = true;
    }
  });
  const resultado = { revisados: 0, pendientes: 0 };
  matriculas.forEach(function (matricula) {
    if (!conAprobados[matricula]) {
      return;
    }
    if (Date.now() - inicio > plazoMs) {
      resultado.pendientes++;
      return;
    }
    sincronizarAccesosDirectosDeAlumno(matricula, opciones);
    resultado.revisados++;
  });
  return resultado;
}

/**
 * Todos los alumnos que estan en mas de un tramite (solo ellos pueden
 * reutilizar documentos).
 */
function sincronizarTodosLosAccesosDirectos(plazoMs) {
  const tramitesPorAlumno = {};
  leerHoja(HOJAS.ALUMNOS_PROCESO).forEach(function (fila) {
    const matricula = String(fila.matricula || '').trim();
    if (matricula && String(fila.id_proceso || '').trim() !== ID_PROCESO_PRUEBA) {
      tramitesPorAlumno[matricula] = (tramitesPorAlumno[matricula] || 0) + 1;
    }
  });
  const conVarios = Object.keys(tramitesPorAlumno).filter(function (matricula) {
    return tramitesPorAlumno[matricula] > 1;
  });
  return sincronizarAccesosDirectosDeVarios(conVarios, plazoMs);
}

/* ------------------------------------------------------------------ */
/* RF-34: acceso de edicion a la carpeta raiz                          */
/* ------------------------------------------------------------------ */

/**
 * Da o quita permiso de edicion sobre la carpeta raiz segun el estado del
 * usuario. Devuelve un aviso si Drive lo rechazo; el alta del usuario no
 * se revierte por eso.
 */
function actualizarPermisoCarpeta(correo, activo) {
  const correoNormalizado = normalizarCorreo(correo);
  const propietario = normalizarCorreo(Session.getEffectiveUser().getEmail());
  if (!correoNormalizado || correoNormalizado === propietario) {
    return '';
  }
  try {
    const carpeta = obtenerCarpetaRaizDrive();
    const esEditor = carpeta.getEditors().some(function (editor) {
      return normalizarCorreo(editor.getEmail()) === correoNormalizado;
    });
    if (activo && !esEditor) {
      carpeta.addEditor(correoNormalizado);
    } else if (!activo && esEditor) {
      carpeta.removeEditor(correoNormalizado);
    }
    return '';
  } catch (error) {
    console.error('No se pudo actualizar el permiso de ' + correoNormalizado + ': ' + error.message);
    return 'No se pudo actualizar su acceso a la carpeta de Drive; revísalo manualmente.';
  }
}

/**
 * Alinea los editores de la carpeta raiz con la hoja Usuarios: solo
 * administradores y dictaminadores activos (RF-34).
 */
function sincronizarPermisosCarpeta() {
  const resumen = { conAcceso: 0, sinAcceso: 0, avisos: [] };
  leerHoja(HOJAS.USUARIOS).forEach(function (usuario) {
    const rol = normalizarRol(usuario.rol);
    if (!esCorreoTrabajador(usuario.correo) || ROLES_GESTIONABLES.indexOf(rol) === -1) {
      return;
    }
    const activo = esUsuarioActivo(usuario.activo);
    const aviso = actualizarPermisoCarpeta(usuario.correo, activo);
    if (aviso) {
      resumen.avisos.push(usuario.correo + ': ' + aviso);
    } else if (activo) {
      resumen.conAcceso++;
    } else {
      resumen.sinAcceso++;
    }
  });
  return resumen;
}
