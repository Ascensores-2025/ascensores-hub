# Ascensores Hub

Portal de mantenimiento de ascensores e integraciones con SISMAN.

- [Backend FastAPI y migraciones PostgreSQL](ascensores-hub-backend/readme.md)
- [Frontend React y TypeScript](ascensores-hub-frontend/readme.md)
- [Scripts de sincronización con SISMAN](ascensores-hub-scripts/README.md)
- [Sincronización de certificados con S3](sync_certificados_sisman_ascensores/README.md)

Configura las credenciales mediante variables de entorno o un archivo `.env` local. El backend incluye una [plantilla de configuración](ascensores-hub-backend/.env.example). Para levantar el frontend en modo de desarrollo, configura también el certificado HTTPS local según su guía.

Los lotes de importación operativa requieren [archivos SQL proporcionados por cada instalación](ascensores-hub-backend/queries/README.md).
