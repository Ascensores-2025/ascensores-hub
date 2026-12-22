# Modelos del portal en español

Referencia: `D:/Dashboard/output/modelo_datos/modelo_portal_mantenimiento.puml` y sus vistas SVG/PNG. Los contratos de consulta del frontend están en `src/types/modelosDominio.ts`.

| Nombre anterior | Modelo del frontend     | Relación con la referencia                              |
| --------------- | ----------------------- | ------------------------------------------------------- |
| Equipment       | Maquina                 | Maquina y su pertenencia vigente en MaquinaCliente      |
| Client          | Cliente                 | Cliente                                                 |
| Emergency       | Llamada                 | Llamada y los datos de su Mantenimiento asociado        |
| Maintenance     | MantenimientoPreventivo | Mantenimiento y su extensión MantenimientoPreventivo    |
| CorrectiveWork  | MantenimientoCorrectivo | Mantenimiento y su extensión MantenimientoCorrectivo    |
| PortalUser      | UsuarioPortal           | Acceso simulado del portal; no se equipara con Empleado |
| Session         | Sesion                  | Sesión de demostración del frontend                     |

## Convenciones y campos

Los tipos usan PascalCase y los campos camelCase, en español y sin tildes en identificadores. Las columnas del modelo de base de datos conservan snake_case. Las interfaces del frontend son proyecciones para las pantallas, no tablas ni entidades persistidas por un ORM.

- `Maquina.id` corresponde conceptualmente a `Maquina.id_maquina`. `codigo` representa la unidad de negocio (`unidad` en la referencia); el código visible no sustituye al identificador usado en relaciones.
- `Maquina.nombre` es la ubicación visible dentro de la sede, por ejemplo `Ascensor 01`. `locacion` es la sede; no debe confundirse con el nombre de ubicación del equipo.
- `idCliente` es la pertenencia que la consulta obtiene a través de `MaquinaCliente`. La vista de demostración no implementa sus vigencias históricas.
- `Llamada.idMaquina`, `codigoMaquina` y `ubicacionMaquina` identifican el mismo equipo del inventario. En el modelo normalizado, el contexto de máquina y cliente llega desde `Mantenimiento` y `MaquinaCliente`.
- La columna «Reclamo» muestra `Llamada.reclamo`, el texto reportado, separado de `observacion`, que describe la intervención técnica. `Llamada.id` se conserva debajo de la fecha como identificador. `mecanicoEmergencia` es la proyección del responsable de emergencia, y `tipoReclamoFinal` conserva únicamente el código AA, A, B, C, D u O, sin asignarle descripciones. Ambos campos son opcionales; los ausentes se muestran como «Sin registrar». Los datos de demostración incluyen responsables ficticios y códigos deterministas para llamadas resueltas, sin deducirlos de la descripción del reclamo. La integración deberá resolverlos desde `id_mecanico_supervisor_emergencia` e `id_tipo_reclamo_final` / `TipoReclamo.codigo_oft`.
- `estadoOperativo` de una llamada es el estado del equipo. Su `estado` representa la atención de la llamada. El `estado` de un mantenimiento representa su ejecución; se mantienen separados.
- `fecha`, `fechaFin`, `tecnico` y `supervisor` son campos de consulta. La integración debe resolver las fechas y referencias exactas del modelo, incluidos `MecanicoSupervisor` y `Empleado`.

No se crean tablas ni se modifica la propuesta normalizada como parte del cambio de idioma. La persistencia actual sigue siendo una demostración local.

## Compatibilidad con datos guardados

`src/mocks/repositorioSimulado.ts` mantiene las claves de almacenamiento existentes. `migrarDatosGuardados.ts` traduce los campos anteriores al leer clientes, usuarios y sesión, preservando IDs, sedes y campos adicionales. Los siguientes guardados usan los campos en español. No es necesario borrar el almacenamiento ni reiniciar los datos.

Las propiedades de APIs externas (React, Ant Design, Recharts, DOM e Intl) conservan los nombres que exigen sus contratos.

## Ficha e historial del ascensor

`Maquina` admite `tecnico`, `supervisor`, `fechaInstalacion` (YYYY-MM-DD), `capacidadKg`, `capacidadPersonas` y `categoria` como datos opcionales de consulta. La antigüedad se calcula desde la fecha de instalación con la fecha actual de Lima; los campos ausentes se muestran como «No registrado». Cuando no existe una asignación del equipo, técnico y supervisor se obtienen del último servicio registrado hasta hoy y se identifican como tales.

La ficha compartida combina llamadas, preventivos y correctivos del mismo `idMaquina` e `idCliente`. El selector de tipos permite combinar servicios; al descargar se exporta la selección visible. Las claves de filas incluyen el tipo de servicio para evitar colisiones entre identificadores de distintas fuentes.
