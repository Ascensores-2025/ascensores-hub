# Correctivos sin monto

Implementación aprobada por el usuario el 2026-11-17. Modelos solicitados: GPT-6.1 Terra medium y low (light). Workspace de entrega: D:\ascensores_hub; sus carpetas frontend/backend no son repositorios Git. No modificar los repositorios externos ascensores-tools.

## Requisitos

- Conservar diseño de tablas, gráfico mensual, pestañas General/Por sede, estados, colores y formatos. Comentar monto y excluirlo de cálculos, tabla, tooltip y certificado por datos inciertos y detalle técnico pendiente.
- Leer las tablas normalizadas ya pobladas (456 correctivos observados). Fecha de período: llegada correctiva, respaldo creación. Zona America/Lima.
- Mostrar todos los estados reales vigentes del catálogo (incluyendo conteos cero). Porcentajes sobre total; sin etiquetas inventadas para estados nulos.
- Al entrar, mes actual y primer cliente autorizado para administrador. Cliente solo ve su cliente asignado; autorización real en backend, incluyendo agregados y metadata.
- SQL ejecutable junto a queries existentes; migración guardada para instalaciones antes/después del DDL fuente. Sin borrar ni recargar datos.
- Sin dependencias, formularios de alta ni nuevos importadores. Mantener endpoint legacy.

## Contrato compartido

GET /api/v1/corrective_maintenance/page: {items,total,limit,offset}. Filtros cliente_ids,local_ids,maquina_ids,periodos,estados,q,numero_registro,trabajo,tecnico,supervisor,fecha_desde,fecha_hasta,sort_by,sort_order,limit,offset. Default limit=24, máximo=100; orden numero_registro desc + id_mantenimiento desc.

Fila: id_mantenimiento,numero_registro,nro_tarea,unidad,maquina_pk,id_maquina,maquina,id_local,local,distrito,cliente_id,id_cliente,cliente,id_contrato,trabajo,observacion,id_estado_mantenimiento,estado,tecnico,supervisor,fecha_creacion,fecha_llegada,fecha_salida,fecha_periodo,origen_fecha_periodo. Campos de origen pueden ser nulos; sin monto.

GET /api/v1/corrective_maintenance/summary: {total,por_estado:[{id_estado_mantenimiento,estado,total}],por_sede:[{id_local,local,total,por_estado:[misma estructura]}],por_mes:[{periodo,total}]}.
Query cliente_ids,local_ids,periodos. Indicadores/sedes respetan períodos. Serie devuelve exactamente los últimos 12 meses, hasta el actual de Lima, independiente de períodos y filtros del detalle; respeta cliente/local.

## Trabajo y recuperación

- [x] Backend: SQL, migración, repositorio/servicio, rutas, metadata y pruebas (Terra medium: backend_correctivos). Cinco pruebas PostgreSQL pasaron; revisión independiente en curso.
- [x] Revisión backend y frontend: integrar contrato sin cambios incompatibles. Terra medium aprobó backend y revisión final tras corregir paginación/foco.
- [x] Frontend: tabla paginada, resumen/sedes, gráfico, inicialización y certificado sin monto (Terra low: frontend_correctivos).
- [x] Pruebas e inspección final: permisos, fechas, conteos completos, ausencia de monto, compilación y revisión de pantalla. Frontend 66/66 + build; backend correctivos 5/5, filtros 7/7. Evidencia y límites en ascensores-hub-backend/docs/correctivos-verificacion.md.

Ruling: trabajar en las carpetas existentes sin worktree/commits porque no contienen .git; evitar crear un repositorio o mover la entrega.
Ruling: conservar el dato monetario legacy cuando otros consumidores lo necesiten; las nuevas lecturas no lo incluyen ni exigen.
Ruling: no ejecutar migraciones históricas sobre la base del usuario; aplicar únicamente el SQL nuevo después de verificarlo en esquemas desechables.

## Evidencia

La planificación consultó graphify-out/graph.json y luego los archivos actuales para confirmar las relaciones; el grafo tiene líneas antiguas. PostgreSQL consultado en solo lectura: 456 correctivos, 50 sin llegada, 90 sin salida. Catálogo: Pendiente, Rechazado, Completado, Observado, Firmar por contrato.

Frontend baseline: 64/64 tests. Backend report: outputs/correctivos-backend-report.md. Package revisión backend: outputs/correctivos-backend-review.txt. Snapshot original frontend: outputs/correctivos-frontend-baseline.json. Regresión backend preventivos/migrate/filters en ejecución; log outputs/correctivos-backend-regression.log.

2026-11-17 cierre: SQL independiente instalado en esquema configurado; 456 filas / 456 identidades / 456 fuente, sin monto. API real verificada con TestClient y principal administrador sobre autorización real; no cambió autenticación del servidor. Metadata 1 cliente/61 máquinas/5 estados. Navegador con sesión existente verificado: mes 11/2026, 13 registros; Por sede 4+1+8; certificado sin monto; todos los períodos 456 y segunda página 25–48; filtro MIGUEL conserva foco y devuelve 30; estado Pendiente filtra detalle a 2 manteniendo indicador total 13; reset restaura cliente inicial/mes actual. Imagen outputs/correctivos-integrado.jpg.

Fix round 1: paginación y foco corregidos por implementador original, revisión independiente aprobada. Limpieza de máquina al cambiar sede incluida. Prueba real de PDF añadida; 66 tests frontend y build aprobados. Detector UI: [] (sin hallazgos).

Regresión ampliada: 17 passed / 7 failed; uno era fixture de filtros sin catálogos correctivos, actualizado y repetido con resultado 7/7. Seis fallos heredados ajenos a correctivos permanecen documentados (preventivos número/tarea y cinco verificaciones de migraciones). No ampliar el cambio a esas funciones.
