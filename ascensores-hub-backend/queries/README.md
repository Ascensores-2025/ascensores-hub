# Instalar la base e importar datos

Ejecuta los comandos desde `ascensores-hub-backend`. Configura
`DATABASE_URL` con la conexión de destino y `DB_SCHEMA` con el esquema del
portal. El entorno Docker del proyecto usa PostgreSQL 17.

## Base nueva

1. Construye las tablas, restricciones, índices, triggers y vistas.

   ```powershell
   .\.venv\Scripts\python.exe -m scripts.migrate
   ```

2. Crea la primera cuenta administradora y los catálogos de roles y vistas
   con [bootstrap_admin](../readme.md#arranque).
3. Para importar datos operativos, suministra tus propios archivos SQL con los nombres del lote. El repositorio incluye los catálogos de referencia.

4. Ejecuta las [sincronizaciones SISMAN](../../ascensores-hub-scripts/README.md)
   para traer mantenimientos reales. El lote `catalogos` incluye los tipos,
   estados y reclamos de referencia verificados en el portal.

## Orden de las cargas SQL

| Lote | Orden de ejecución |
| --- | --- |
| `catalogos` | `import_catalogos_mantenimiento.sql`, `import_tipo_falla.sql`, `import_tipo_correctivos.sql`, `import_elementos_maquina.sql` |
| `bcp` | `import_locales_bcp.sql`, `import_maquinas.sql`, `import_contratos_bcp.sql` |
| `negociaciones` | `import_solicitudes.sql` |
| `todo` | `catalogos`, `bcp`, `negociaciones` |

Usa `python -m scripts.import_data <lote>` para aplicar el orden y seleccionar
el esquema configurado. Cada lote se confirma completo. Si encuentra datos
distintos para la misma clave, revierte la carga. Las coincidencias exactas
se pueden volver a importar. La carga BCP resuelve las máquinas por el
nombre de su local dentro del cliente BCP, incluso si PostgreSQL asignó IDs
diferentes a los del Excel.

Si usas un cliente SQL, ejecuta los archivos de un lote en la misma sesión y
transacción después de seleccionar el `search_path` del portal y la zona
horaria `America/Lima`. Las tablas temporales de la carga existen hasta el
`COMMIT`.

## Base existente

Ejecuta el migrador sobre una copia con su tabla `schema_migrations` y revisa
las versiones pendientes antes del despliegue. Esa tabla registra los pasos
completados aunque el historial tenga saltos.

- **014** convierte identificadores de texto en enteros en esquemas vacíos.
  Si encuentra datos con identificadores antiguos, requiere una migración de
  correspondencias.
- **032** revoca las sesiones activas al migrar del contrato Bearer al de cookies.
- **035** normaliza los nombres de destino en la auditoría y elimina
  `sisman_sync_detail` y `sisman_sync_run.target_columns`. Si está pendiente y
  necesitas conservar ese historial, respalda esos datos antes de aplicar.
- **036** renombra `solicitud` a `negociacion` y conserva los registros.
- **037 y 038** incorporan las tablas y vistas que antes se instalaban a mano.
  Si faltan claves foráneas de elementos de emergencia y hay referencias
  huérfanas, PostgreSQL interrumpe la migración y revierte la transacción.

La [verificación de correctivos](README_correctivos.md) incluye las consultas
para comparar la vista con la fuente de mantenimientos.
