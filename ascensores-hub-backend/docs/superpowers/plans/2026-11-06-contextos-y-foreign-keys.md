# Separacion de contextos y claves foraneas

**Objetivo:** quitar el estado invitado, separar schemas Pydantic y capas por responsabilidad y completar las FK en los SQL.

**Arquitectura:** mantener PostgreSQL en su schema configurado y conservar las rutas HTTP. Schemas por entidad dentro de identidad_acceso, clientes y auditoria, como los modelos. Los controllers llaman a servicios de usuario, acceso, cliente, autenticacion, sesion y auditoria. Los repositories correspondientes contienen las consultas; identidad_repository busca credenciales y sesion_repository persiste sesiones. Los servicios conservan permisos, transacciones y bloqueos.

**Restricciones:** sin dependencias nuevas, sin relaciones ORM adicionales, sin ejecutar migraciones sobre datos de la aplicacion. Los campos de responsables referencian usuario mediante FK SQL diferibles y sin cascada; NULL sigue permitido para tareas del sistema. Los antiguos invitados pasan a inactivo al migrar, sin habilitar acceso.

**Tecnologias:** FastAPI, Pydantic, SQLAlchemy, PostgreSQL, pytest.

## Trabajo y verificacion

- [x] Probar rechazo de invitado y distribucion de rutas conservando sus URLs.
- [x] Separar schemas por entidad y actualizar todos los consumidores.
- [x] Separar controllers, servicios y repositories por responsabilidad, conservando la atomicidad y el orden de bloqueos.
- [x] Actualizar el DDL de usuario y agregar migraciones reejecutables para estados y FK de responsables en las nueve tablas.
- [ ] Ejecutar las pruebas escritas de referencias inexistentes, autorreferencias y bootstrap, baja logica, migracion de invitados y reinstalacion de SQL con PostgreSQL.
- [x] Ejecutar pytest disponible y compilacion; actualizar documentacion.

Resultado local: 22 pruebas correctas, 54 omitidas por falta de TEST_DATABASE_URL;
compilacion Python correcta. El inicio del PostgreSQL local de pruebas no fue
autorizado. No se ejecutaron migraciones sobre la base de datos de la aplicacion.

## Puntos de revision

Preservar revocacion de sesiones, aislamiento cliente/local, denegaciones auditadas, rollback de cambios administrativos y compatibilidad de las rutas. Rechazar datos huerfanos al instalar FK sin borrarlos ni inventar usuarios.
