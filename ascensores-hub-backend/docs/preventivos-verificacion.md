# Preventivos: verificación backend

Fecha: 2026-11-13

## Datos y vista local

- Registros PREVENTIVO en las tablas fuente: **998**; filas en `vw_preventivos`: **998**.
- Registros sin máquina/local/cliente vigente resoluble: **0**; unidades de máquina activa duplicadas: **0**.
- En la fuente se observaron **23** filas sin `fecha_prog_inicio` y **6** sin contrato; ambas permanecen representadas por la vista.
- No se añadieron índices de rendimiento. El `EXPLAIN (ANALYZE, BUFFERS)` quedó cache hit en esta medición.

## Medición de consultas

Consulta de página con `limit=6`: **5.661 ms**, 6 filas, 203 bloques leídos desde caché y 0 bloques físicos. El JSON completo de la respuesta midió **4,636 bytes**.

`EXPLAIN ANALYZE BUFFERS` sobre las operaciones representativas:

| Operación | Tiempo | Filas | Bloques cache hit | Bloques leídos |
|---|---:|---:|---:|---:|
| Página, orden y límite | 5.661 ms | 6 | 203 | 0 |
| Conteo agrupado por estado | 5.000 ms | 4 | 225 | 0 |
| Serie por mes de 2026 | 14.025 ms | 11 | 1,271 | 0 |

El repositorio ejecuta 2 consultas para `/page` (conteo y página), 3 para `/summary` con `years` explícitos y 4 cuando descubre los años disponibles. La medición conjunta contó una consulta adicional para cargar la lista de locales usada por el arnés; no incluye consultas de autenticación/autorización.

## Pruebas

- Pruebas de preventivos y filtros: **10 passed** en esquemas PostgreSQL temporales, antes de los últimos cambios de permisos de exportación y filtros de columna.
- Prueba HTTP de exportación: pasó en el último ciclo; comprueba respuesta normal, `403` cuando el usuario tiene vista pero carece de permiso de exportar, y recuperación en páginas sucesivas de una exportación autorizada.
- Prueba de reglas de exportación completa/parcial pasó tras corregir la correlación SQL; el intento combinado posterior tuvo un `ConnectionTimeout` al abrir el segundo esquema temporal, no un fallo de aserción.
- La suite general falla desde `tests/test_access.py` por fixtures heredados: `Cliente` recibe el argumento no válido `documento_fiscal` (`tests/test_access.py:26`). Esta ruta está fuera del cambio preventivos.

## Migración local

El tracker `schema_migrations` estaba vacío; `python -m scripts.migrate` aplicó 001–024. La migración 024 creó la vista sin recargar datos de mantenimiento. No se borraron ni recargaron filas.

No hay snapshot pre-migración del resto de datos. En particular, la migración 011 convierte usuarios `invitado` a `inactivo`; por eso no se puede afirmar que el conjunto de migraciones previas no haya modificado filas. Después de migrar se observaron 3 usuarios `activo`, ningún estado de usuario adicional y los 998 preventivos esperados. Se añadió el tracker de migraciones y la vista `vw_preventivos`.
