# Filtros por vista

## Objetivo

Dar a cada vista un endpoint autenticado con clientes y locaciones visibles según su alcance. La respuesta fija el contrato compartido para incorporar catálogos de máquinas, estados y periodos cuando exista una fuente local real.

## API

`GET /api/v1/filters?view=<codigo>&cliente_id=<cliente.id opcional>`

Códigos permitidos: `resumen`, `inventario`, `emergencias`, `preventivos`, `correctivos`. `cliente_id` es el entero interno `cliente.id`, no `id_cliente`.

Respuesta JSON snake_case:

```json
{
  "vista": "emergencias",
  "clientes": [{"id": 1, "id_cliente": "codigo", "numero_documento": "RUC", "nombre": "Cliente"}],
  "locaciones": [{"id_local": 1, "id_cliente": "codigo", "nombre": "Sede"}],
  "maquinas": [],
  "estados": [],
  "anios": [],
  "meses": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  "seleccion_inicial": {"locaciones": [], "maquinas": [], "anios": [], "meses": [], "estados": []},
  "disponibilidad": {"maquinas": false, "estados": false, "periodos": false},
  "contenido_disponible": false
}
```

Cada cliente incluye su `numero_documento` para conservar el identificador tributario que ya muestra el portal. Máquinas, estados y años quedan vacíos hasta que exista su fuente real. Meses usa 1–12 en emergencias y mantenimientos, y queda vacío en resumen e inventario. No se infiere el año actual ni se inventan estados.

## Acceso y errores

- Reusar rol actual, clientes visibles y locaciones autorizadas de `acceso_repository`.
- Superadmin ve clientes activos y locaciones válidas de la vista activa. Otros roles solo reciben el alcance de asignaciones completas o permisos parciales de esa vista.
- Un permiso completo válido sigue autorizado aunque el cliente no tenga locaciones; responde 200 con catálogos de ubicaciones vacíos.
- `cliente_id` inexistente o fuera de alcance: 403 `FILTER_SCOPE_DENIED`.
- Vista ausente, no permitida, inexistente o eliminada: 422 `FILTER_VIEW_INVALID`.
- Vista activa sin alcance del usuario: 403 `FILTER_SCOPE_DENIED`.
- Los errores de base de datos conservan el manejador común `DATABASE_UNAVAILABLE`.

## Límites

Solo se consultan las tablas reales de cliente, local e identidad/acceso. Las antiguas referencias de actividad no prueban que sus tablas existan. No se agregan migraciones ni dependencias y no se consultan, detectan ni silencian tablas futuras.

## Entregas coordinadas

- Backend: endpoint, autorización, envelope existente, contratos y pruebas de mock HTTP.
- Frontend: hook compartido para GET con `view` y `cliente_id`, mapeo de campos visible a controles existentes y soporte para los arrays vacíos.
- Terra: conectar emergencias, preventivos y correctivos al hook compartido, conservando los controles y branding actuales.
