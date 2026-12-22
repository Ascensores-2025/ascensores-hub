# Ascensores Hub

Frontend React + TypeScript con Ant Design 6.6.6 MIT y Recharts MIT. Basado en el Documento del Proyecto y en [Plataforma Emergencias — Figma](https://www.figma.com/design/5CgQDJ7BvPoeNv938zEGFh/Plataforma-Emergencias?node-id=0-1&p=f), consultada mediante Chrome. Actualizado el 16/10/2026, hora de Lima.

## Ejecutar

```powershell
cd ascensores-hub-frontend
npm install
```

Establece `PORTAL_TLS_CERT_FILE` y `PORTAL_TLS_KEY_FILE` en el archivo `.env` del frontend con las rutas a un certificado de desarrollo de confianza para `localhost` y su clave privada. Usa `VITE_API_URL=/api/v1`. Ejecuta `npm run dev` y abre [https://localhost:5173](https://localhost:5173) con el backend iniciado y `FRONTEND_ORIGIN=https://localhost:5173`. Vite reenvía `/api/v1` a FastAPI en `127.0.0.1:8000`. Sigue el [arranque del backend](../ascensores-hub-backend/readme.md) para configurar PostgreSQL.

```powershell
npm run build
npm test
```

`npm test` ejecuta la suite `tests/*Tests.ts`, incluidas las pruebas del perfil mínimo, la sesión por cookie y la limpieza del almacenamiento anterior.

## Despliegue en EC2

En DESA, el frontend usa `/api/v1` por defecto y el archivo `.env` del despliegue queda en la raíz del backend. El proxy del portal sirve el frontend por HTTPS y reenvía `/api/v1` a FastAPI bajo el mismo origen.

- Si compilas en la EC2 que tiene `deploy-dashboard`, sube `src/`, `assets/`, `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json` y `tsconfigApp.json`. Usa una versión actualizada de Node.js 24 LTS. Ejecuta `sudo deploy-dashboard`.
- Si compilas en tu equipo, ejecuta `npm ci` y `npm run build`. Sube la carpeta `dist/` generada al bucket y ejecuta `sudo deploy-dashboard`.
- Para publicar el frontend compilado, conserva su `.env`, `node_modules/` y las claves TLS y SSH en tu equipo. Caddy sirve los archivos de `dist/` por HTTPS.
- El servidor web debe servir `dist/index.html` para las rutas del portal y usar un proxy para `/api/v1`. Con el [Caddyfile del proyecto](../ascensores-hub-backend/deployment/Caddyfile), configura `PORTAL_API_UPSTREAM` en el entorno de Caddy si FastAPI escucha fuera de `127.0.0.1:8000`. Configura `FRONTEND_ORIGIN` en FastAPI con el origen HTTPS exacto del portal, sin barra final.

## Pantallas

Las rutas son /, /emergencias, /preventivos, /correctivos, /maquinas, /clientes y /usuarios. Sin sesión aparece el acceso. FastAPI verifica la sesión y los permisos por cliente, local y vista.

/emergencias utiliza EmergencyDashboardPage y presenta siete gráficos: llamadas por día, comparación mensual entre dos años, tipos, máquinas, grupos, subgrupos y elementos. Año, mes, día, cliente, localidad, máquina, estado de máquina, tipo, grupo, subgrupo, elemento y búsqueda conectan gráficos, KPIs, tabla y CSV. La serie diaria conserva el contexto del mes y la comparación anual conserva los filtros de negocio. Ver ficha abre el equipo; no se simulan certificados.

/correctivos presenta pestañas General, Por sede, Por distrito y Máquinas inoperativas. General combina cumplimiento mensual y un gráfico de puntos de días inoperativos por máquina; la tabla de detalle muestra la fecha de inicio. Los 24 equipos ficticios incluyen 9 inoperativos con fechas registradas, 8 operativos y 7 provisionales; cada cliente tiene ejemplos operativos e inoperativos. La vista es de consulta; no registra ni actualiza órdenes.

Correctivo utiliza DM Sans en títulos e indicadores y tarjetas compactas con iconos. Todas las secciones muestran una pantalla de carga al navegar, conservando cabecera, menú y preferencias de la vista. La transición tiene un mínimo de 300 ms para resultar perceptible incluso al volver a módulos ya cargados; la consulta de datos comienza inmediatamente y el skeleton se mantiene si tarda más. Skeletons y transiciones respetan `prefers-reduced-motion`.

Emergencias abre en el día actual de America/Lima y la primera localidad disponible del usuario. DayPicker ocupa todo el ancho, calcula cuántos días mostrar mediante ResizeObserver y mantiene visible el seleccionado; incluye Hoy y Todo el mes. Los controles usan tamaño Large (44 px) y una tipografía más legible. El día actual puede estar vacío si supera el corte de los fixtures. Los 2145 registros ficticios cubren 2025 y enero-octubre de 2026, con corte 15/10/2026. Los estados de atención de llamada y de operación del equipo se mantienen separados.

La navegación usa Ant Design Layout.Sider con anchos 242/76, control propio con aria-expanded y panel superpuesto en móvil. No se agregan opciones de correctivo, reportes o configuración sin alcance definido.

## Organización

- src/app y src/layouts: composición, rutas y navegación.
- src/components: tablas, indicadores, encabezados y estados; charts contiene gráficos reutilizables Recharts.
- src/features: auth, catalog, clients, users, operations, corrective, emergencies y elevators. emergencies/utils/emergencyAnalytics.ts concentra filtros y cálculos puros.
- src/hooks: sesión y filtros reutilizables.
- src/types: contratos de dominio. Los fixtures de src/mocks solo se usan en pruebas.
- src/theme y src/utils: tokens, colores de estado por nombre y utilidades compartidas.

Archivos camelCase, carpetas minúsculas y componentes exportados en PascalCase. Los nombres convencionales de herramientas se conservan. La [guía oficial de Ant Design para agentes](https://ant.design/docs/react/for-agents/) orienta la implementación. Ant Design y Recharts usan MIT, Lucide ISC y las fuentes locales DM Sans y Roboto Slab OFL; se conservan los avisos de sus paquetes.

## Límites y referencias

Al iniciar, el portal elimina las claves antiguas de demostración y la credencial anterior. React mantiene el perfil de sesión en memoria. El navegador envía la cookie HttpOnly al mismo origen y FastAPI aplica los permisos vigentes.

La entrega contiene adaptaciones y no afirma fidelidad 1:1. El [mapa Figma](docs/figmaMapping.md) documenta cada ruta, sus diferencias y pendientes actuales. La [arquitectura](docs/architecture.md) describe responsabilidades y pruebas; la [referencia visual](docs/designReference.md) conserva los colores observados. La continuación debe centrarse en las pantallas existentes y los pendientes documentados.


Los modelos y sus campos están en español. Consulta [Modelos de dominio](docs/modelosDominio.md) para la correspondencia con `modelo_portal_mantenimiento.puml` y la compatibilidad con los registros guardados anteriormente.

