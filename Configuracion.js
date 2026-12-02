/**
 * Configuracion.js
 * Constantes del sistema y lectura de los parametros de la hoja Configuracion.
 * Regla: ningun texto "magico" vive fuera de este archivo (seccion 9).
 */

// ID del libro maestro guardado en Propiedades del Script.
const PROPIEDAD_LIBRO_MAESTRO = 'UTP_DICTAMEN_SPREADSHEET_ID';

// Nombres de las hojas del libro maestro (seccion 6).
const HOJAS = {
  USUARIOS: 'Usuarios',
  ESTUDIANTES: 'Estudiantes',
  DOCUMENTOS: 'Documentos',
  HISTORIAL: 'Historial',
  CONFIGURACION: 'Configuracion',
  PROCESOS: 'Procesos',
  REQUISITOS_PROCESO: 'RequisitosProceso',
  ALUMNOS_PROCESO: 'AlumnosProceso'
};

// Encabezados de cada hoja, en el orden exacto en que se crean (seccion 6).
// Una columna nueva se agrega al final: instalarSistema() la anexa a la hoja
// existente sin mover las demas.
const COLUMNAS_HOJAS = {
  USUARIOS: ['correo', 'nombre', 'rol', 'activo', 'fecha_alta'],
  ESTUDIANTES: ['matricula', 'nombre', 'correo_institucional', 'correo_personal', 'telefono', 'carrera', 'generacion', 'estatus_general'],
  // Expediente unico del alumno: cada fila es un archivo y recuerda en que
  // proceso se subio. Un proceso posterior puede reutilizarlo (ServicioProcesos.js).
  // datos_adicionales: JSON con los campos que el alumno captura para ese
  // documento (por ejemplo, legalizacion y periodo de estudios del certificado).
  DOCUMENTOS: ['id_documento', 'matricula', 'tipo_documento', 'url_archivo', 'estatus', 'observaciones', 'fecha_carga', 'fecha_dictamen', 'dictaminador', 'id_proceso', 'fecha_emision', 'datos_adicionales'],
  HISTORIAL: ['id_registro', 'fecha_hora', 'usuario', 'matricula', 'tipo_documento', 'estatus_anterior', 'estatus_nuevo', 'observacion'],
  CONFIGURACION: ['clave', 'valor'],
  // Tramites que el Administrador enciende o apaga (nuevo ingreso, titulacion...).
  // anio: ciclo al que pertenece; agrupa sus carpetas en Drive (Raiz -> Anio -> Tramite).
  PROCESOS: ['id_proceso', 'nombre', 'activo', 'fecha_apertura', 'fecha_cierre', 'fecha_alta', 'anio'],
  // Documentos que pide cada proceso y si se pueden reutilizar.
  REQUISITOS_PROCESO: ['id_proceso', 'tipo_documento', 'regla', 'vigencia_meses', 'orden'],
  // Alumnos habilitados en cada proceso, con su carrera y generacion de ese
  // tramite y el correo del dictaminador asignado (vacio = sin asignar).
  ALUMNOS_PROCESO: ['id_proceso', 'matricula', 'carrera', 'generacion', 'estatus', 'fecha_alta', 'dictaminador']
};

// Roles del sistema (seccion 3).
const ROLES = {
  ADMINISTRADOR: 'Administrador',
  DICTAMINADOR: 'Dictaminador',
  ESTUDIANTE: 'Estudiante'
};

// Roles que el Administrador puede dar de alta o modificar (RF-22).
const ROLES_GESTIONABLES = [ROLES.DICTAMINADOR, ROLES.ADMINISTRADOR];

// Estatus de los documentos (seccion 5).
const ESTATUS_DOCUMENTO = {
  PENDIENTE: 'Pendiente',
  EN_REVISION: 'En Revision',
  APROBADO: 'Aprobado',
  OBSERVADO: 'Observado'
};

