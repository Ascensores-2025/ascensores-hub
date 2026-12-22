# Arquitectura del backend

## Capas y transacciones

FastAPI → controller → service → repository/SQLAlchemy → PostgreSQL.

Los controllers validan cuerpos con Pydantic y no deciden permisos. Los servicios
resuelven el usuario y ámbito actuales, coordinan repositorios y solicitan auditoría.
Los repositorios construyen expresiones parametrizadas con SQLAlchemy y gestionan
las transacciones. Una Session se crea por petición; los cambios y su auditoría
se confirman juntos y un error revierte la operación.

## Responsabilidad de los modulos

Los schemas Pydantic siguen los mismos contextos que los modelos, con archivos
por entidad en `schemas/identidad_acceso`, `schemas/clientes` y `schemas/auditoria`.
`schemas/base.py` define configuracion y tipos compartidos; los campos comunes
de auditoria se definen en `schemas/auditoria/campos.py`.

| Contexto | Controller | Service | Repository |
| --- | --- | --- | --- |
| Usuario | usuario_controller | usuario_service | usuario_repository |
| Acceso, roles, vistas y asignaciones | acceso_controller | acceso_service | acceso_repository |
| Cliente y local | cliente_controller | cliente_service | cliente_repository |
| Autenticacion de credenciales | auth_controller | autenticacion_service | identidad_repository |
| Sesiones y revocacion | sesion_controller | sesion_service | sesion_repository |
| Eventos y consulta de auditoria | auditoria_controller | auditoria_service | auditoria_repository |

Los servicios coordinan estos contextos mediante sus repositorios y validan permisos.
Los repositorios conservan los límites de transacción y el orden de los bloqueos.
`mutations.py` coordina las escrituras administrativas y su auditoría; la política
transaccional común se encuentra en `src/repositories/persistence.py`.
Las rutas HTTP existentes se conservan, incluidas `/auth/session` y `/auth/access`.
Los modulos generales de administracion y autenticacion anteriores se sustituyen por
estos propietarios concretos; los consumidores internos y las pruebas usan sus imports.

Las FK de responsables se instalan en SQL, sin agregar relaciones ORM ni consultas
de validacion previas. PostgreSQL impide confirmar IDs de usuario inexistentes.
Si una instalacion anterior contiene responsables huerfanos, la migracion revierte
y exige corregir sus datos antes de reintentarse; no borra ni sustituye esos IDs.

Los archivos SQL están exclusivamente en [migrations/](../migrations/), para DDL:
tablas, claves, checks e índices. No hay archivos de SELECT/INSERT/UPDATE/DELETE
de negocio ni funciones almacenadas para esta etapa. El ejecutor de migraciones
usa una transacción y bloqueo asesor de PostgreSQL; su control de versiones
también usa SQLAlchemy.

## Modelo de seguridad

### Contextos de persistencia

Los modelos se organizan por contexto y cada tabla tiene su propio archivo:

- [identidad_acceso/](../src/models/identidad_acceso/): usuario, rol, usuario_cliente,
  vista, acceso_vista y sesion. La asignación usuario_cliente pertenece al contexto
  que concede permisos; referencia al cliente por su identificador.
- [clientes/](../src/models/clientes/): cliente y local, con la pertenencia de locales
  al cliente.
- [auditoria/](../src/models/auditoria/): audit_logs, para los eventos registrados
  por los flujos de aplicación.
- [base.py](../src/models/base.py): registro SQLAlchemy y campos de auditoría comunes,
  ordenados al final mediante sort_order.

Los contextos comparten una base de datos, metadata y transacciones para conservar
las FK y la atomicidad actual. Los modelos no importan entidades de otros contextos;
las referencias entre tablas se declaran por nombre. Los servicios de aplicación
coordinan autenticación, permisos y cambios de clientes.
[security.py](../src/models/security.py) conserva únicamente exports compatibles
para consumidores anteriores; ya no contiene definiciones de tablas.

Esta es una organización de persistencia por contextos inspirada en DDD. Las clases
SQLAlchemy siguen siendo modelos de persistencia; no se presentan como un dominio
independiente del ORM ni como agregados con todas sus reglas encapsuladas.

El correo de usuario es opcional y se guarda como NULL cuando no se proporciona;
los scripts no inventan direcciones. emisor_identidad identifica el proveedor
que autentica la cuenta (local actualmente), y sujeto_identidad su identificador
estable dentro de ese proveedor. No son credenciales ni contienen tokens.

La fuente es el modelo parcial y seguridad_portal.md de D:/Dashboard/output/modelo_datos.
Las tablas propias son rol, usuario, usuario_cliente, vista, acceso_vista, cliente,
local, sesion y audit_logs. Los nombres y campos usan snake_case.

- Usuario tiene un rol global e identidad; no guarda id_cliente.
- UsuarioCliente relaciona usuario y cliente de forma única y define acceso
  completo/parcial y exportación.
- AccesoVista habilita local/vista de una asignación parcial, con unicidad del
  triple. El servicio comprueba la pertenencia del local al cliente bloqueando
  los registros implicados; las claves foráneas individuales no bastan.
