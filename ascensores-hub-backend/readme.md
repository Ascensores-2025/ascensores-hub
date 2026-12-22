# Ascensores Hub Backend

API FastAPI con PostgreSQL y SQLAlchemy. Esta etapa implementa usuarios, roles,
clientes, locales, accesos por vista, sesiones locales y auditoría. Cognito se
incorporará después.

## Job de sincronización de estados SISMAN

El job de estados de máquinas se ejecuta desde el proyecto independiente
[Ascensores Hub Scripts](../ascensores-hub-scripts/README.md). Prepara primero
el esquema PostgreSQL con `python -m scripts.migrate` desde el backend.
La migración 035 deja la auditoría de los jobs en `sisman_sync_run`.

## Arranque

Desde esta carpeta con Python 3.12 y una instancia PostgreSQL disponible:

~~~powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
~~~

Usa [.env.example](.env.example) como plantilla para configurar `DATABASE_URL` y `FRONTEND_ORIGIN` en `.env`.
Si ya tienes [.env](.env), conserva su configuración. Para una base nueva con
Docker puedes usar `docker compose up -d --wait`.

El backend y el migrador leen `.env` de forma predeterminada. Para alternar
ambientes, crea archivos como `.env.local`, `.env.desa` o `.env.prod` desde la
plantilla y selecciona uno mediante `ASCENSORES_ENV_FILE`. El archivo es relativo
a la raíz del backend salvo que se indique una ruta absoluta. Las variables ya
definidas en el proceso tienen prioridad. Selecciona el ambiente antes de arrancar
la API o ejecutar migraciones. Por ejemplo, en PowerShell:

~~~powershell
$env:ASCENSORES_ENV_FILE = '.env.local'
~~~

En Ubuntu, antes de iniciar el backend:

~~~bash
export ASCENSORES_ENV_FILE=.env.desa
~~~

Configura por ambiente la base y su CA, el origen HTTPS del frontend y el
bucket, la región y el prefijo de certificados. Si el ambiente local no usa AWS,
deja vacío `CERTIFICADOS_S3_BUCKET` y el resto de los endpoints seguirá funcionando.

Configura también `DB_SCHEMA=portal`. El ejecutor crea ese schema con
`IF NOT EXISTS` y aplica las migraciones en orden de dependencias.
La API usa únicamente ese schema en su `search_path`, sin recurrir a `public`.
El rol de migraciones necesita permiso para crear el schema; el rol de ejecución
solo debe tener los permisos de tablas necesarios.

El migrador instala la estructura completa del portal. Crea la seguridad,
el inventario, los contratos, los catálogos, las tablas de mantenimiento,
la auditoría SISMAN y las cuatro vistas de actividad. Para cargar datos desde
los archivos del proyecto, sigue el [orden de ejecución](queries/README.md).

~~~powershell
.\.venv\Scripts\python -m scripts.migrate
.\.venv\Scripts\python -m scripts.bootstrap_admin --username admin@local.test --name Administrador --correo admin@local.test
.\.venv\Scripts\python -m uvicorn src.main:app --host 127.0.0.1 --port 8000 --proxy-headers --forwarded-allow-ips 127.0.0.1
~~~

El bootstrap pide una contraseña de 12 a 128 caracteres sin mostrarla.
También admite BOOTSTRAP_PASSWORD como variable de entorno. No resetea la
contraseña ni promueve una cuenta existente. Crea los catálogos iniciales:
roles superadmin, admin y cliente, y vistas resumen, máquinas, emergencias,
preventivos y correctivos.

Inicia React con HTTPS y abre el portal en `https://localhost:5173`. Usa ese mismo
origen en `FRONTEND_ORIGIN`. El proxy local reenvía `/api/v1` al backend de loopback.
Las peticiones que cambian estado requieren `Origin` con este valor exacto y
`X-Ascensores-Request: 1`.

## Recorrido mínimo

Todas las rutas siguientes llevan el prefijo `/api/v1`.

1. `POST /auth/login` recibe `nombre_usuario`, `contrasena` y `codigo_cliente` para cuentas de cliente. Establece la cookie y devuelve `nombre_completo`, `puede_administrar_portal` e `id_cliente`.
2. `PUT /clients/{id}` crea el cliente.
3. `POST /locals` crea un local asociado al cliente y devuelve su ID generado.
4. `GET /roles` permite obtener el id_rol con codigo cliente.
5. `PUT /users/{id}` crea una cuenta local con ese rol y contraseña.
6. `POST /user-clients` asigna el usuario a un cliente, completo o parcial; devuelve el ID generado.
7. Para parcial, `PUT /view-accesses/{id}` habilita cada local/vista.
8. Inicia sesión como cliente y consulta `GET /auth/session`, `GET /clients`
   o `GET /locals?view=inventario`.
