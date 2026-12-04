# Documentación de MATH-ATTACK

Este índice reúne las guías disponibles. La guía para trabajar con Claude Code está en [`../CLAUDE.md`](../CLAUDE.md); las instrucciones generales para agentes están en [`../AGENTS.md`](../AGENTS.md).

## Arquitectura y orientación

- [`INFORME-ANALISIS-MATH-ATTACK-2026-11-18.md`](INFORME-ANALISIS-MATH-ATTACK-2026-11-18.md): análisis de `math-attack.html`, con hallazgos, código señalado como obsoleto y prioridades sugeridas. Es una fotografía de análisis fechada; verifica el estado actual antes de actuar sobre sus conclusiones.

## Funcionalidades

- [`MODO-PRUEBAS-V2.md`](MODO-PRUEBAS-V2.md): configuración y flujo de pruebas, supervisión, recuperación, recompensas y verificaciones relacionadas.
- [`BANCO-PROBLEMAS.md`](BANCO-PROBLEMAS.md): administración del banco de problemas y selección de problemas concretos para pruebas.
- [`INFORME-PRUEBAS-MAESTRO-2026-11-19.md`](INFORME-PRUEBAS-MAESTRO-2026-11-19.md): análisis de la pestaña Pruebas del panel del maestro (interfaz, servidor, flujo del alumno, recompensas y banco de problemas), con hallazgos por prioridad, ejemplos y soluciones. Marcado con fecha: verifica el código actual antes de actuar.
- [`INFORME-CORRECCIONES-PRUEBAS-2026-11-19.md`](INFORME-CORRECCIONES-PRUEBAS-2026-11-19.md): informe para verificar las correcciones del informe anterior: cambios por área, contratos cliente/servidor, checks nuevos y ajustados, resultados contra la línea base, riesgos abiertos y qué revisar primero.
- [`MUSICA-DEL-JUEGO.md`](MUSICA-DEL-JUEGO.md): música de fondo por pestaña (menú, reto, duelo y batalla), volumen, cómo regenerar las pistas y su verificación.
- [`../src/server/exams/STUDENT_AUTH_CONTRACT.md`](../src/server/exams/STUDENT_AUTH_CONTRACT.md): contrato de autenticación de alumnos para los servicios de pruebas.
- [`../data/problemas-adicionales.md`](../data/problemas-adicionales.md): material adicional de problemas matemáticos.

## Interfaces React

- [`../src/client/maestro/react-app/README.md`](../src/client/maestro/react-app/README.md): archivo README de la app React del panel Maestro. Conserva texto de plantilla de AI Studio; confirma sus indicaciones contra `package.json` y el proyecto antes de seguirlas.
- [`../src/client/ranking-ui/README.md`](../src/client/ranking-ui/README.md): archivo README de la app React del ranking. También conserva texto de plantilla; consulta los scripts reales del paquete antes de usar comandos.

## Mapa rápido del repositorio

- `server.js` coordina el servidor HTTP y WebSocket.
- `src/server/` contiene servicios de servidor; `src/server/exams/` implementa flujos de pruebas.
- `src/game/` contiene lógica de juego, progreso, recompensas y ranking.
- `src/client/maestro/` y `src/client/ranking-ui/` contienen interfaces y recursos del cliente.
- `scripts/` contiene builds y checks. Los nombres de comandos npm se consultan en el `package.json` raíz.
- Los JSON de la raíz incluyen datos persistentes. No son fixtures de prueba.

## Mantener esta documentación

Actualiza este índice cuando agregues una guía. Mantén las instrucciones operativas alineadas con el código y `package.json`; marca con fecha los análisis puntuales para que no parezcan garantías actuales.
