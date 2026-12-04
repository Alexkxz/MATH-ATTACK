# Informe de correcciones: pestaña Pruebas del panel del maestro

Fecha: 2026-11-19. Rama: `v2`. **Para que Codex lo verifique.** No se hizo ningún commit. Este informe resume lo hecho a partir de [INFORME-PRUEBAS-MAESTRO-2026-11-19.md](INFORME-PRUEBAS-MAESTRO-2026-11-19.md) (el análisis original, con los IDs A1 a A8 y M1 a M31 que se usan aquí).

> Aviso: el árbol de trabajo ya tenía muchos cambios sin commit de otras tareas (Codex y otras sesiones). Este informe lista los archivos que tocaron los agentes de esta tarea, pero `git diff` los mezcla con esos cambios previos. Para distinguirlos, revisa las funciones y líneas que se citan.

## 1. Resumen

- Se corrigieron **8 problemas de prioridad alta** y la mayoría de los ~30 de prioridad media del análisis. Participaron **11 agentes** en tres olas más verificación.
- **El alumno ya no decide su puntaje (A1).** Probado con un alumno tramposo (queda en 0 de 10) y uno honesto (7 de 10 se conserva).
- **Actualización Codex (2026-11-19):** se aplicaron las decisiones del usuario sobre puntaje con rapidez, validación por respuesta, una sesión por alumno y limpieza del progreso temporal al cerrar un intento. La sintaxis se verificó; no se ejecutaron checks funcionales en esta ronda.
- Se añadieron **7 checks nuevos** y se **modificaron unos 30 existentes**, de los cuales 20 se actualizaron por cambios de comportamiento intencionales. **Esa es la parte que más conviene que Codex revise**, para confirmar que ningún ajuste de un check oculta un bug (sección 4).

## 2. Estado por hallazgo

| ID | Problema | Estado | Verificación |
|---|---|---|---|
| A1 | El alumno decide su puntaje | **Resuelto** | Reproducido antes y después; check `fix-attempts` |
| A2 | Un título inválido envenena el servidor | **Resuelto** | Reproducido antes y después |
| A3 | Cuerpo `null` sin contraseña cuelga la petición | **Resuelto** | Reproducido antes y después |
| A4 | Palabras clave correctas viajan al alumno | **Resuelto en servidor y cliente** | Ya no se envían huellas; el alumno deja la respuesta pendiente hasta recibir la validación del servidor |
| A5 | El servidor no valida el reloj | **Resuelto** (con salvedad) | Entrega tardía = timeout; pausa del maestro no penaliza. Salvedad en la sección 5 |
| A6 | Se puede iniciar una prueba inválida | **Resuelto** | Reproducido |
| A7 | Cambiar de panel borra el borrador | **Resuelto** | Solo `tsc` y lógica pura; falta ver en navegador |
| A8 | Respuesta lenta guarda en la prueba equivocada | **Resuelto** | Solo `tsc` y lógica pura |
| M1 | Configuración débil | **Resuelto** | Reproducido |
| M2 | Alta acepta cualquier campo | **Resuelto** | `creator` ahora lo fija el servidor |
| M3 | Asignaciones sin validar ni control de revisión | **Resuelto** | Revisión opcional en `PUT` (sección 5) |
| M4 | Quitar asignaciones expulsa alumnos | **Resuelto** | 409 reproducido |
| M5 | Folios duplicados | **Resuelto** | Reproducido |
| M6 | Fechas pasadas | **Resuelto** | Tolerancia de 2 minutos; año máximo = actual + 5 |
| M7 | `purge-finished` sin respaldo | **Resuelto** | Respaldo `.bak` (se conservan 5) |
| M8 | Las lecturas escriben en disco | **Resuelto** | Reproducido (`mtime` sin cambio) |
| M9 | Varios intentos con 1 permitido | **Resuelto** | Reproducido |
| M10 | Entregar sin responder todo | **Resuelto** | Reproducido |
| M11 | Entrega descartada si está pausada | **Resuelto** | Servidor devuelve el motivo; el cliente la pone en cola y reintenta |
| M12 | Dos dispositivos en el mismo intento | **Resuelto por sesión única** | Segundo inicio revoca la cookie y cierra el WebSocket previo; conserva el avance |
| M13 | Resultado sin intento previo | **Resuelto** | Reproducido |
| M14 | Intentos "en curso" para siempre | **Resuelto** | Barrido al arrancar (umbral de 7 días) |
| M15 | CSV con inyección de fórmulas | **Resuelto** | check `fix-rewards` |
| M16 | Se pierde el registro 500 del ranking | **Resuelto** | Los oficiales no se descartan |
| M17 | Ranking y pruebas sin atomicidad | **Resuelto** | Reconciliación al arrancar (idempotente) |
| M18 | Entrada fantasma en el registro de Áureos | **Resuelto** | check `fix-rewards` |
| M19 | Recompensa pendiente de alumno borrado bloquea | **Resuelto** | Solo cancela si la cuenta ya no existe |
| M20 | Porcentajes inconsistentes | **Resuelto** | 1 decimal, redondeo half-up en servidor y pantalla del alumno |
| M21 a M26 | Calidad de preguntas y banco | **Resuelto** | check `fix-questions` (cientos de semillas) |
| M27 a M31 | Interfaz del maestro | **Resuelto** | Solo `tsc` y lógica pura; falta ver en navegador |
| Bajos | `__proto__`, 404/409, sesiones, grupos | **Resuelto** | Reproducido; `GET /api/nope` sigue en 200 (intencional) |

