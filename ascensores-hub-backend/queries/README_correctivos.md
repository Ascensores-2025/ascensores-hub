# Verificar la vista de correctivos

`python -m scripts.migrate` instala `vw_correctivos` como parte de
[038_vistas_mantenimiento.sql](../migrations/038_vistas_mantenimiento.sql).
Incluye el tipo de correctivo, el número de tarea de OfficeTrack y la solicitud
vinculada desde `negociacion`.

En la conexión de PostgreSQL, selecciona el esquema de `DB_SCHEMA` y compara
las filas de la vista con su fuente.

```sql
SELECT count(*) AS filas, count(DISTINCT id_mantenimiento) AS identidades
FROM vw_correctivos;

SELECT count(*) AS fuente
FROM mantenimiento m
JOIN mantenimiento_correctivo mc USING (id_mantenimiento)
WHERE m.tipo_registro = 'CORRECTIVO';
```

Una diferencia de cobertura puede deberse a una máquina, local o cliente
eliminado o sin correspondencia. La vista conserva los registros sin contrato,
llegada, salida o estado cuando resuelve la máquina, el local y el cliente.
La unión por contrato y unidad evita duplicados.

## Datos y reglas

Poblar `mantenimiento`, `mantenimiento_correctivo` y `negociacion` con las [sincronizaciones de SISMAN](../../ascensores-hub-scripts/README.md#ejecutar-todas-las-sincronizaciones). La vista relaciona por ID de solicitud y unidad. El período usa la autorización en America/Lima y toma como respaldo la llegada o creación del correctivo.
