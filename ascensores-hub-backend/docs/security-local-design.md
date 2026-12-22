# Primera etapa: usuarios, accesos, sesiones y auditoría

## Objetivo y fuentes

Implementar de principio a fin en la API el bloque de seguridad del modelo
`D:/Dashboard/output/modelo_datos/modelo_portal_mantenimiento_parcial.puml`
y sus reglas en `seguridad_portal.md`, con autenticación local por ahora.
El usuario confirmó que Cognito se implementará después y que las tablas
deben tener nombres en snake_case.

## Enfoque

Usar SQLAlchemy para modelos, consultas parametrizadas y transacciones,
manteniendo FastAPI, PostgreSQL y las capas controller/service/repository.
El repositorio participa en la transacción que controla el servicio; no
confirma cambios por su cuenta. Las migraciones SQL quedan para estructura,
restricciones e índices. No se necesitan funciones almacenadas para los flujos
de esta etapa. Mantener consultas SQL de negocio en archivos no cumple la
preferencia expresada por el usuario.

## Tablas

| Tabla | Función |
| --- | --- |
| rol | Catálogo administrador/cliente, código único y estado |
| usuario | Perfil, rol, estado e identidad |
| usuario_cliente | Asignación única usuario/cliente, acceso completo/parcial y exportación |
| vista | Catálogo resumen, emergencias, preventivos, correctivos e inventario |
| acceso_vista | Asignación única usuario_cliente/local/vista y exportación |
| local | Local de un cliente, nombre, tipo libre y baja lógica |
| cliente | Documento fiscal, razón social y estado |
| sesion | Huella de token, inicio, actividad, vencimiento y revocación |
| audit_logs | Evento, sesión opcional, resultado, entidad, correlación y detalle permitido |

Aplicar la convención actualizada de columnas en snake_case descrita abajo. Resolver el
campo opcional id_distrito de Local en la etapa de su catálogo, sin crear una
referencia sin integridad hacia una tabla inexistente.

## Nombres y auditoría de las tablas

Las nueve tablas usan `eliminado boolean NOT NULL DEFAULT false`, en lugar de
`activo`. `usuario.estado` conserva el estado de la cuenta: activo, bloqueado o inactivo. El acceso requiere además `eliminado=false`.

Todas incluyen estos campos comunes:

| Campo | Uso |
| --- | --- |
| fecha_creacion | Fecha de creación |
| fecha_actualizacion | Fecha del último cambio |
| fecha_eliminacion | Fecha de la baja lógica, nullable |
| id_usuario_creacion | Usuario que creó el registro |
| id_usuario_actualizacion | Usuario que hizo el último cambio |
| id_usuario_eliminacion | Usuario que realizó la baja lógica, nullable |
| eliminado | Indicador de baja lógica; false por defecto |

La API establece fechas y responsables desde el usuario autenticado y rechaza
que el cliente envíe esos campos de auditoría. Bootstrap, importaciones y tareas
del sistema usan responsable NULL cuando no existe un usuario autenticado.
Los IDs de auditoría referencian usuario mediante claves foráneas SQL diferibles,
validadas al confirmar la transacción. Esto permite el bootstrap y conserva la
historia sin borrados en cascada. NULL identifica procesos sin actor autenticado.

Al restaurar un registro se limpian fecha_eliminacion e id_usuario_eliminacion;
el evento anterior permanece en audit_logs. Esta tabla también tiene los siete
campos comunes, pero no dispone de endpoints ordinarios para editar o borrar eventos.

usuario_cliente y acceso_vista usan fecha_asignacion y fecha_deshabilitacion.
sesion usa fecha_inicio, fecha_ultima_actividad, fecha_expiracion y fecha_revocacion;
cerrar o revocar una sesión también establece eliminado=true y su auditoría.
audit_logs usa fecha_evento para el momento del evento.
tipo_local admite texto libre, sin CHECK de categorías en PostgreSQL.

## Autenticación local: decisión propuesta

Agregar a usuario un campo nullable contrasena_hash para cuentas locales.
Mantener emisor_identidad y sujeto_identidad: emisor `local` y sujeto estable
para las cuentas creadas en esta etapa. Una cuenta local activa requiere hash
válido. Usar Argon2 mediante la dependencia existente. No guardar contraseñas
ni tokens en claro ni incluir hashes en respuestas o auditoría.