9. `GET /auth/access?id_cliente=...&id_local=...&vista=inventario`
   permite comprobar una combinación. Agrega `exportar=true` para comprobar
   exportación; esta ruta no genera archivos.
10. `DELETE /auth/session` revoca la sesión. El administrador consulta
    `GET /audit-logs` para verificar los eventos.

Ejemplos de cuerpos; el identificador del cuerpo debe coincidir con la URL:

~~~json
{"id_cliente":1,"documento_fiscal":"20123456789","razon_social":"Cliente de prueba","eliminado":false}
~~~

~~~json
{"id_cliente":1,"nombre":"Sede Centro","tipo_local":"sede","edificio":"Torre Central","direccion":"Av. Lima 123","distrito":"Miraflores","provincia":"Lima","departamento":"Lima","vendedor":"Ana","supervisor":"Luis","pisos":12,"eliminado":false}
~~~

~~~json
{"id_usuario":"u1","id_rol":2,"nombre_usuario":"cliente@local.test","nombre_completo":"Usuario Cliente","correo":"cliente@local.test","estado":"activo","contrasena":"Una-clave-local-123"}
~~~

~~~json
{"id_usuario":"u1","id_cliente":1,"tipo_acceso":"parcial","eliminado":false,"permite_exportar":false}
~~~

~~~json
{"id_acceso_vista":"av1","id_usuario_cliente":"uc1","id_local":1,"id_vista":1,"eliminado":false,"permite_exportar":false}
~~~

Los IDs de rol y vista de estos ejemplos corresponden al bootstrap de una base
nueva; si ya existen catálogos, usa los IDs que devuelve la API.
La contraseña del ejemplo es ficticia; define la tuya.

## API

### Objetos de respuesta y errores para el frontend

El inicio de sesión y la recuperación comparten un modelo Pydantic de perfil mínimo.
Los permisos, las fechas y el identificador interno se resuelven en el servidor.
El cierre y el registro de interacción devuelven `204` sin cuerpo.

Todos los errores de la API usan `ErrorResponse`, documentado en Swagger:

~~~json
{
  "error_message": "Revise los campos indicados.",
  "error_code": "VALIDATION_ERROR",
  "status_code": 422,
  "error": "Unprocessable Entity",
  "details": [
    {"field": "nombre_usuario", "code": "missing", "message": "Este campo es obligatorio."}
  ]
}
~~~

El frontend muestra `error_message` en el aviso general y `details[].message`
junto al campo identificado por `details[].field`. Para decidir acciones usa
`error_code` y el status HTTP, sin comparar textos. `error` es el nombre HTTP
del error; `status_code` coincide con el status de la respuesta. `details` es
un array vacio cuando no hay errores de campos.

| error_code | HTTP | Uso en el frontend |
| --- | --- | --- |
| INVALID_CREDENTIALS | 401 | Mostrar error de inicio de sesion |
| SESSION_INVALID | 401 | Solicitar un nuevo inicio de sesion |
| ADMIN_REQUIRED, ACCESS_DENIED, SUPERADMIN_SERVER_ONLY | 403 | Mostrar falta de permisos |
| RECORD_NOT_FOUND, ROLE_NOT_FOUND | 404 | Informar que el registro no existe |
| RECORD_CONFLICT | 409 | Informar conflicto con los datos existentes |
| VALIDATION_ERROR | 422 | Mostrar errores por campo |
| IDENTIFIER_MISMATCH | 422 | Corregir el identificador enviado |
| PASSWORD_REQUIRED, ACTIVE_USER_PASSWORD_REQUIRED | 422 | Solicitar contrasena para el usuario local |
| EXTERNAL_IDENTITY_PASSWORD | 422 | Informar que la identidad externa no admite clave local |
| ROLE_INACTIVE, ADMIN_CLIENT_ASSIGNMENT | 422 | Mostrar la regla de usuario incumplida |
| DATABASE_UNAVAILABLE | 503 | Informar indisponibilidad sin confirmar la operacion |
| INTERNAL_ERROR | 500 | Mostrar error general; conservar X-Correlation-ID para soporte |

Las demas reglas de negocio tambien devuelven codigos especificos definidos
en el catalogo [error_codes.py](src/core/error_codes.py), junto con su mensaje y
estado HTTP. Los servicios lanzan `AppError` con la constante correspondiente;
la excepcion conserva el codigo para su posible uso en auditoria. Los errores HTTP sin codigo de negocio usan
el nombre HTTP en mayusculas, por ejemplo `NOT_FOUND` o `METHOD_NOT_ALLOWED`.
Los errores de validacion no incluyen valores enviados, contrasenas ni contexto
interno. Los errores inesperados tampoco exponen consultas ni excepciones.

