# Contrato compartido: preventivos

## Alcance y origen

La vista nueva lee las tablas normalizadas existentes. Se conserva intacto `GET /preventive_maintenance` para consumidores legacy. Fuente común de lectura: vista SQL de solo lectura `vw_preventivos`, definida en [038_vistas_mantenimiento.sql](../ascensores-hub-backend/migrations/038_vistas_mantenimiento.sql).

`src/models/activity.py` describe proyecciones legacy y no representa el esquema normalizado; no reutilizar ni alterar ese mapping para esta vista.

Una fila corresponde a un `mantenimiento` `tipo_registro='PREVENTIVO'` con detalle `mantenimiento_preventivo`; llave `id_mantenimiento`. Join de máquina por `unidad`, después `local` y `cliente`. Unir contrato opcional por clave compuesta `(id_contrato, unidad)`; contrato nullable no debe excluir la fila ni multiplicarla. Estados vienen de `estado_mantenimiento` aplicable a preventivos. Excluir las entidades borradas lógicamente cuando corresponda y resolver exactamente una máquina vigente por unidad.

Todos los IDs y etiquetas son campos separados. El filtro `cliente_ids` recibe los IDs internos enteros `cliente.id` que devuelve la metadata del portal; la vista también expone `id_cliente` (código externo) y `cliente_id` (ID interno) para distinguirlos. `local_ids` y `maquina_ids` son listas de IDs internos enteros; `maquina_ids` usa PK `maquina_pk` y solo aplica a tabla/page.

## Columnas de `vw_preventivos`

| Campo | Significado |
|---|---|
| `id_mantenimiento` bigint | Identidad única |
| `numero_registro` bigint | Número de registro |
| `unidad` text | Unidad |
| `maquina_pk` integer, `id_maquina` integer, `maquina` text | PK interna para filtros / ID de origen / etiqueta (alias, o unidad si alias vacío) |
| `id_local` integer, `local` text | ID local / nombre |
| `id_cliente` text, `cliente_id` integer, `cliente` text | Código externo / ID interno / razón social |
| `id_contrato` text nullable | Contrato opcional |
| `tipo_mantenimiento` text | Tipo del catálogo |
| `id_estado_mantenimiento` integer nullable, `estado` text nullable | ID y etiqueta del catálogo |
| `tecnico` text nullable, `supervisor` text nullable | Técnico es `mantenimiento.mecanico` |
| `fecha_creacion`, `fecha_emision`, `fecha_llegada`, `fecha_salida` | timestamptz; salvo creación, nullable |
| `fecha_prog_inicio`, `fecha_prog_fin` | timestamptz nullable |
| `fecha_periodo` | `COALESCE(fecha_prog_inicio, fecha_creacion)` |
| `origen_fecha_periodo` | `'programada'` o `'creacion'` según fecha usada |
| `servicio` text nullable | Etiqueta de servicio/tipo de mantenimiento |
| `observacion` text nullable | Observación |

Fechas ISO 8601. Los rangos inclusivos, agrupaciones por día/mes/año y display se interpretan en zona `America/Lima`, convirtiendo timestamps antes de derivar fecha civil.

## Filtros canónicos

Estos nombres aplican tanto a page como a summary donde se indique:

- `cliente_ids`, `local_ids`: listas de IDs internos; `maquina_ids`: lista de PK internas `maquina_pk`, solo para page. Multi-select, OR dentro de cada lista y AND entre listas.
- `periodos`: lista de meses exactos `YYYY-MM`, admite huecos/no consecutivos y se evalúa sobre `fecha_periodo` en Lima. En indicadores filtra los datos.
- `years`: lista de años calendario `YYYY`, afecta solo la serie del gráfico mensual; no restringe indicadores.
- `estados`: lista de etiquetas reales del catálogo, igualdad exacta (multiselect).
- `q`: búsqueda global parcial case-insensitive por número, servicio, máquina (alias o unidad) y local. Filtros de columna `numero_registro` (texto parcial case-insensitive) y `servicio` (parcial case-insensitive) se aplican independientemente y con AND respecto de `q` y otros filtros. `tecnico`, `supervisor`: búsqueda parcial case-insensitive.
- `fecha_desde`, `fecha_hasta`: fechas civiles `YYYY-MM-DD`, inclusivas en Lima, aplicadas a `fecha_periodo`.
- `sort_by`, `sort_order`: solo page. Whitelist `numero_registro`, `servicio`, `fecha_periodo`, `estado`, `cliente`, `local`, `maquina`, `tecnico`, `supervisor`; orden `asc|desc`; defaults `numero_registro`, `desc`. Añadir siempre `id_mantenimiento DESC` como desempate.