Separar la verificación local de credenciales de la creación de sesiones y de
la autorización. La integración futura de Cognito deberá validar identidad
externa antes de reutilizar esos servicios, sin enlazar usuarios solo por correo.
No incorporar endpoints ficticios de Cognito ni dependencias AWS ahora.

## Flujos de API

1. Bootstrap explícito de un administrador local; contraseña proporcionada por
   configuración, sin valores predeterminados publicados.
2. Administrador consulta catálogos, crea/edita clientes y locales, y administra
   usuarios, asignaciones de cliente y accesos por local/vista.
3. Login valida credenciales y estados, crea sesión y registra auditoría.
   Intentos denegados se auditan sin crear sesiones ficticias.
4. Consulta de sesión devuelve perfil y asignaciones a múltiples clientes.
   Los contratos que asumen un solo id_cliente deben adaptarse explícitamente.
5. Cada petición valida sesión, usuario, rol y alcance vigente. Proveer una
   consulta de acceso efectivo para comprobar cliente/local/vista/exportación.
6. Logout marca la sesión como revocada; bloqueo, desactivación o cambio de rol
   revocan las sesiones afectadas. Cambio de contraseña revoca las del usuario.
7. Auditoría consultable únicamente por administrador, con paginación y sin
   endpoints ordinarios para editarla o borrarla.

## Reglas y transacciones

- Administrador global sin usuario_cliente; cliente sin asignaciones no ve datos.
- Completo permite locales y vistas activos del cliente. Parcial exige la
  combinación activa correspondiente; nunca basta conocer un identificador.
- Validar pertenencia local/cliente con bloqueo transaccional de los registros
  involucrados; impedir cambiar el cliente de un local existente.
- Pasar de parcial a completo desactiva detalles en la misma transacción.
  Pasar a parcial no reactiva permisos antiguos.
- Exportación denegada inicialmente; completo usa usuario_cliente y parcial usa
  acceso_vista para cada combinación solicitada.
- Índices únicos para códigos, identidad emisor/sujeto, usuario normalizado,
  asignaciones y huella de sesión. Índices para relaciones y consultas de
  sesión/auditoría; checks para estados y fechas coherentes.
- Sesión con vencimiento absoluto configurable y 20 minutos de inactividad.
  La comprobación ocurre antes de actualizar actividad. Un endpoint explícito
  de interacción evita que lecturas automáticas prolonguen la sesión.
- Conservar inicialmente Bearer para el contrato HTTP existente; revisar cookies
  HttpOnly y CSRF al integrar Cognito y el cliente web.
- Cambio administrativo y auditoría se confirman juntos. Denegaciones se
  registran fuera de la transacción revertida; si no es posible auditar un cambio,
  no se confirma. Detalle usa claves permitidas y excluye secretos.
- Sesiones y auditoría se conservan sin borrados en cascada de sus actores.

## Schemas, DDL y alcance actualizado

Por indicación del usuario, se retira la migración inicial y la migración
consolidada. Solo se crean las nueve tablas solicitadas, en un archivo SQL por
tabla con sus índices, restricciones y comentarios de tabla/columnas.
CREATE TABLE y CREATE INDEX usan IF NOT EXISTS. No se renombra ni elimina
ninguna tabla anterior.

Se recomienda un único schema propio portal para este bloque, configurable
mediante DB_SCHEMA. No usar un schema por cliente. El runtime limita su
search_path al schema configurado y el ejecutor lo crea de forma defensiva.
schema_migrations es el registro técnico de aplicación de archivos.

La creación idempotente no reconcilia estructuras distintas. Si una tabla
existente no tiene las columnas esperadas, el ejecutor falla sin cambiarla;
los cambios de tipos/restricciones requieren DDL explícito.

La actividad y su importador quedan como compatibilidad opcional de esquemas
anteriores ya preparados. El demo predeterminado solo escribe seguridad.
Las pruebas de compatibilidad preparan sus tablas anteriores con SQLAlchemy
en su propio entorno, sin introducirlas en las migraciones de esta etapa.

## Criterio de término

Con una base de pruebas migrada se puede crear el administrador, crear cliente
y local, crear usuario, asignarle acceso, iniciar sesión, consultar su alcance,
denegar otro cliente, retirar un permiso, revocar la sesión y consultar los
eventos asociados, sin SQL de negocio escrito manualmente ni dependencia de AWS.
