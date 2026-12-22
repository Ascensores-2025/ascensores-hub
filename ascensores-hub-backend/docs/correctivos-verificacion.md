# Correctivos: verificación de entrega

Fecha: 2026-11-17. Implementación con Terra medium (backend/revisión) y Terra low (frontend), dirigida y comprobada desde la sesión principal.

## Base y API

Se instaló únicamente `queries/vw_correctivos.sql` en el esquema configurado. No se ejecutó todo el historial de migraciones ni se recargaron datos. Verificación transaccional: fuente 456, vista 456, identidades distintas 456; sin columna monto. La migración 026 queda disponible para instalaciones versionadas futuras; instalar directamente la vista no registra una migración en el tracker.

Con FastAPI TestClient y el identificador de un administrador vigente, usando la autorización real de repositorio, se verificaron página HTTP 200, resumen HTTP 200 y metadata HTTP 200. La dependencia de autenticación fue sustituida solo dentro del proceso de prueba; el servidor mantiene su autenticación normal. Página: 24 filas de 456. Resumen: 18 sedes, doce puntos mensuales, cinco estados vigentes y cinco registros sin etiqueta de estado que permanecen en el total. Metadata: un cliente y 61 máquinas. Evidencia resumida: `outputs/correctivos-live-api.json` en el directorio principal de entrega.

## Pruebas y revisión

- Correctivos PostgreSQL: 5/5 pruebas aprobadas en esquemas temporales, incluyendo dos clientes, asignación deshabilitada, falta de acceso, respaldo de fechas, límite de mes Lima, contrato opcional y validación HTTP.
- Filtros: 7/7 aprobadas después de actualizar la prueba aislada que todavía suponía catálogos correctivos vacíos.
- Frontend: 66/66 pruebas y compilación aprobadas; incluye contrato de consulta y contenido del PDF real sin monto, con observación y llegada ausente.
- Revisión independiente de backend e integración: aprobada tras corregir reinicio involuntario de página y pérdida de foco al escribir en filtros.
- Detector de interfaz: sin hallazgos. Vite conserva advertencia de archivos generados mayores a 500 kB.

## Navegador con datos reales

Con la sesión de administrador existente se comprobó cliente inicial y período 11/2026: 13 correctivos. Resumen con los cinco estados; sedes suman 4+1+8. Certificado visible con datos reales, sin monto ni aviso de demostración. Quitar período devuelve 456 registros; avanzar muestra 25–48 de 456. Escribir MIGUEL conserva foco/desplegable y devuelve 30 resultados. Filtrar Pendiente en noviembre muestra 2 filas manteniendo total general 13. Restablecer devuelve cliente inicial, mes actual y filtros vacíos.

Captura: `outputs/correctivos-integrado.jpg`. Se conservó el diseño y se retiraron solo los elementos monetarios; se añadieron los estados reales al mismo formato de tarjetas y tabla por sede. No se realizó una sesión de navegador separada como usuario cliente; su aislamiento se verificó mediante pruebas PostgreSQL con asignaciones reales.

## Límites de la suite ampliada

La ejecución conjunta de preventivos, migraciones y filtros registró 17 aprobadas y 7 fallidas. La falla de filtros fue corregida y las siete pruebas de ese módulo pasaron al repetirlas. Permanecen seis fallas fuera de la implementación de correctivos:

1. Preventivos: una fixture filtra `numero_registro`, mientras el repositorio existente usa `nro_tarea` para esa columna.
2. Restauración de claves de auditoría: la prueba exige columnas responsables en todas las tablas del modelo.
3. Inventario de tablas de migración: la expectativa no incluye los catálogos SQL existentes.
4. Reejecución directa de SQL histórico: el test no pasa `no_parameters` y psycopg interpreta `%I` de los bloques SQL.
5. Esquema configurado: la expectativa vuelve a omitir los catálogos SQL existentes.
6. Retiro de invitados: la fixture inserta el ID textual `role` en una columna que ya es integer.

Los fallos se conservan en `outputs/correctivos-backend-regression.log`. No se modificaron preventivos ni migraciones históricas para hacerlos pasar. La suite general de backend no está completamente verde.

## Decisiones de entrega

Se trabajó en las carpetas existentes sin inicializar Git ni crear worktrees, porque no son checkouts Git. Se mantuvo el contrato legacy y los tipos monetarios usados por otros consumidores; el nuevo flujo no los requiere ni calcula. Se reutilizaron los datos normalizados existentes, sin formularios de alta, nuevos importadores o dependencias.
