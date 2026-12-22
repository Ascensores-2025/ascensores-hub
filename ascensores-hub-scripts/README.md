# Ascensores Hub Scripts

Proyecto Python para sincronizar datos técnicos y estados de máquinas, las negociaciones, los
certificados de mantenimiento y las llamadas de emergencia de `BCP-POG` desde
SISMAN (SQL Server) hacia PostgreSQL.

- `ascensores_hub_scripts/sisman_portal` contiene los sincronizadores de SISMAN al portal.

Las pruebas del portal están en `ascensores_hub_scripts/sisman_portal/tests`.
Desde la raíz del repositorio, ejecútalas con las dependencias del proyecto instaladas:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s .\ascensores_hub_scripts\sisman_portal\tests -v
```

## Instalar

`.venv` contiene el entorno local de Python. Setuptools puede generar `*.egg-info`
al instalar el proyecto. Los dos directorios se excluyen de Git.

Usa Python 3.12 o posterior y un equipo con acceso a SQL Server y PostgreSQL.
Instala en el sistema el driver ODBC para SQL Server que indique
`SISMAN_ODBC_DRIVER`. Desde esta carpeta:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install .
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Configura `DATABASE_URL`, `DB_SCHEMA` y las variables `SISMAN_*` en el `.env`
del proyecto. Las variables del entorno tienen prioridad. Usa un usuario con
permiso de ejecución en los cinco procedimientos de SISMAN. En PostgreSQL usa
un usuario con permisos de lectura y escritura sobre los datos sincronizados
y la auditoría, y de lectura sobre los catálogos.

Para PostgreSQL remoto, la URL requiere `sslmode=verify-full` y una CA de
confianza. Para SQL Server, usa el nombre del servidor que figura en su
certificado y configura la CA emisora en el equipo que ejecuta el job.

## Ejecutar todas las sincronizaciones

Aplica las migraciones del backend hasta la 036 y prepara las tablas y catálogos de
mantenimiento. Ejecuta este comando desde la carpeta de scripts:

```powershell
.\.venv\Scripts\python.exe -m ascensores_hub_scripts.sisman_portal.sync_sisman --anio 2025
```

Ejecuta en orden máquinas, negociaciones, correctivos, preventivos y emergencias. Cada job usa
su propia transacción y su propio registro en `sisman_sync_run`, con
`MAQUINA`, `NEGOCIACION`, `MANTENIMIENTO_CORRECTIVO`, `MANTENIMIENTO_PREVENTIVO` o `EMERGENCIA`
en `target_table`. Si un job falla durante la sincronización, el comando sigue
con los restantes y devuelve un código de salida distinto de cero.

### Qué se extrae de SISMAN

Cada ejecución solicita a SISMAN el lote completo del contrato `BCP-POG` mediante
estos procedimientos almacenados:

| Trabajo | Procedimiento | Parámetros |
| --- | --- | --- |
| Máquinas | `ASC_SMAN_P_GET_MAQUINA` | `@id_contrato` |
| Negociaciones | `ASC_SMAN_P_GET_NEGOCIACION` | `@anio`, `@id_contrato` |
| Correctivos | `ASC_SMAN_P_GET_CORRECTIVO` | `@anio`, `@id_contrato` |
| Preventivos | `ASC_SMAN_P_GET_PREVENTIVO` | `@anio`, `@id_contrato` |
| Emergencias | `ASC_SMAN_P_GET_LLAMADA` | `@anio`, `@id_contrato` |

`--anio` fija el inicio del historial en el 1 de enero del año indicado.
El valor predeterminado es 2025. Puedes usar la opción en el comando conjunto
y en los comandos individuales con historial.

El volumen extraído crece con el tamaño de cada lote. La comparación por ID,
fechas y valores se hace en PostgreSQL. Los registros nuevos o modificados se
guardan directamente en las tablas de destino.

### Cómo decide qué actualizar

Máquinas y negociaciones comparan el lote completo por ID y reemplazan los
valores que cambiaron. Negociaciones también inserta IDs nuevos. Ningún job
borra un registro del portal por quedar fuera de su consulta de origen.

Correctivos, preventivos y emergencias leen el lote desde el año indicado. Los registros
nuevos se insertan por su identidad de SISMAN. Para los existentes, se compara
la fecha más reciente entre la creación y la actualización del origen con la
del portal. Una versión anterior se descarta antes de escribir el principal o
el detalle. Con fechas iguales se comparan los campos para recoger cambios
en datos relacionados, como los nombres del personal, y completar detalles
faltantes. No se usa una fecha máxima global, de modo que un registro nuevo
que llega tarde también puede ingresar.

## Sincronizar máquinas

Prepara la base de destino desde el backend con `python -m scripts.migrate`.
Aplica la migración 035 antes de usar esta versión de los sincronizadores.
Luego, desde esta carpeta:

```powershell
.\.venv\Scripts\python.exe -m ascensores_hub_scripts.sisman_portal.sync_sisman_machine_status
```

El script cruza por `id_maquina` y actualiza capacidad de carga, pasajeros, edad,
marca, latitud, longitud, año de instalación y estado. Los campos nulos y los
textos vacíos conservan su valor en el portal. Un cero numérico se toma como
valor recibido. Omite máquinas sin coincidencia o eliminadas en destino. Un ID
duplicado en origen revierte el lote y registra el fallo en `sisman_sync_run`.

`sisman_sync_run` registra una fila por ejecución con el destino `MAQUINA`,
las fechas, la cantidad extraída y el resultado.

## Sincronizar negociaciones

Aplica la migración 036 del backend para renombrar `solicitud` a `negociacion`.
Desde la carpeta de scripts:

```powershell
.\.venv\Scripts\python.exe -m ascensores_hub_scripts.sisman_portal.sync_sisman_negociaciones
```

El script toma las solicitudes de unidades activas de `BCP-POG` con año de
solicitud desde el año indicado. SISMAN devuelve el conteo de certificados
correctivos vigentes creados desde el 1 de enero de ese año. El script guarda el total y el estado `CON CERTIFICADO` o
`SIN CERTIFICADO`. Al repetir la carga reutiliza `id_solicitud` y escribe solo
los cambios. Cada ejecución se registra con `NEGOCIACION` en `target_table`.

## Sincronizar certificados correctivos

Ejecuta el migrador del backend para instalar las tablas de mantenimiento.
Carga los catálogos y contratos que referencian los certificados siguiendo el
[orden de instalación del portal](../ascensores-hub-backend/queries/README.md).
Luego, desde esta carpeta:

```powershell
.\.venv\Scripts\python.exe -m ascensores_hub_scripts.sisman_portal.sync_sisman_correctivos
```

El script toma los certificados con `deleted = 0` de las unidades activas de
`BCP-POG` cuya fecha de creación es igual o posterior al 1 de enero del año indicado.
Guarda `id_certif_correctivo` como `mantenimiento.id_origen`,
`numero_certificado` como `numero_registro` y `id_estado_certi` como
`id_estado_mantenimiento`. El detalle comparte el `id_mantenimiento` del
registro principal. Los DNI se omiten porque las tablas de destino solo
guardan los nombres del supervisor y del técnico.

La reejecución conserva el `id_mantenimiento` de los registros existentes y
solo actualiza los que hayan cambiado. Un certificado que deja de aparecer en
el resultado de SISMAN conserva su registro en el portal. Si el catálogo carece del par de
contrato y unidad, el mantenimiento conserva su unidad y se guarda con el
contrato vacío. La auditoría guarda el resultado por ejecución bajo el destino
`MANTENIMIENTO_CORRECTIVO`. Los IDs duplicados o errores en otras referencias
revierten la escritura de ambas tablas y se registran en `sisman_sync_run`.

## Sincronizar certificados preventivos

Desde esta carpeta, con las tablas de mantenimiento y sus catálogos instalados:

```powershell
.\.venv\Scripts\python.exe -m ascensores_hub_scripts.sisman_portal.sync_sisman_preventivos
```

El script toma certificados vigentes de unidades activas de `BCP-POG`, con
fecha de creación desde el 1 de enero del año indicado. Guarda `id_certificado_mes` como
`mantenimiento.id_origen` y vincula `mantenimiento_preventivo` mediante el mismo
`id_mantenimiento`. La carga conserva los IDs existentes y actualiza solo los
datos que cambian. Cada ejecución registra `MANTENIMIENTO_PREVENTIVO` en `target_table`.

El tipo se resuelve contra el catálogo activo sin distinguir mayúsculas y se
conserva el valor de SISMAN en `tipo_mantenimiento_origen`. Un tipo sin
equivalencia revierte el lote. Si falta el contrato para la unidad, el
mantenimiento se guarda con el contrato vacío. El DNI del mecánico se omite
porque el destino guarda su nombre.

## Sincronizar llamadas de emergencia

Desde esta carpeta, con las tablas de mantenimiento y sus catálogos instalados:

```powershell
.\.venv\Scripts\python.exe -m ascensores_hub_scripts.sisman_portal.sync_sisman_emergencias
```

El script toma las llamadas vigentes de máquinas activas de `BCP-POG` con fecha
de creación desde el 1 de enero del año indicado. Identifica cada llamada por
`id_llamada` y `numero_llamada`, conserva el `id_mantenimiento` existente y
vincula por ese ID el detalle de `emergencia`. Las dos tablas se actualizan en
una transacción. El destino de auditoría es `EMERGENCIA`.

El estado de la llamada se guarda en `emergencia.id_estado_llamada`. El DNI del
técnico y el ID del supervisor sirven para resolver los nombres que guarda el
destino. Los códigos vacíos de falla o de reclamo se guardan como nulos.
Un ID de elemento igual a cero se guarda como nulo, como en los registros
históricos del portal.