// Estatus calculado de un expediente completo.
const ESTATUS_EXPEDIENTE = {
  PENDIENTE: 'Pendiente',
  EN_REVISION: 'En Revision',
  OBSERVADO: 'Observado',
  COMPLETO: 'Completo'
};

// Dominios permitidos (RF-01): personal administrativo y estudiantes.
const DOMINIO_TRABAJADORES = '@utpuebla.edu.mx';
const DOMINIO_ESTUDIANTE = '@alumno.utpuebla.edu.mx';

// Catalogo de documentos que un proceso puede pedir, con los formatos que
// acepta cada uno. Los documentos escaneados van en PDF; la fotografia de
// titulacion en JPG o PNG. Los nombres son los que ve el alumno.
//
// Por documento tambien se define (todo opcional):
//   revision: lo que el navegador revisa antes de subir un PDF escaneado
//     (color obligatorio, ambos lados y resolucion minima en ppp). Es una
//     ayuda para el alumno; la decision final es del dictaminador.
//   campos: datos que el alumno captura junto con el archivo.
//   verificacion: lista que ve el dictaminador al revisarlo.
//   observacionesRapidas: textos que el dictaminador agrega con un clic.
// Las guias de titulacion piden acta y certificado escaneados a color, por
// ambos lados y entre 200 y 300 ppp.
const REVISION_ESCANEO = { color: true, ambosLados: true, pppMinimo: 200 };
const OBSERVACIONES_ESCANEO = [
  'El documento no es legible; vuelve a escanearlo.',
  'El documento no está a color; escanéalo a color a partir del original.',
  'Falta el reverso; escanea el documento por ambos lados.',
  'Parece escaneado con celular; usa escáner o impresora multifuncional.'
];
const CATALOGO_DOCUMENTOS = [
  {
    tipo: 'CURP', formatos: ['PDF'],
    verificacion: ['Legible', 'Fecha de emisión vigente', 'Los datos coinciden con el acta'],
    observacionesRapidas: ['Descarga tu CURP actualizada desde gob.mx/curp.', 'La CURP no coincide con la del acta de nacimiento.']
  },
  {
    tipo: 'Acta de nacimiento', formatos: ['PDF'], revision: REVISION_ESCANEO,
    verificacion: ['A color', 'Ambos lados', 'Legible', 'La CURP coincide'],
    observacionesRapidas: OBSERVACIONES_ESCANEO
  },
  {
    tipo: 'Certificado', formatos: ['PDF'], revision: REVISION_ESCANEO,
    campos: [
      {
        clave: 'legalizado', etiqueta: '¿Tu certificado está legalizado?', etiquetaCorta: 'Legalizado', tipo: 'opcion',
        opciones: [
          { valor: 'si', etiqueta: 'Sí, está legalizado (la legalización va en el mismo archivo)', resumen: 'Sí' },
          { valor: 'no_requiere', etiqueta: 'No requiere legalización (CETIS, CBTIS, CONALEP, CECYTE, IPN, UNAM, Acuerdo 286...)', resumen: 'No requiere' },
          { valor: 'no', etiqueta: 'No, todavía no lo legalizo', resumen: 'No', aviso: 'Si tu certificado requiere legalización y no la incluyes, será observado.' }
        ]
      },
      { clave: 'inicio_estudios', etiqueta: 'Inicio del periodo de estudios', etiquetaCorta: 'Inicio de estudios', tipo: 'mes' },
      { clave: 'fin_estudios', etiqueta: 'Fin del periodo de estudios', etiquetaCorta: 'Fin de estudios', tipo: 'mes', posteriorA: 'inicio_estudios' }
    ],
    verificacion: ['A color', 'Ambos lados', 'Legible', 'La legalización coincide con lo capturado', 'El periodo de estudios coincide', 'La CURP coincide'],
    observacionesRapidas: OBSERVACIONES_ESCANEO.concat([
      'Falta la legalización del certificado; anéxala en el mismo archivo.',
      'El periodo de estudios que capturaste no coincide con el certificado.'
    ])
  },
  {
    tipo: 'Fotografía digital', formatos: ['JPG', 'PNG'],
    verificacion: ['Fondo blanco', 'Vestimenta formal', 'Rostro, frente y orejas descubiertos', 'Sin accesorios', '708 x 1062 pixeles'],
    observacionesRapidas: ['La fotografía debe tener fondo blanco.', 'Usa vestimenta formal (saco oscuro y camisa o blusa blanca).',
      'Retira accesorios que cubran el rostro (lentes, gorra, piercing).', 'La imagen debe medir 708 x 1062 pixeles (6 x 9 cm).']
  },
  { tipo: 'Identificación oficial', formatos: ['PDF'], verificacion: ['Vigente', 'Legible', 'Ambos lados'], observacionesRapidas: OBSERVACIONES_ESCANEO },
  { tipo: 'Comprobante de domicilio', formatos: ['PDF'], verificacion: ['Máximo 3 meses de emisión', 'Legible'], observacionesRapidas: ['El comprobante tiene más de 3 meses de emisión.'] },
  { tipo: 'Título de TSU', formatos: ['PDF'], revision: REVISION_ESCANEO, verificacion: ['A color', 'Ambos lados', 'Legible'], observacionesRapidas: OBSERVACIONES_ESCANEO },
  { tipo: 'Pago de trámite de titulación', formatos: ['PDF'], verificacion: ['Es el comprobante fiscal', 'Nombre completo del alumno'], observacionesRapidas: ['Sube el comprobante fiscal; no se aceptan vouchers, tickets ni capturas de pantalla.'] },
  { tipo: 'Pago de expedición de título', formatos: ['PDF'], verificacion: ['Es el comprobante fiscal', 'Nombre completo del alumno'], observacionesRapidas: ['Sube el comprobante fiscal; no se aceptan vouchers, tickets ni capturas de pantalla.'] }
];