- Administrador global no tiene asignaciones. Completo concede consulta a los
  locales y vistas activos del cliente, sin administración de cuentas.
- Parcial sin detalles activos y usuario sin asignaciones no conceden acceso.
- Al convertir parcial a completo se desactivan los detalles en la misma
  transacción. Convertir a parcial no recupera permisos anteriores.
- Exportar se comprueba por asignación completa o por cada detalle parcial.
  La API incluye comprobación de permisos; no genera exportaciones en esta etapa.

Los servicios usan bloqueos de fila y refrescan los registros bloqueados para no
decidir con objetos obsoletos de la Session. Las colisiones de unicidad y los
conflictos transaccionales reconocidos devuelven 409 después de rollback.
Las bajas son lógicas: las rutas ordinarias no eliminan actores ni auditoría.

## Identidad y sesiones

Por ahora se usa autenticación local con Argon2 y contrasena_hash nullable en
usuario. Emisor local y sujeto estable identifican estas cuentas. El verificador
local está separado de la autorización y las sesiones para incorporar Cognito
después; no existe un endpoint que acepte identidades externas sin verificar.

Tras login se genera una credencial opaca aleatoria y se guarda únicamente su
huella SHA-256. La credencial viaja como Bearer. Cada petición comprueba sesión,
vencimiento absoluto, 20 minutos de inactividad, estado de usuario y rol actual.
El endpoint de interacción actualiza actividad después de validar el plazo;
GET y polling no mantienen viva la sesión.

Cerrar sesión la revoca, sin borrarla. Desactivar o bloquear cuenta, cambiar
contraseña/rol y desactivar roles/clientes revoca las sesiones correspondientes.
Cambiar accesos se refleja al consultar las asignaciones vigentes en cada petición.
La revocación no se deshace al reactivar una cuenta o cliente.

## Auditoría

audit_logs guarda evento, resultado, objeto, correlación y detalle limitado.
El actor se obtiene por audit_logs → sesion → usuario; eventos previos a login
no inventan una sesión ni un actor. La correlación se genera en el servidor
por petición y se devuelve como X-Correlation-ID.

Cambios administrativos y su auditoría se confirman juntos. Una denegación de
negocio se registra tras revertir su operación. Detalles de cambios usan campos
explícitos de identidad de objetos, estado, rol y acceso; no se serializan cuerpos
de petición ni credenciales. Solo un administrador consulta auditoría paginada.

## Schemas y archivos DDL

Para esta etapa usamos un schema propio `portal`, configurable mediante
`DB_SCHEMA`. No lo dividimos por cliente ni por cada tabla. El schema organiza
objetos; la autorización cliente/local/vista sigue siendo una regla del backend.

El Engine usa solo el schema configurado en su search_path. El nombre se valida:
no se aceptan listas, separadores SQL ni schemas de sistema o public. Los usuarios
de ejecución no deben poder crear objetos en el schema confiado; el rol de
migraciones es separado. Una futura separación de auditoría o integración debe
responder a privilegios y operación distintos, no sustituir aislamiento entre clientes.

Los primeros nueve SQL están separados por tabla, con restricciones e índices
en el mismo archivo y orden numérico según sus dependencias. La migración 010
agrega las 27 FK de responsables cuando todas las tablas ya existen. La 011
retira el estado invitado de instalaciones existentes y convierte esas cuentas
a inactivo sin habilitarlas. El valor predeterminado SQL y ORM es inactivo;
el alta explícita por API sigue requiriendo contraseña y usa activo. Usan CREATE TABLE IF NOT EXISTS,
CREATE [UNIQUE] INDEX IF NOT EXISTS, COMMENT ON TABLE y COMMENT ON COLUMN.
No contienen renombrados, borrados ni creación de tablas de mantenimiento.

El ejecutor crea el schema con SQLAlchemy y selecciona el search_path de forma
local a su transacción, bajo bloqueo asesor. Conserva schema_migrations como
registro técnico dentro del mismo schema. Los SQL individuales resuelven el
schema desde la conexión; no dependen de public. La API selecciona el schema en
cada nueva conexión física.

IF NOT EXISTS hace reejecutable la creación, pero no migra una definición diferente.
El ejecutor rechaza tablas existentes que no tengan las columnas esperadas. Los
cambios futuros de tipos o restricciones deben implementarse explícitamente.

## Compatibilidad anterior

Las proyecciones de actividad y el importador se conservan para bases que ya
tengan las tablas necesarias. No se crean con esta etapa. El demo predeterminado
carga solo seguridad. Las pruebas de compatibilidad crean sus propias tablas
anteriores mediante SQLAlchemy, fuera de las migraciones funcionales.

## Pruebas

La suite utiliza PostgreSQL real en esquemas temporales independientes y prueba
HTTP, permisos, revocación, auditoría, rollback, migración y concurrencia. No se
ejecutan migraciones, bootstrap ni importación sobre una base del usuario durante
las pruebas.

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