## 3. Cambios por área

### Servidor: alta, edición, programación y asignaciones
Archivos: `src/server/exams/testService.js`, `testValidation.js`, `testModel.js`.
- **Validación antes de mutar** (`assertTitleDescription`) y **rollback en memoria** (`snapshotRoot`/`restoreRoot`/`guarded`): si `persist` o `validateRoot` fallan, el estado se restaura **en sitio** (misma referencia, importante porque otros servicios guardan `testStore.load()`). Cubre alta, edición, programación, inicio, cierre, archivo, asignaciones, pausa/reanudación y el flujo del alumno. El costo se acotó: un `structuredClone` del root completo tardaba ~1.2 s con 5000 intentos, así que solo se clonan en profundidad las pruebas, asignaciones y los intentos abiertos.
- `create`: lista blanca de campos; `creator` fijo (`00000000-0000-4000-8000-000000000000`), ya no del cliente.
- `schedule`/`start`: misma validación completa; `closesAt` pasado se rechaza; `startsAt` pasado se tolera 2 minutos.
- Asignaciones: lista blanca (`targetType`, `accountPlayerId`, `groupId`, `expandGroup`); el servidor genera `assignmentId`; **se conservan `assignmentId`, `startsAt`, `closesAt`, `createdAt`, `revision`, `groupId` y `sourceGroupId` ya guardados** cuando el destino es el mismo (corrige una regresión que descubrí al verificar: antes de este ajuste se perdían las fechas por asignación). Quitar a un alumno con intento abierto en una prueba activa o pausada devuelve 409.
- Folio único contra todas las pruebas, también las archivadas.
- `purge-finished`: respaldo `pruebas.json.<fecha>.bak` junto al archivo de datos (se conservan los 5 más recientes; **contienen respuestas de preguntas**) y marca como huérfanos (`orphaned`) los `officialAttempts` sin intento.
- `get()`/`list()`: ya no escriben a disco por una lectura.

### Servidor: intentos y resultados (lo más delicado)
Archivo: `src/server/exams/testService.js`.
- **`recordLiveExamResult`/`recordLiveExamProgress`**: el servidor recalcula `correct`, `incorrect` y `timeout` **solo** desde `progress.answers`, corregidas contra las preguntas que él generó (`tallyAnswers`). Ignora las banderas del cliente. El `score` ya no es el del cliente (ver sección 5). Lo no respondido pasa a `timeout`, acotado a `0..total`.
- Sin intento previo, o sin preguntas del servidor: se ignora con un `reason` (`no_attempt`, `no_server_questions`).
- **Reloj del servidor** (`serverActiveMs`): tiempo activo acumulado, congelado en pausa o desconexión. Lo entregado tras el plazo global más 10 s de tolerancia es `timeout`. `answerStudentQuestion` valida también el plazo por pregunta si está configurado.
- `createStudentAttempt` devuelve el intento abierto (idempotente); agotar los intentos da 409. `finishStudentAttempt` cuenta lo no respondido como `timeout`.
- Un intento `disconnected` del mismo alumno que vuelve a enviar se reconecta y se acepta. `sweepOrphanAttempts` cierra como `incomplete` los intentos huérfanos al arrancar.
- `tallyAnswers` separa `unanswered` de `timeout` en los intentos incompletos (campo aditivo).
- `src/server/ws/saveResultMessages.js`: el panel en vivo (`examFinished`) usa el resultado verificado y no el que declara el alumno. Si se ignora una entrega, responde `exam_result_ignored` con el motivo y **no marca el `id` como procesado** (así el reintento tras una pausa no se descarta como duplicado).