// Tipos de campo adicional y su formato. "mes" se captura como aaaa-mm.
const TIPOS_CAMPO_ADICIONAL = { OPCION: 'opcion', MES: 'mes' };
const PATRON_MES = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ANIO_MINIMO_ESTUDIOS = 1950;

// Nombres de todos los documentos del catalogo.
const TIPOS_DOCUMENTO = CATALOGO_DOCUMENTOS.map(function (documento) {
  return documento.tipo;
});

// Documentos del proceso de nuevo ingreso con el que nacio el sistema; la
// migracion (Instalacion.js) los usa para crear ese primer proceso.
const TIPOS_DOCUMENTO_NUEVO_INGRESO = ['CURP', 'Acta de nacimiento', 'Certificado'];

// Formatos de archivo que reconoce el sistema (RF-09). Cada documento del
// catalogo acepta un subconjunto de estos.
const FORMATOS_ARCHIVO = ['PDF', 'JPG', 'PNG'];

// Reglas de reutilizacion de un requisito (ServicioProcesos.js):
// NUEVO = siempre se pide; APROBADO = se toma el ultimo aprobado de otro
// proceso; VIGENTE = se toma solo si su fecha de emision esta dentro de la
// vigencia en meses, contada desde la apertura del proceso.
const REGLAS_REUTILIZACION = {
  NUEVO: 'NUEVO',
  APROBADO: 'APROBADO',
  VIGENTE: 'VIGENTE'
};
const ETIQUETAS_REGLAS_REUTILIZACION = {
  NUEVO: 'Pedir siempre uno nuevo',
  APROBADO: 'Reutilizar si ya está aprobado',
  VIGENTE: 'Reutilizar si sigue vigente'
};
const VIGENCIA_MAXIMA_MESES = 120;

// Origen del documento que usa un alumno en un proceso.
const ORIGEN_DOCUMENTO = {
  PROPIO: 'propio',
  REUTILIZADO: 'reutilizado',
  NINGUNO: 'ninguno'
};