Las reglas de usuarios, locales, roles, vistas, asignaciones y accesos estan
definidas debajo de las funciones principales de cada servicio. Los servicios cargan los registros
con sus bloqueos, ejecutan la validacion y luego modifican los datos dentro
de la misma transaccion. Los schemas siguen validando tipos y formato de entrada.

| Método | Ruta | Operación |
| --- | --- | --- |
| POST | /auth/login | Autenticación local y creación de sesión |
| GET / DELETE | /auth/session | Perfil mínimo / revocación |
| POST | /auth/interaction | Registra interacción real del usuario |
| GET | /auth/access | Comprueba consulta o exportación por cliente/local/vista |
| GET / PUT | /roles, /roles/{id} | Catálogo de roles (administrador) |
| GET / PUT | /views, /views/{id} | Catálogo de vistas / gestión administrativa |
| GET / PUT / PATCH | /clients, /clients/{id} | Clientes visibles / gestión / estado |
| GET / POST / PUT | /locals, /locals/{id} | Locales visibles por vista / creación / gestión |
| GET / PUT | /users, /users/{id} | Cuentas (administrador) |
| POST | /users/client | Crear cuenta nueva, asignación y accesos iniciales (superadmin) |
| GET / POST / PUT | /user-clients, /user-clients/{id} | Asignaciones (administrador) |
| GET / PUT | /view-accesses, /view-accesses/{id} | Accesos parciales (administrador) |
| GET | /audit-logs?limit=100&offset=0 | Auditoría paginada (administrador) |
| GET | /elevators, /emergencies, /preventive_maintenance, /corrective_maintenance | Proyecciones de actividad existentes |
| POST | /exports/{dataset}?formato=xlsx | Exportar registros seleccionados en CSV, XLSX o PDF |
| GET | /exports/preventivos/report?formato=pdf | Exportar los preventivos que coinciden con los filtros |
| GET | /exports/{dataset}/tareas/{nro_tarea_of}/certificate | PDF de certificado por número de tarea de SISMAN |
| GET | /exports/{dataset}/{record_id}/certificate | Ruta anterior de certificado por ID interno |
| GET | /exports/machines/{machine_id}/history | CSV del historial de una máquina |

La cookie `__Host-ascensores_session` usa `Secure`, `HttpOnly`, `SameSite=Strict` y
`Path=/`, limitada al host. La sesión vence a los 20 minutos
sin interacción y tiene un límite absoluto SESSION_HOURS (1 a 24, por defecto 8).
Las consultas GET y el polling no prolongan la sesión. El cliente web debe llamar
`POST /auth/interaction` solo cuando haya interacción real, nunca desde un timer
periódico. Las operaciones administrativas no se usan como heartbeat.

Al salir se revoca la sesión en PostgreSQL y se elimina la cookie. La fila revocada se conserva
para auditoría. La base guarda la huella SHA-256 del identificador y las contraseñas usan Argon2.
Cambios de rol/estado/contraseña y desactivación de clientes o roles revocan las
sesiones afectadas. Los cambios de asignaciones y vistas se aplican a la siguiente
solicitud.

`/health` comprueba el proceso; `/ready` comprueba las nueve tablas normalizadas.

## Despliegue HTTPS y corte de sesiones

En CLIENTES, configura `CERTIFICADOS_S3_BUCKET=bucket-de-certificados`,
`CERTIFICADOS_S3_REGION=us-east-1` y `CERTIFICADOS_S3_PREFIX=certificados/bcp/`
en el `.env` de DESA. La API usa el rol de la EC2 para `s3:GetObject` después de
validar el acceso al registro y el permiso de exportación. Por ejemplo, para la
tarea `581452` devuelve el objeto `certificados/bcp/581452.pdf`. Las claves deben
usar la representación decimal del número guardado en PostgreSQL, cuya columna
numérica no conserva los ceros iniciales. Una tarea compartida por distintos
equipos o contratos no se sirve a través de una clave ambigua.