Los indicadores usan contexto cliente/local y `periodos`; no usan búsqueda textual ni estados seleccionados de la tabla. La tabla usa contexto, maquina_ids, periodos, estados, búsqueda y fechas. Columnas actuales mínimas de tabla: número, servicio, cliente, local, máquina, estado, técnico, supervisor y fechas programada inicio/fin, emisión/llegada/salida. Ocultar columnas no altera filtros/datos. `q` busca número, servicio, máquina/unidad y local; los filtros propios de columnas número y servicio se aplican además, con AND.

## `GET /preventive_maintenance/page`

Query: los filtros canónicos aplicables a tabla, `limit` (default 6, máximo 100), `offset` (default 0) y `export` (default false). No admite `years` salvo que se requiera en el cliente para metadatos; `periodos` sí. Si `export=true`, comprobar permisos de exportación para todos los locales alcanzados por la consulta antes de devolver cada página; denegar la operación completa si algún local seleccionado no permite exportar. La UI debe enviar `export=true` en cada página descargada. Respuesta:

```json
{"items": [], "total": 0, "limit": 6, "offset": 0}
```

`total` cuenta registros del conjunto filtrado, antes de paginar. Exportación obtiene páginas sucesivas de 100 bajo demanda hasta cubrir `total`.

## `GET /preventive_maintenance/summary`

Query: `cliente_ids`, `local_ids`, `periodos`, `years`. `periodos` aplica a indicadores y `years` solo a la serie mensual. Respuesta exacta:

```json
{
  "total": 0,
  "no_anulados": 0,
  "anulados": 0,
  "cumplimiento": null,
  "por_estado": [{"id_estado_mantenimiento": 1, "estado": "Pendiente", "total": 0}],
  "por_mes": [{"periodo": "2026-11", "total": 0, "completos": 0, "anulados": 0}]
}
```

`por_estado` enumera estados vigentes del catálogo preventivo y conteos incluyendo ceros; no hardcodear etiquetas. Valores observados: `Pendiente`, `Rechazado`, `Completo`, `Observado`, `Anulado`, `Regularizar firma`. Conteos e indicadores respetan solo cliente/local y meses `periodos`. Máquina se usa solo para la tabla. `por_mes` ignora meses `periodos` y agrega los años seleccionados en `years`, entregando 12 meses por cada año. Si `years` está vacío, usar años presentes en la data, con año actual Lima como fallback cuando no hay registros.

`no_anulados = total - anulados`, incluyendo estado nulo/desconocido en denominador; `cumplimiento = count(estado='Completo') / no_anulados * 100`. `Anulado` queda fuera del denominador e informado aparte. Si denominador es cero, `cumplimiento=null`. Registros con estado nulo cuentan en `total` y `no_anulados`, pero no como completo/anulado ni en un bucket de `por_estado`.

## Autorización y compatibilidad

Usar usuario actual y autorización/alcance cliente-local de la vista `preventivos` existente. Autorizar y acotar acceso antes de filas, conteos o agregados; conteos nunca revelan ámbitos no autorizados. Mantener la ruta legacy y response sin cambio. Sin dependencias nuevas. `vw_preventivos` puede consultarse con SQLAlchemy Core/text, sin mapearla a modelos legacy.

## Datos locales observados

998 preventivos; 23 sin programación; 6 sin contrato. Sin programación, `fecha_periodo=fecha_creacion` y origen `creacion`; sin contrato no se excluye.







