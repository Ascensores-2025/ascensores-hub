# Arquitectura del frontend

Actualizado el 16/10/2026, hora de Lima. React con TypeScript sigue DA-01 del Documento del Proyecto — Portal de Mantenimiento, plantilla v0.1. El alcance se apoya en la Especificación Funcional v0.8; ambas fuentes están en D:\Dashboard.

## Organización

Las carpetas se escriben en minúsculas, los archivos en camelCase y los componentes exportados en PascalCase. Los hooks comienzan por use; los nombres convencionales de configuración de herramientas se conservan.

- src/app: composición, carga por pantalla y rutas.
- src/layouts: estructura del portal y navegación. Ant Design Layout.Sider usa ancho 242, ancho contraído 76 y trigger nativo desactivado; un control propio expone su estado mediante aria-expanded. En móvil la navegación aparece superpuesta.
- src/components: tablas, indicadores, encabezados, etiquetas y gráficos reutilizables. components/charts encapsula contenedores, serie diaria, comparación mensual, donut y ranking de barras.
- src/features: auth, catalog, operations, corrective, emergencies, elevators, clients y users. operations conserva preventivos; corrective presenta el dashboard y listado de trabajos correctivos; emergencies presenta /emergencias mediante EmergencyDashboardPage.
- src/features/emergencies/utils/emergencyAnalytics.ts: filtros y agregaciones puras del dashboard, independientes de React y de la librería gráfica.
- src/hooks: sesión y filtros reutilizables. La página de emergencias compone su estado específico con las funciones de analytics.
- src/theme: tema Ant Design, tokens compartidos y colores de estado consultados por su nombre.
- src/types: contratos del dominio.
- src/mocks: fixtures y repositorio local sustituible por servicios HTTP.
- src/utils: formato de fechas y utilidades comunes.

Ant Design 6.6.6 MIT proporciona los componentes y Recharts MIT los gráficos. ConfigProvider y los tokens compartidos aplican la identidad visual; la [guía oficial para agentes](https://ant.design/docs/react/for-agents/) orienta el uso de Ant Design. Se conserva React con TypeScript.

## Datos y filtros

repositorioSimulado devuelve listas asíncronas y guarda clientes, usuarios y sesión en localStorage, con respaldo en memoria cuando el navegador restringe el almacenamiento. Los fixtures son ficticios y deterministas: un cliente, seis localidades de Lima y 24 equipos. Las llamadas abarcan enero-diciembre de 2025 y enero-noviembre de 2026; incluyen datos ficticios hasta el 07/11/2026. El 07/10/2026 contiene siete llamadas por localidad.

Emergencias comienza con el mes actual de America/Lima y la primera localidad disponible del ámbito del usuario. El gráfico diario permite seleccionar días. Sus filtros conectan año, mes, día, cliente, localidad, máquina, estado de máquina, tipo, grupo, subgrupo, elemento y búsqueda. El estado de atención de una llamada (Pendiente/En atención/Resuelta) se distingue del estado del equipo (Operativo/Inoperativo/Provisional).

filterEmergencies selecciona registros; ignoreDay mantiene el contexto mensual de la serie diaria e ignorePeriod mantiene el ámbito de los otros filtros para comparar los dos años. countBy agrupa categorías; dailyCounts incluye días sin llamadas; monthlyComparison compara registros reales del año seleccionado y el anterior. emergencyKpis calcula recibidas, atendidas (Resuelta), máquinas afectadas, máquinas inoperativas y llamadas abiertas; los conteos de máquinas usan identificadores únicos.

La página muestra siete gráficos: diario, comparación mensual entre dos años, tipos, máquinas, grupos, subgrupos y elementos. Gráficos, KPIs, tabla y CSV comparten el ámbito filtrado; la serie diaria y la comparación anual conservan el contexto de período descrito arriba. Ver ficha abre el detalle del equipo, sin simular certificados.

## Verificación y límites

npm test ejecuta tests/*Tests.ts. Las diez pruebas verifican integridad de relaciones, persistencia local, copias y sesión, siete llamadas por sede el día de muestra, filtros y contexto mensual, particiones por categoría, comparación anual sin cifras fabricadas y KPIs sin equipos duplicados. npm run build valida tipos y genera la aplicación.

El acceso y los permisos son simulaciones del navegador. No están implementados Cognito, autorización FastAPI, PostgreSQL, SISMAN, auditoría real ni certificados. Los dashboards de preventivo y correctivo usan registros ficticios de solo consulta; la captura y actualización de trabajos queda fuera de su alcance actual. El [mapa de Figma](figmaMapping.md) conserva las correspondencias y diferencias; no se declara fidelidad 1:1.

El tema global utiliza controles Large de 44 px y base tipográfica de 16 px. calendarTests valida el cambio de día y año en Lima y los límites de la ventana responsive de días.


## Nombres del dominio

Los contratos usan nombres y campos en español; ver [Modelos de dominio](modelosDominio.md). `migrarDatosGuardados` conserva la compatibilidad de clientes, usuarios y sesión guardados con los campos anteriores.

## Demostración BCP

El cliente de demostración es Banco de Crédito del Perú (cli-01), con seis sedes y 24 equipos. Los nombres de sedes se basan en el [directorio público de agencias BCP](https://www.viabcp.com/canales/agencias-bcp) y su listado de agencias transformadas de 2024; la [sede central y razón social](https://www.viabcp.com/empresas/canales) se verificaron en ViaBCP. No se afirma que el inventario ni los servicios ficticios correspondan a equipos reales del banco.

Los clientes y usuarios de esta demostración usan las claves `clients:bcp-v1` y `users:bcp-v1`; los datos guardados de la demostración anterior se conservan en sus claves originales. Las sesiones de cliente de cli-02 y cli-03 se asocian a cli-01 al leerlas. El ranking agrupa por ubicación para mostrar cada etiqueta una vez, conservando código y sede por máquina; limita la tarjeta a cuatro equipos y muestra todos al ampliarse.