### Servidor: preguntas y banco de problemas
Archivos: `studentTestFlowService.js`, `problemBankService.js`, `problemBankValidation.js`.
- `publicQuestion` **ya no envía `keywords` ni `remainder`**. Para problemas de palabras clave envía `choices` (una sola opción correcta) y `keywordProofs` (SHA-256 de `questionId|palabra_normalizada`). El cliente calcula el residuo de una división como `a % b`.
- División con residuo: dividendo ≥ divisor (cociente 0 solo con `allowZeroQuotient:true`, para el cual aún no hay control en la interfaz).
- Sentido numérico sin repeticiones, y se rechaza cantidad > dominio. Validación de capacidad (combinaciones distintas ≥ cantidad) al guardar para suma, resta, división y multiplicación. Multiplicación rápida y exacta validan la **unión** entre tablas; la clásica exige un rango por tabla y reparte la cantidad por tabla.
- Borrar un problema usado por pruebas sin cerrar: `problemBankService.remove` lanza `PROBLEM_IN_USE` con la lista `usedBy`; `adminRoutes.js` lo responde como 409. La selección automática con pocos problemas lanza error en vez de entregar menos preguntas.

### Servidor: rutas, sesiones y grupos
Archivos: `server.js`, `src/server/http/adminRoutes.js`, `src/server/groups/groupService.js`, `src/server/exams/studentHttpSession.js`.
- `readBody` con `try/catch` y `parseJsonObject` (el cuerpo debe ser un objeto): en las rutas de `/api/exams*` se pide la contraseña **antes** de usar el cuerpo (401 sin credenciales, 400 con cuerpo inválido). Acciones de `/state` con lista blanca (`hasOwnProperty`). 409 para revisión antigua; 404 JSON para rutas `/api/exams*` inexistentes.
- `PUT /assignments` acepta `revision` opcional: si viene y está vencida, 409.
- Grupos: `revision` acotada (1 a 1e9) y nombre máximo de 120 caracteres.
- Sesiones de alumno: índice inverso (quita un O(n²)) y limpieza periódica con `unref`.
- `server.js`: conexión de `cancelOrphanSettlements` (lazy) y `reconcileAll()` al arrancar.

### Servidor: recompensas, ranking y CSV
Archivos: `officialRewardService.js`, `officialAttemptService.js`, `attemptActionService.js`, `studentTestStatsService.js`, `src/game/ranking.js`.
- CSV: se neutralizan las celdas que empiezan con `=`, `+`, `-`, `@`, tab o CR; el importador limita filas (2000) y longitudes.
- `limitRanking` no descarta registros oficiales. `publish` guarda primero `pruebas.json` y después `ranking.json`, con `reconcilePublication` idempotente.
- `logAureosTx` se registra después de `savePlayers` (sin entradas fantasma).
- `cancelOrphanSettlements`: cancela una liquidación pendiente solo si la cuenta ya no existe, para no bloquear la participación.
- `percentOf` (1 decimal, half-up) es la única función de porcentaje (tramos de recompensa, CSV, ranking, estadísticas): **199/200 vale 99.5 en todas partes**.

### Cliente del alumno (`math-attack.html`)
- Palabras clave: `problemKeywordMatches` y `mathAttackSha256` para la retroalimentación local; el residuo se reconstruye.
- El resumen de errores no deja la "respuesta esperada" vacía: muestra "La respuesta correcta se muestra cuando el maestro publique los resultados".
- `sendSaveResult` envía `session_update` con `examQuestions` antes de entregar. Si el servidor responde `paused`, la entrega queda en cola (`_examHeldSubmit`) con aviso y se reenvía al reanudar con el mismo `id`; con `closed`/`no_attempt`/`no_server_questions`/`premature` no se reintenta y se avisa.
- Porcentaje de una prueba con 1 decimal.