// Prefijo y longitud del nombre de un proceso.
const PREFIJO_ID_PROCESO = 'PRO-';
const LONGITUD_MAXIMA_NOMBRE_PROCESO = 80;

// Rango aceptado para el anio de un tramite. Si el Administrador no lo
// indica, se toma el anio de la fecha de apertura (o el actual).
const ANIO_MINIMO_TRAMITE = 2020;
const ANIOS_ADELANTE_TRAMITE = 5;

// Proceso interno de la prueba de carga: no aparece en ningun panel.
const ID_PROCESO_PRUEBA = 'PRO-PRUEBA-DE-CARGA';

// Rango permitido del tamano maximo de archivo en megabytes (RF-10).
const RANGO_TAMANIO_ARCHIVO_MB = { MINIMO: 2, MAXIMO: 5 };

// Plantillas de correo predeterminadas (RF-29). Los marcadores {{clave}}
// se sustituyen al enviar; el Administrador puede editarlas en su panel.
// Son solo el mensaje: los datos del alumno, la tabla de documentos con la
// observacion y el pie los agrega el formato de correo.html.
const PLANTILLAS_CORREO_PREDETERMINADAS = {
  ASUNTO_CORREO_PENDIENTE: 'Documentos pendientes - Dictaminación UTP {{generacion}}',
  PLANTILLA_CORREO_PENDIENTE: [
    'Hola {{nombre}}:',
    '',
    'Aún no recibimos todos los documentos de tu expediente de nuevo ingreso. Te falta: {{faltantes}}.',
    '',
    'Ingresa al sistema y súbelos en formato PDF. Abajo puedes ver el estatus de cada uno.'
  ].join('\n'),
  ASUNTO_CORREO_RECIBIDO: 'Recibimos tu {{documento}} - Dictaminación UTP {{generacion}}',
  PLANTILLA_CORREO_RECIBIDO: [
    'Hola {{nombre}}:',
    '',
    'Recibimos tu documento "{{documento}}" y ya está en revisión. Te avisaremos por correo si necesita corrección.',
    '',
    'Este correo es tu acuse de recibo; no necesitas responderlo.'
  ].join('\n'),
  ASUNTO_CORREO_OBSERVADO: 'Documento observado - Dictaminación UTP {{generacion}}',
  PLANTILLA_CORREO_OBSERVADO: [
    'Hola {{nombre}}:',
    '',
    'Revisamos tu expediente y tu documento "{{documento}}" necesita corrección. Abajo encontrarás la observación del dictaminador.',
    '',
    'Ingresa al sistema, corrige el documento y vuelve a subirlo en formato PDF.'
  ].join('\n'),
  ASUNTO_CORREO_COMPLETO: 'Expediente completo - Dictaminación UTP {{generacion}}',
  PLANTILLA_CORREO_COMPLETO: [
    'Hola {{nombre}}:',
    '',
    '¡Felicidades! Todos tus documentos fueron aprobados y tu expediente de nuevo ingreso quedó completo.',
    '',
    'Ya no necesitas realizar ninguna acción en el sistema.'
  ].join('\n')
};

// Claves de configuracion de las plantillas de correo (RF-29).
const CLAVES_PLANTILLAS_CORREO = Object.keys(PLANTILLAS_CORREO_PREDETERMINADAS);

// Claves y valores por defecto de la hoja Configuracion (RF-26 y RF-29).
const CONFIGURACION_PREDETERMINADA = Object.assign({
  TAMANIO_MAXIMO_ARCHIVO_MB: '5',
  GENERACION_ACTIVA: '2027'
}, PLANTILLAS_CORREO_PREDETERMINADAS);

// Claves validas de configuracion (RF-26).
const CLAVES_CONFIGURACION = Object.keys(CONFIGURACION_PREDETERMINADA);