1. Compila el frontend y copia `dist/` al host del proxy. Define `PORTAL_HOST`
   con el nombre DNS público, `PORTAL_DIST` con la ruta absoluta al directorio y
   `FRONTEND_ORIGIN` con `https://` seguido del mismo dominio. El [Caddyfile](deployment/Caddyfile)
   sirve la SPA y `/api/*` bajo ese origen, con redirección HTTPS automática y HSTS.
   [HTTPS automático en Caddy](https://caddyserver.com/docs/automatic-https)
2. Mantén Uvicorn accesible solo por loopback según el comando anterior. Abre
   80 y 443 al proxy y dirige el DNS al host para emitir el certificado. Valida
   primero con `caddy validate --config deployment/Caddyfile`.
3. Para PostgreSQL remoto configura `sslmode=verify-full` y la CA de confianza
   con `sslrootcert`. Configura cifrado de volúmenes y respaldos en el proveedor.
   Usa credenciales distintas para migraciones y ejecución, con permisos mínimos.
4. Detén el backend anterior durante el corte, ejecuta `python -m scripts.migrate`
   y publica las dos aplicaciones juntas. La migración 032 revoca las sesiones
   anteriores. Comprueba el inicio de sesión y una descarga autorizada en el
   dominio antes de abrir el servicio y avisa que se requiere volver a ingresar.

## Nombres y auditoría de las tablas

Las nueve tablas usan `eliminado boolean NOT NULL DEFAULT false`, en lugar de
`activo`. `usuario.estado` conserva el estado de la cuenta: activo, bloqueado o inactivo. El acceso requiere además `eliminado=false`.

`usuario.correo` es opcional y admite NULL; no se generan correos ficticios.
Los campos comunes de auditoría están al final de cada definición de tabla.
Los modelos están separados por tabla y contexto en identidad_acceso, clientes
y auditoria; consulta la [organización de persistencia](docs/architecture.md).

Todas incluyen estos campos comunes:

| Campo | Uso |
| --- | --- |
| fecha_creacion | Fecha de creación |
| fecha_actualizacion | Fecha del último cambio; nula hasta la primera actualización |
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
Local conserva id_local como clave primaria. edificio, direccion, distrito,
provincia, departamento, vendedor, supervisor y pisos son opcionales; pisos
es un entero. POST /locals, PUT /locals/{id} y GET /locals usan estos campos.
La migración [016_local_campos.sql](migrations/016_local_campos.sql) agrega
los campos a tablas existentes sin eliminar sus registros.

## Migraciones SQL

Ejecuta `python -m scripts.migrate` desde el backend. Aplica en orden numérico
los archivos de [migrations/](migrations/) y registra cada versión en
`schema_migrations`, dentro del esquema que indica `DB_SCHEMA`. La estructura
y el registro se confirman en una sola transacción. Si una migración falla,
puedes corregir la causa y volver a ejecutar el comando.

Para actualizar una base con datos, conserva su tabla `schema_migrations`.
El [orden de ejecución](queries/README.md#base-existente) describe los efectos
de las migraciones históricas que conviene revisar antes del despliegue.

## Verificación

Las pruebas de integración exigen TEST_DATABASE_URL, apuntando a una instancia
desechable. Crean un esquema temporal por prueba, aplican las migraciones dos veces
y eliminan únicamente ese esquema al finalizar.

~~~powershell
$env:TEST_DATABASE_URL='postgresql://usuario:clave@127.0.0.1:55433/postgres'
.\.venv\Scripts\python -m pytest -q
~~~

Sin esa variable las pruebas que requieren PostgreSQL se omiten.

Ver [arquitectura](docs/architecture.md) y [diseño aprobado](docs/security-local-design.md).

### Registro transaccional de usuarios

`POST /users/client` recibe `id_rol`, `nombre_usuario`, `nombre_completo`,
`correo` (opcional), `contrasena`, `id_cliente` y `accesos`, por ejemplo:

~~~json
{"id_rol":2,"nombre_usuario":"maria","nombre_completo":"Maria Perez","correo":"maria@example.com","contrasena":"ClaveSegura123!","id_cliente":123,"accesos":[{"id_local":1,"id_vistas":[1,2]}]}
~~~

Crea el usuario, la asignación parcial y los permisos en una transacción.
El rol debe tener el código `admin` o `cliente`. Este endpoint es para una
cuenta nueva: `nombre_usuario` debe ser único en todo el sistema, sin distinguir
mayúsculas y minúsculas. Si falla alguna parte, se revierte toda la operación.

`POST /user-clients` tiene otro propósito: asigna una cuenta **ya existente** a
un cliente, indicando `id_usuario`, `id_cliente`, `tipo_acceso` y
`permite_exportar`. No crea la cuenta ni permisos por locación y vista. Si la
asignación es parcial, estos permisos se administran con `/view-accesses`;
si es completa, el alcance se determina por la asignación. Una cuenta
`superadmin` no puede tener asignaciones de cliente. Ambos endpoints requieren
autenticación de superadmin.

### Superadministradores

El editor web ofrece solo los roles `admin` y `cliente`. Los operadores con
acceso administrativo al servidor gestionan las cuentas `superadmin`.

```powershell
python -m scripts.bootstrap_admin --username operador --name "Operador del portal"
python -m scripts.manage_superadmins grant --username operador_existente
python -m scripts.manage_superadmins revoke --username operador_saliente
```

`grant` requiere una cuenta local activa sin asignaciones vigentes de cliente.
`revoke` cambia el rol a `cliente`, bloquea la cuenta y protege la última
cuenta superadministradora activa. Los dos comandos revocan las sesiones de la
cuenta y registran el cambio en auditoría dentro de la misma transacción.