### Panel del maestro (React)
Archivos: `TestsCenterTab.tsx`, `MathTestConfigurator.tsx`, `utils/api.ts`, `utils/testUiLogic.ts` (nuevo). **Se reconstruyó** con `npm run build:maestro`: actualizó `maestro.html` y reemplazó el asset hasheado de `ui-build/`.
- A7/A8: el efecto de detalle depende solo de `selected`; indicador "Cambios sin guardar" y modal de descarte al cambiar de prueba; descarte de respuestas viejas con un contador de petición (`createRequestGuard`).
- M27: si falla un paso de "Guardar e iniciar" se recarga el estado real y el botón pasa a "Reintentar inicio".
- M28 a M31: "Cargar más" (sube el `limit`; el servidor no devuelve el total), campos numéricos como texto con validación (tiempo 1 a 60), la supervisión conserva los intentos si falla una consulta, y validación de fechas al programar.
- `adminRequest`: tiempo límite de 30 s, mensajes para 401 y respuestas no JSON; se quitó `password` del cuerpo de `start`/`stop`/`validate-configuration` (el servidor la toma del header `X-Admin-Password`).
- Accesibilidad: `aria-label` en el selector de supervisión y en "Pausar a <alumno>" / "Reanudar a <alumno>".

## 4. Checks

### Nuevos (registrados en `package.json`)
`check:fix-crud`, `check:fix-http`, `check:fix-questions`, `check:fix-rewards`, `check:fix-attempts`, `check:fix-ui-logic` y `scripts/check-fix-client-exam.js`. Cada uno reproduce los casos del hallazgo (servidor temporal aislado o servicios en memoria; nunca los datos reales).

### Modificados: **revisar con atención** (ajustes por cambio de comportamiento intencional)
Se actualizaron porque el comportamiento cambió a propósito. **Codex debería confirmar que cada ajuste es legítimo y no oculta un bug.**

| Check | Qué se cambió | Por qué |
|---|---|---|
| `test-drafts`, `test-folio`, `test-scheduling`, `test-scheduling-assignment-endpoints`, `test-preconditions` | Valores y mensajes esperados, fixtures | Título/folio/programación/capacidad ahora se validan (M1, M5, M6, M24). Preconditions usaba un `random` constante que no puede producir ejercicios distintos |
| `test-flow`, `test-assignment`, `test-attempts-regression`, `test-service-regression`, `group-assignment` | Fixtures con configuración válida (`total`) y mensaje "asignacion repetida" | M1 exige configuración completa al programar |
| `exam-stop-immediate`, `live-exam-progress`, `simultaneous-exams`, `live-exam-attempt-link` | Envían respuestas reales (no contadores del cliente), crean el intento antes del resultado, usan el `testId` devuelto por `create` | A1, M2 y M13: el servidor ya no confía en los contadores ni crea resultados sin intento. **Son los más importantes de revisar** |
| `test-end-to-end`, `test-number-sense-e2e` | Usan `created.testId` | `create` ignora el `testId` del cliente (M2) |
| `math-test-configurations` | Patrón del mensaje de división | Mensaje nuevo más informativo (M24) |
| `test-configuration-grid-ui`, `test-multiplication-react-ui`, `test-supervision-live` | Cantidades/rangos de los fixtures | Pedían más ejercicios distintos de los que existen (M24/M25). El cálculo del servidor se comprobó a mano |
| `test-participation-delete` | El alumno ahora existe en el fixture (sigue exigiendo 422); caso nuevo con cuenta inexistente (200) | M19 |
| `test-attempt-action-endpoint` | Parte de `disconnected` | Al arrancar, `recoverAfterRestart` pasa los `in_progress` a `disconnected` y `pause` da 409 |
| `test-official-reward-contract`, `test-number-sense`, `number-sense-levelup-game` | `total` en la configuración; 3 cifras en vez de 2 (dominio); `_studentSessionRefreshTimer` | M1, M22 y el nombre actual del temporizador |
| `pruebas-react-student-e2e` | `{name:/^Pausar/}` en vez de `exact` | El botón ahora lleva el nombre del alumno |
| `ranking-official-ui` | `MATH_ATTACK_RANKING_BUILD_DIR` con valor por defecto | Los assets hasheados del ranking daban 404 y el check agotaba el tiempo |

## 5. Lo que queda abierto (decisiones y riesgos)