// Marcadores que acepta cada plantilla; uno distinto se rechaza al guardar
// para que el estudiante nunca reciba un {{texto}} sin sustituir.
const MARCADORES_PLANTILLA = {
  ASUNTO_CORREO_PENDIENTE: ['nombre', 'matricula', 'generacion'],
  PLANTILLA_CORREO_PENDIENTE: ['nombre', 'matricula', 'faltantes', 'generacion'],
  ASUNTO_CORREO_RECIBIDO: ['nombre', 'matricula', 'documento', 'generacion'],
  PLANTILLA_CORREO_RECIBIDO: ['nombre', 'matricula', 'documento', 'generacion'],
  ASUNTO_CORREO_OBSERVADO: ['nombre', 'matricula', 'documento', 'generacion'],
  PLANTILLA_CORREO_OBSERVADO: ['nombre', 'matricula', 'documento', 'observacion', 'dictaminador', 'generacion'],
  ASUNTO_CORREO_COMPLETO: ['nombre', 'matricula', 'generacion'],
  PLANTILLA_CORREO_COMPLETO: ['nombre', 'matricula', 'generacion']
};

// Longitudes maximas de las plantillas de correo (RNF-06).
const LONGITUD_MAXIMA_ASUNTO_CORREO = 150;
const LONGITUD_MAXIMA_CUERPO_CORREO = 3000;

// Minimo de correos disponibles en la cuota diaria de MailApp para intentar
// un envio; por debajo se omite y se registra el motivo (RNF-10).
const CUOTA_MINIMA_CORREOS = 1;

// Recordatorio a alumnos con documentos pendientes. Se reservan correos de
// la cuota diaria para que los avisos de observado, acuse y completo no se
// queden sin salir el mismo dia. Lo que no alcance se envia al dia siguiente.
const RESERVA_CUOTA_RECORDATORIO = 150;
const TIEMPO_RECORDATORIO_MS = 4 * 60 * 1000;
const LOTE_HISTORIAL_RECORDATORIO = 50;
const ESPERA_SIGUIENTE_DIA_MS = 24 * 60 * 60 * 1000;
const ESPERA_CONTINUAR_RECORDATORIO_MS = 60 * 1000;
const FUNCION_CONTINUAR_RECORDATORIO = 'continuarRecordatorioPendientes';
const PROPIEDAD_CAMPANIA_RECORDATORIO = 'UTP_DICTAMEN_CAMPANIA_RECORDATORIO';
const TIPO_HISTORIAL_CORREO = 'CORREO';
// Cambios a los tramites (alta, edicion, encendido) en el Historial.
const TIPO_HISTORIAL_PROCESO = 'PROCESO';
// Asignaciones de alumnos a dictaminadores en el Historial.
const TIPO_HISTORIAL_ASIGNACION = 'ASIGNACION';

// Filtro de asignacion en el panel del dictaminador. Con TODOS se ven todos
// los alumnos del tramite, primero los propios, luego los sin asignar y al
// final los de otros dictaminadores.
const FILTROS_ASIGNACION = {
  TODOS: 'todos',
  MIOS: 'mios',
  SIN_ASIGNAR: 'sin-asignar'
};
const ORDEN_ASIGNACION = { PROPIO: 0, SIN_ASIGNAR: 1, OTRO: 2 };
// Maximo de alumnos que se asignan de una vez con la seleccion multiple.
const MAXIMO_ASIGNACION_MULTIPLE = 500;
const ESTATUS_HISTORIAL_RECORDATORIO = 'Recordatorio enviado';

// Prefijos de los identificadores unicos (seccion 6).
const PREFIJOS_ID = {
  HISTORIAL: 'HIS-',
  DOCUMENTO: 'DOC-'
};

// Cantidad de registros por pagina del historial (RF-24).
const LIMITE_PAGINA_HISTORIAL = 50;

// Registros mas recientes que se muestran en el historial de un alumno y en
// la actividad de un usuario; el historial completo lo consulta el Administrador.
const LIMITE_HISTORIAL_ESTUDIANTE = 100;
const LIMITE_ACTIVIDAD_USUARIO = 100;

