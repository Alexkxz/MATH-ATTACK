# Guía para Claude Code

## Antes de empezar

- Lee `AGENTS.md` en la raíz y sigue sus instrucciones. La comunicación con el usuario debe ser en español.
- Revisa `docs/README.md` para encontrar la documentación por área y abre solo lo relevante al cambio.
- Antes de editar, revisa `git status --short`. El directorio puede contener trabajo previo sin confirmar; no lo atribuyas a tu tarea, no lo sobrescribas y no lo reviertas.
- No hagas commits salvo que el usuario los pida.

## Qué es este proyecto

MATH-ATTACK es una aplicación educativa local y multijugador para practicar matemáticas. Incluye el juego para alumnos, un panel Maestro, pruebas y seguimiento de resultados, y un ranking. El servidor Node.js sirve las páginas y APIs y coordina sesiones en tiempo real con WebSockets.

## Mapa del código

- `server.js`: servidor HTTP/WebSocket y composición de los servicios.
- `src/server/`: servicios de servidor, rutas HTTP, estado del panel y funciones de pruebas (`exams/`, `groups/`, `http/`, `ws/`).
- `src/game/`: lógica de alumnos, niveles, recompensas, rachas, logros, checkpoints, estadísticas y ranking.
- `src/data/jsonStore.js`: persistencia basada en JSON.
- `src/client/maestro/`: panel Maestro clásico y recursos compartidos.
- `src/client/maestro/react-app/`: código fuente del panel Maestro React.
- `src/client/ranking-ui/`: código fuente del ranking React.
- `math-attack.html`, `maestro.html`, `ranking.html`: páginas de entrada servidas por la aplicación; revisa cómo se generan antes de editarlas.
- `scripts/`: herramientas de compilación y verificaciones dirigidas; normalmente cada `check-*.js` documenta o implementa un escenario concreto.
- `docs/`: documentación funcional y análisis; `docs/README.md` es el índice.

## Ejecución y comprobaciones

- Requisito principal: Node.js y dependencias instaladas con `npm install`.
- Para iniciar localmente: `node server.js` (puerto predeterminado 8080, configurable con `PORT`). `Iniciar-Servidor.bat` es el acceso para Windows.
- Compilar las interfaces React actualiza artefactos servidos por el proyecto: `npm run build:maestro` y `npm run build:ranking`. Comprueba el estado de Git antes y después de ejecutarlos.
- No hay un único comando que valide todo. Consulta `package.json` y ejecuta solo las verificaciones relacionadas con el cambio; si se modifica el servidor, revisa `npm run check:server` y/o `node --check` para los archivos tocados.
- Si se cambia la interfaz, comprueba la compilación o verificación disponible y considera la vista móvil cuando afecte al diseño.

## Datos y archivos generados

- Trata como datos persistentes importantes `players.json`, `ranking.json`, `devices.json`, `aureosLog.json`, `config.json` y `pruebas.json`. No los borres, reinicialices ni reformatees como parte de una prueba o build. Usa fixtures temporales cuando una verificación necesite escribir datos.
- No elimines evidencias, logs ni respaldos. No cambies datos reales para preparar un ejemplo.
- Los builds de Maestro y Ranking generan o actualizan HTML y archivos dentro de `ui-build/` o `ranking-ui-build/`; confirma el alcance de cualquier cambio generado antes de incluirlo.
- No expongas claves, credenciales, sesiones ni respuestas correctas de pruebas en el cliente.

## Criterios de cambio

- Mantén sincronizados los contratos entre cliente y servidor cuando cambies APIs, WebSockets o persistencia.
- Prefiere cambios acotados y reutiliza los servicios existentes. No conviertas un informe de análisis en evidencia de que un hallazgo sigue vigente sin verificar el código actual.
- Resume al final qué cambió, qué verificación se ejecutó y cualquier limitación relevante.