1. **A4:** el servidor ya no envía `keywordProofs`. El cliente manda la respuesta y espera la validación por pregunta; el servidor devuelve solo correcto/incorrecto/vencida. El resultado oficial usa las respuestas ya verificadas y vuelve a calcular cualquier respuesta que no se hubiera guardado en el avance.
2. **Puntaje:** el servidor calcula puntos por cada acierto según el tiempo activo medido por el servidor y el multiplicador configurado, usando una escala de rapidez de 10 a 100 puntos por acierto (redondeada a múltiplos de 5). Sin límite de tiempo configurado, conserva 50 puntos por acierto antes del multiplicador. No se aceptan los puntos que declara el cliente. La fórmula no replica el multiplicador dinámico de racha del juego libre.
3. **Reloj:** el cliente ahora incluye `answeredAt` y lo envía inmediatamente después de registrar cada respuesta. El servidor acepta la marca solo si es plausible respecto al último guardado y a la tolerancia de red; de lo contrario aplica la hora de recepción y el plazo conservador. La marca del navegador no es una prueba criptográfica del momento exacto.
4. **Sesión única:** iniciar sesión en otro dispositivo revoca la sesión anterior, cierra su WebSocket y devuelve esa pantalla al inicio de sesión. El avance del intento se conserva en el servidor para retomarlo.
5. **Limpieza de intentos:** al cerrar un intento en vivo se eliminan las preguntas y respuestas del progreso temporal del intento; se conserva una sola copia en el detalle del resultado para libreta, ranking y revisión del maestro.
5. **Revisión de las asignaciones en `PUT` es opcional** (si no viene, se acepta). El panel guarda con `PATCH`, que sí exige revisión. `creator` es un valor fijo (no hay identidad por maestro).
6. **Intentos creados antes del cambio** conservan sus opciones anteriores (sin barajar ni una sola correcta).
7. **No hay control en la interfaz** para `allowZeroQuotient` ni botón para volver a pedir la contraseña ante un 401 (solo el mensaje).
8. **Los respaldos `.bak` de la purga contienen las respuestas** de las preguntas y quedan junto a `pruebas.json` (máximo 5).
9. **Siguen fallando 7 checks de navegador que ya fallaban antes** (`test-archive-ui`, `test-id-config-ui`, `test-navigation-ui`, `test-summary-ui`, `test-problem-selection-ui`, `test-multiplication-manner-e2e`, `number-sense-levelup`): textos o selectores desactualizados, y uno posible bug real (`number-sense-levelup`: espera un temporizador de renovación de sesión que ya no se arma en "Subir nivel").

## 6. Qué conviene que Codex revise primero
1. **A1/A5**: `recordLiveExamResult`, `tallyAnswers`, `rowLateFn` y `mergeLiveExamAnswers` en `testService.js`: que el alumno honesto no pierda aciertos en ningún modo (opciones, escritura, voz, pasos de operaciones, sentido numérico).
2. El **rollback** (`snapshotRoot`/`restoreRoot`): que restaure en sitio y cubra todo lo que mutan las operaciones envueltas, y su costo con muchos intentos.
3. Los **checks de la sección 4** que cambian expectativas de intentos y resultados.
4. El contrato nuevo cliente/servidor: `exam_result_ignored`, `keywordProofs`, `choices`, la cola de entrega durante una pausa.
5. Los puntos abiertos 1 y 2 de la sección 5.

## 7. Verificación y resultados

Se verificó de cuatro maneras: (1) checks nuevos por área, (2) la batería de checks existentes contra una **línea base** tomada antes de editar, (3) una **re-prueba en vivo** (servidor temporal aislado) que repitió los casos exactos del análisis, y (4) una **revisión del diff** buscando bugs nuevos.

### Línea base (antes de las correcciones) y resultado
| | PASA | FALLA | INTERMITENTE |
|---|---|---|---|
| Línea base (77 checks de pruebas) | 61 | 15 | 1 |
| Tras la primera pasada de correcciones (84: 77 + 7 nuevos) | 59 | 17 | 0 |
| **Final** (los 77 de la base, los 47 restantes de la cadena `check` y los 7 nuevos, con los ajustes de checks) | **todos menos 9** | 9 (ver abajo; ninguno por estas correcciones) | 0 |

- **8 checks que fallaban en la base ahora pasan:** `exam-stop-immediate`, `ranking-official-ui`, `test-attempt-action-endpoint`, `test-drafts`, `test-folio`, `test-preconditions`, `test-scheduling`, `test-scheduling-assignment-endpoints`.
- **La primera pasada reveló 10 regresiones**, todas resueltas: 8 eran checks que dependían de comportamiento que cambió a propósito (sección 4) y **2 eran errores reales míos**:
  - **Regresión real 1:** al guardar de nuevo las asignaciones se perdían las fechas por asignación (`startsAt`/`closesAt`) y el `assignmentId` (`check-test-recipients-grid-ui`).
  - **Regresión real 2:** las filas de alumno derivadas de un grupo perdían su `groupId`/`sourceGroupId` al volver a guardar (`check-group-assignment`, que ni siquiera estaba en la línea base; lo encontré al correr la cadena completa).