// Umbral para cambiar de lecturas fila por fila a una lectura completa.
const MAXIMO_LECTURAS_INDIVIDUALES = 20;

// Nombre con el que el estudiante ve las acciones del personal en su historial.
const NOMBRE_PERSONAL_PARA_ESTUDIANTE = 'Servicios Escolares';

// Sesion de la app sobre la identidad de Google. CacheService admite como
// maximo 6 horas; cada accion renueva el plazo, asi que expira por inactividad.
const DURACION_SESION_SEGUNDOS = 2 * 60 * 60;
const PREFIJO_CACHE_SESION = 'sesion_';

// Columnas del CSV para habilitar alumnos en un tramite (RF-25), y las que
// se pueden actualizar de un alumno que ya existe.
const COLUMNAS_IMPORTACION_OBLIGATORIAS = ['matricula', 'nombre', 'correo_institucional', 'carrera', 'generacion'];
const COLUMNAS_ACTUALIZABLES_IMPORTACION = ['nombre', 'correo_institucional', 'correo_personal', 'telefono', 'carrera', 'generacion'];
// Columna opcional del CSV con el correo del dictaminador asignado.
const COLUMNA_IMPORTACION_DICTAMINADOR = 'dictaminador';

// Longitud maxima de una generacion (Configuracion y procesos).
const LONGITUD_MAXIMA_GENERACION = 30;

// Acciones del parametro ?accion= que entiende doGet (inicio y cierre de sesion).
const ACCIONES_SESION = {
  INGRESAR: 'ingresar',
  SALIR: 'salir'
};

