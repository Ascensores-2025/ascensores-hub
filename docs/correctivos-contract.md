# Correctivos: contrato de lectura

La pantalla consume las tablas normalizadas mediante `vw_correctivos`; no consulta los modelos legacy de actividad. Una fila representa un mantenimiento CORRECTIVO con su detalle. Cliente interno (`cliente_id`) y código externo (`id_cliente`) son distintos. Los filtros usan IDs internos; máquinas usa `maquina_pk`.

## Períodos y estados

El período de un correctivo usa la fecha de autorización de la solicitud vinculada. Si falta, se usa la fecha de llegada o, en su defecto, la de creación. La fecha de origen `1900-01-01 00:00:00` indica que la solicitud no tiene autorización. Los meses y rangos se calculan en America/Lima. La tabla conserva las fechas reales de llegada y salida.

El vínculo usa `mantenimiento_correctivo.id_solicitud` y la unidad de la máquina. Cada correctivo conserva su propia fila, incluso cuando varios comparten una solicitud. La respuesta incluye `id_solicitud`, `numero_solicitud` y `fecha_autorizacion` cuando están disponibles.

El catálogo es `estado_mantenimiento` vigente con `es_correctivo=true`. Se conservan las etiquetas originales y se incluyen estados con conteo cero. Estados nulos permanecen en el total, sin estado inventado. Los porcentajes usan el total como denominador; sin registros se muestran como cero. No se deduce el estado a partir de las fechas.

## API

`GET /api/v1/corrective_maintenance/page` devuelve `{items,total,limit,offset}`. Admite listas repetidas `cliente_ids`, `local_ids`, `maquina_ids`, `periodos` (YYYY-MM), `estados` y los filtros `q`, `numero_registro`, `nro_tarea`, `numero_solicitud`, `trabajo`, `tecnico`, `supervisor`, `fecha_desde`, `fecha_hasta`, `sort_by`, `sort_order`, `limit` y `offset`. La búsqueda general incluye el número de solicitud. Los filtros combinan los valores de cada lista con OR y las condiciones con AND. El total se calcula antes de paginar. Orden por número de registro descendente con desempate por identidad. La página devuelve 24 filas por defecto y hasta 100.

`GET /api/v1/corrective_maintenance/summary` admite cliente_ids/local_ids/periodos y devuelve:

```json
{
  "total": 0,
  "por_estado": [{"id_estado_mantenimiento": 1, "estado": "Pendiente", "total": 0}],
  "por_sede": [{"id_local": 1, "local": "Sede", "total": 0, "por_estado": []}],
  "por_mes": [{"periodo": "2026-11", "total": 0, "cotizaciones": []}]
}
```

Indicadores y sedes usan cliente/local/períodos; no usan filtros del detalle ni su paginación. La serie mensual tiene doce meses hasta el actual de Lima, con ceros para meses sin datos; ignora períodos y conserva contexto cliente/local. Sedes se identifica por ID, nunca solo por nombre.

Cada mes incluye la suma de `valor_venta` de las solicitudes vinculadas, una vez por solicitud y agrupada por moneda. La cotización pertenece al mes de su autorización en America/Lima. Los meses sin autorizaciones tienen una lista vacía.

## Acceso e inicio

Cada consulta se limita en servidor a locales autorizados para correctivos. Para los roles de cliente se restringe además al cliente de la primera asignación de sesión, igual que el adaptador de sesión existente; una asignación deshabilitada no permite acceder a los datos. Cambiar parámetros no permite consultar otro cliente.

Al entrar, el frontend inicializa el mes actual de Lima y el primer cliente disponible para el administrador; el usuario cliente usa el suyo, sin selector. No se solicitan filas ni indicadores hasta resolver la selección inicial. El mes actual permanece disponible aunque no tenga registros.

## Cotización y avance por solicitud

El resumen incluye una entrada por solicitud autorizada o con trabajos finalizados en los meses elegidos. El filtro de máquina `maquina_ids` del resumen se aplica a estas entradas. Si la solicitud carece de autorización, se usa el período de respaldo del correctivo para determinar su inclusión.

`total_correctivos` cuenta los correctivos registrados de la solicitud y su máquina dentro del ámbito autorizado, en todos los períodos. `finalizados_periodo` cuenta los que tienen fecha de salida en los meses elegidos en America/Lima. La cotización usa `valor_venta` en la moneda de origen y se muestra completa una vez por solicitud. El botón en Acciones abre los datos de esa misma solicitud.

Cada solicitud incluye los trabajos en orden de finalización, con los que aún no tienen salida al final. La barra muestra los doce meses hasta el último período elegido, o hasta el mes actual si no hay selección. El acumulado incluye los trabajos de meses anteriores a la ventana. El detalle de cada segmento coloreado muestra la cantidad finalizada y su distribución por estado.
