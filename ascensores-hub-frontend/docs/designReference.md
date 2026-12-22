# Referencia del diseño

Actualizado el 15/10/2026, hora de Lima. Fuente: [Plataforma Emergencias — Figma](https://www.figma.com/design/5CgQDJ7BvPoeNv938zEGFh/Plataforma-Emergencias?node-id=0-1&p=f). El diseño se consulta mediante Chrome, sin el conector MCP de Figma. El mapa entre frames y pantallas está en [figmaMapping.md](figmaMapping.md).

## Tokens observados

| Token       | Valor   |
| ----------- | ------- |
| primary     | #16549A |
| primaryDark | #0F3A6A |
| secondary   | #E1EFFF |
| background  | #F3F8FF |
| accent      | #E55934 |
| border      | #D9E4EF |
| textMuted   | #4D6585 |

| Estado      | Color de texto observado |
| ----------- | ------------------------ |
| Operativo   | #15803D                  |
| Inoperativo | #DD643C                  |
| Provisional | #B08A17                  |

Los valores anteriores proceden de la consulta de Figma mediante Chrome. Los fondos de las etiquetas son una adaptación de la paleta; no son valores exactos verificados en Figma. Los estados se resuelven por su nombre y reutilizan su definición central. Estos tres colores de equipo no deben usarse para inventar equivalencias de estados de emergencia o mantenimiento sin contrastarlos con el diseño.

## Componentes y fidelidad

Ant Design 6.6.6 MIT es la librería de componentes de la aplicación. La configuración global del tema utiliza los tokens compartidos; la [guía oficial para agentes](https://ant.design/docs/react/for-agents/) orienta el uso de sus componentes. Se conservan las fuentes DM Sans y Roboto Slab, servidas localmente.

La librería del archivo Figma, component-library, es la referencia visual para controles y estados. Que un componente provenga de Ant Design no demuestra por sí solo fidelidad al diseño: deben compararse dimensiones, espaciado, tipografía, composición, interacción y variantes en Chrome. La entrega actual contiene adaptaciones; las diferencias y pendientes se documentan en el mapa de pantallas.