// Pagina de Google para elegir otra cuenta sin cerrar las demas.
// Partes de la URL de la app (id del despliegue y exec/dev) para rearmarla
// con el dominio de quien entra.
const URL_BASE_APPS_SCRIPT = 'https://script.google.com';
const PATRON_URL_DESPLIEGUE = /\/macros\/s\/([^/?#]+)\/(exec|dev)/;
const URL_CAMBIAR_CUENTA_GOOGLE ='https://accounts.google.com/AccountChooser?continue=';

// Mensajes de Google (en ingles o espanol) que indican saturacion o una
// falla pasajera de un servicio; se responden como OCUPADO para reintentar.
const PATRON_ERROR_TEMPORAL_GOOGLE = /too many|demasiad|simult|timed out|time ?out|tiempo de espera|temporar|unavailable|no (est[aá] )?disponible|try again|int[eé]ntalo de nuevo|service error|error de servicio|rate limit|lock/i;

// Espera maxima del LockService en milisegundos (RNF-03).
const TIEMPO_ESPERA_BLOQUEO_MS = 30000;

// Carpeta raiz de Drive donde se guardan los expedientes (RF-32).
// El ID se configura en Propiedades del Script para usar una carpeta compartida.
const PROPIEDAD_CARPETA_RAIZ_DRIVE = 'UTP_DICTAMEN_CARPETA_RAIZ_ID';
const NOMBRE_CARPETA_RAIZ_DRIVE = 'Dictaminacion UTP - Nuevo ingreso';
const CARPETA_SIN_GENERACION = 'Sin generacion';
const CARPETA_SIN_CARRERA = 'Sin carrera';

// Creacion de carpetas por estudiante (RF-32). Al importar se usa un plazo
// corto para no hacer esperar al Administrador; lo que falte lo termina un
// activador en segundo plano con un plazo menor al limite de 6 minutos (RNF-04).
const TIEMPO_CARPETAS_IMPORTACION_MS = 45 * 1000;
const TIEMPO_CARPETAS_SEGUNDO_PLANO_MS = 4 * 60 * 1000;
const ESPERA_ACTIVADOR_CARPETAS_MS = 60 * 1000;
const FUNCION_CONTINUAR_CARPETAS = 'continuarCreacionCarpetas';

// Cache del ID de la carpeta de cada matricula: evita tres busquedas en
// Drive por cada carga de archivo (criterio de 200 cargas simultaneas).
const PREFIJO_CACHE_CARPETA = 'carpeta_';
const DURACION_CACHE_CARPETA_SEGUNDOS = 6 * 60 * 60;

// Accesos directos a documentos reutilizados: al habilitar alumnos se crean
// los que alcancen en este plazo; el resto, con acomodarCarpetasPorAnio().
const TIEMPO_ACCESOS_DIRECTOS_IMPORTACION_MS = 30 * 1000;

// Prueba de carga (criterio "200 cargas simultaneas"). Sus alumnos se
// distinguen por el prefijo de matricula, no aparecen en reportes ni para
// dictaminar y se guardan en una carpeta aparte de Drive.
const PREFIJO_MATRICULA_PRUEBA = 'PRUEBA-';
const NOMBRE_GRUPO_PRUEBA = 'Prueba de carga';
const MAXIMO_ALUMNOS_PRUEBA = 200;
const DIGITOS_MATRICULA_PRUEBA = 4;

// Hojas que vacia reiniciarDatosDelSistema (Instalacion.js). Usuarios,
// Configuracion y la definicion de los procesos se conservan.
const HOJAS_REINICIABLES = [HOJAS.ESTUDIANTES, HOJAS.DOCUMENTOS, HOJAS.HISTORIAL, HOJAS.ALUMNOS_PROCESO];
const PREFIJO_RESPALDO_LIBRO = 'Respaldo antes de reinicio - ';

// Conversion de unidades para validar el tamano maximo (RF-10).
const BYTES_POR_MEGABYTE = 1024 * 1024;

// Estatus en los que el estudiante puede cargar o reemplazar (RF-13 y RF-14).
const ESTATUS_CARGA_PERMITIDA = [ESTATUS_DOCUMENTO.PENDIENTE, ESTATUS_DOCUMENTO.OBSERVADO];

// Estatus que puede asignar un dictaminador (RF-18 y RF-19).
const ESTATUS_DICTAMEN_PERMITIDOS = [ESTATUS_DOCUMENTO.APROBADO, ESTATUS_DOCUMENTO.OBSERVADO];

// Alias tolerado: el modelo no define Rechazado, se trata como Observado.
const ESTATUS_RECHAZADO_ALIAS = 'Rechazado';

// Longitud maxima de una observacion de dictamen (RNF-06).
const LONGITUD_MAXIMA_OBSERVACION = 1000;

// Tipo MIME de cada formato aceptado (RF-09).
const TIPOS_MIME_ARCHIVO = {
  PDF: 'application/pdf',
  JPG: 'image/jpeg',
  PNG: 'image/png'
};

// Firmas binarias para confirmar que el contenido coincide con el formato (RNF-06).
const FIRMAS_ARCHIVO = {
  PDF: [0x25, 0x50, 0x44, 0x46],
  JPG: [0xFF, 0xD8, 0xFF],
  PNG: [0x89, 0x50, 0x4E, 0x47]
};

/**
 * Devuelve todos los parametros de configuracion uniendo la hoja
 * Configuracion con los valores predeterminados (RF-26).
 */
function obtenerValoresConfiguracion() {
  const valores = Object.assign({}, CONFIGURACION_PREDETERMINADA);
  try {
    leerHoja(HOJAS.CONFIGURACION).forEach(function (fila) {
      const clave = String(fila.clave || '').trim();
      if (clave) {
        valores[clave] = String(fila.valor === undefined || fila.valor === null ? '' : fila.valor);
      }
    });
  } catch (error) {
    // Mientras la hoja no exista se trabajan los valores predeterminados.
    console.warn('Hoja Configuracion no disponible: ' + error.message);
  }
  return valores;
}

/**
 * Devuelve el valor de una clave de configuracion o su predeterminado.
 */
function obtenerValorConfiguracion(clave) {
  const valores = obtenerValoresConfiguracion();
  return valores[clave] !== undefined ? valores[clave] : CONFIGURACION_PREDETERMINADA[clave];
}
