# Estado de implementación

El plan vigente de la primera etapa de seguridad está en
[2026-11-06-local-security.md](superpowers/plans/2026-11-06-local-security.md).
El diseño aprobado está en [security-local-design.md](security-local-design.md).

La indicación anterior de mantener consultas de negocio en archivos SQL quedó
sustituida por SQLAlchemy. Los archivos SQL restantes definen estructura,
restricciones e índices mediante migraciones. El bloque de seguridad sigue el
modelo parcial proporcionado por el usuario y funciona con autenticación local;
Cognito se incorpora posteriormente.