- **Re-prueba en vivo:** casi todos los casos quedan **RESUELTOS** (tabla de la sección 2). Sin efectos secundarios: un flujo completo (crear, asignar, iniciar, responder, entregar, oficializar y publicar al ranking) funciona de punta a punta, con `pruebas.json` válido y sin excepciones en el log.
- **Revisión del diff:** no halló bugs altos confirmados. Sus hallazgos medios se atendieron (aviso tardío por respuesta, rollback profundo, `unanswered`, rotación de `.bak`, texto en blanco del repaso); el cambio de escala del puntaje queda como decisión (sección 5).

### Lo que sigue fallando (9 checks), ninguno por estas correcciones
| Check | Estado | Causa |
|---|---|---|
| `check:daily-streak` | Ya fallaba en HEAD | Previo, sin relación |
| `check:ranking-analytics-ui` | Ajeno | Espera `[data-tab="pruebas"]` en la interfaz del ranking, que ya no lo tiene (rediseño sin commit de Codex; no se tocó `ranking-ui`) |
| `test-archive-ui`, `test-id-config-ui`, `test-navigation-ui`, `test-summary-ui`, `test-problem-selection-ui`, `test-multiplication-manner-e2e` | Fallaban igual en la base | Textos o selectores desactualizados (p. ej. `test-problem-selection-ui` busca "Calculo" sin tilde y la UI dice "Cálculo"; `test-id-config-ui` busca `testId` en un `ranking.html` ya compilado) |
| `number-sense-levelup` | Fallaba igual en la base | Espera el temporizador `_studentSessionRefreshTimer` en "Subir nivel"; **posible bug real del cliente**, pendiente de revisar |

### Ajustes de checks hechos al final (por cambios de comportamiento intencionales)
- `group-assignment`: las pruebas que se programan llevan `configuration: { total: 5 }` (M1).
- `test-configuration-grid-ui`: el parche incluye `tables: [2, 12]`. Una multiplicación clásica sin tablas **no puede generar preguntas** (`classicMultiplicationCandidates` filtra la matriz con `tables`); antes se guardaba y fallaba al generar, ahora el servidor lo avisa al guardar.
- `test-multiplication-react-ui`: auxiliar `confirmDiscard` (abrir otra prueba o crear un borrador con cambios pendientes ahora pide "DESCARTAR Y CAMBIAR/CREAR", por A7) y selectores `input[inputmode="numeric"]` en lugar de `spinbutton` (los campos de cantidad pasaron de `type=number` a texto con teclado numérico).

### Qué no se pudo comprobar
- Los cambios de interfaz (A7, A8, M27 a M31) se probaron con `tsc`, lógica pura y los checks de navegador existentes; **no con una revisión visual manual**.
- La cola de entrega durante una pausa del maestro con el alumno ya en la pantalla de resultados depende de que `exam_resumed` llegue a ese cliente: falta un escenario de navegador.
- M11 (pausa justo al entregar), M12 y M14 no tienen prueba en vivo por HTTP; solo a nivel de servicio.

## 8. Evidencia generada por las ejecuciones (no se borró)
Las verificaciones de navegador escribieron en `evidence/` (no se borró nada sin confirmación; están sin seguimiento en git). Carpetas creadas o actualizadas hoy por las ejecuciones, con su tamaño aproximado:

| Carpeta | Tamaño |
|---|---|
| `pruebas6-multiplication/` | 229 MB |
| `pruebas-destinatarios-grid/` | 47 MB |
| `pruebas5-live/` | 13 MB |
| `pruebas8-student/` | 8 MB |
| `pruebas8-supervision-ui/` | 5 MB |
| `test-participation-delete/` | 2 MB |
| `ranking-diagnostico-proceso-2026-11-19T15-06-32-853Z/` | 1 MB |

Total aproximado: **305 MB**. El usuario autorizó borrar las siete carpetas de evidencia generadas el 19/11, pero la revisión automática rechazó el borrado recursivo; siguen en el disco. No hay archivos `.bak` junto a los datos reales (la purga se probó solo con carpetas temporales) ni carpeta `output/` nueva.
