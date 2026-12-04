# Informe: pestaña Pruebas del panel del maestro

Fecha: 2026-11-19. Rama: `v2`. Análisis de solo lectura y pruebas en servidores temporales aislados: no se modificó código ni datos reales.

## 1. Cómo se hizo

`maestro.html` es solo el cascarón (1.5 KB). La pestaña Pruebas vive en la app React (`src/client/maestro/react-app/src/components/`) y en los servicios `src/server/exams/`, así que se revisó esa parte con **7 agentes en paralelo**:

| # | Agente | Qué revisó |
|---|---|---|
| 1 | Interfaz React | `TestsCenterTab`, `MathTestConfigurator`, estado, formularios, errores |
| 2 | Servidor: alta, edición y programación | `testService`, `testModel`, `testStore`, validación, asignaciones, grupos |
| 3 | Flujo del alumno y supervisión | intentos, reanudar, reloj, filtración de respuestas |
| 4 | Calificación y recompensas | puntajes, Áureos, ranking, CSV |
| 5 | Modos de prueba y banco de problemas | generación de preguntas y validación |
| 6 | Prueba en vivo de la API | servidor temporal, 60+ casos borde y autenticación |
| 7 | Línea base de checks | corre los checks existentes de pruebas, de uno en uno |

**Niveles de confianza que uso abajo:**
- **Reproducido**: lo ejecuté yo, o un agente ejecutándolo en un servidor temporal, y se vio el fallo.
- **Verificado en código**: lo leí yo mismo y coincide con lo reportado.
- **Reportado**: un agente lo leyó en el código y trazó el camino, pero yo no lo revisé.
- **Probable**: depende de algo que no se pudo comprobar.

## 2. Resumen

Hay **8 problemas de prioridad alta**, unos 30 de prioridad media y varios menores. Lo más importante:

1. **El alumno decide su propio puntaje.** El servidor acepta los aciertos y el puntaje que manda el navegador.
2. **Un error de captura "envenena" el servidor.** Un título vacío deja todas las operaciones siguientes fallando hasta reiniciar.
3. **Un cuerpo `null` sin contraseña cuelga la petición** y produce una excepción no controlada.
4. **La respuesta correcta de los problemas de palabras clave viaja al navegador del alumno.**
5. **El servidor no valida el reloj.** Una prueba de 10 minutos se puede entregar a los 30.
6. **Se puede iniciar una prueba con configuración inválida.**
7. **El maestro pierde lo que está editando** al cambiar de panel.
8. **Una respuesta lenta puede guardar los datos de otra prueba.**

Lo que **sí está bien** (probado): todos los endpoints de pruebas exigen contraseña de maestro (401 sin ella), un alumno no puede ver ni responder el intento de otro, 20 pruebas creadas a la vez se guardaron bien, una entrega repetida no duplica el resultado, y los cuerpos de 5 MB o los JSON inválidos se rechazan.

---

## 3. Prioridad alta

### A1. El alumno decide su propio puntaje: *Verificado en código (dos agentes y yo)*
**Dónde:** `src/server/exams/testService.js`, `recordLiveExamResult` (~líneas 281-318).

**Qué pasa:** al entregar la prueba, el servidor guarda `correct`, `incorrect`, `timeout` y `score` tal como llegan en el mensaje del alumno. Lo único que compara es que `total` coincida con el número de preguntas.

**Ejemplo:** Ana tiene una prueba de 10 preguntas y no contesta ninguna. Abre las herramientas del navegador y envía por el WebSocket `{ total: 10, correct: 10, score: 999999 }`. El servidor responde "ok" y Ana queda con 100 % y ese puntaje, que alimenta el ranking y las recompensas oficiales. También acepta `correct: 15` con `total: 10` (150 %) o valores negativos.

**Solución:** calcular `correct`, `incorrect` y `timeout` en el servidor a partir de las respuestas que ya guarda (`progress.answers`), ignorar el `score` del cliente y acotar `0 ≤ correct ≤ total`.

### A2. Un error de captura deja el servidor inservible: *Reproducido*
**Dónde:** `testService.js:75` (`update`), `testModel.js:18` (`applyRevision`), `testStore.js` (`validateRoot` al guardar).

**Qué pasa:** `update` cambia la prueba en memoria **antes** de comprobar el título. Si el título es inválido, el guardado se rechaza (422) pero el cambio en memoria ya quedó. A partir de ahí **todos** los guardados vuelven a fallar.

**Ejemplo (probado):** el maestro borra el nombre de una prueba y guarda. Recibe "title obligatorio". Después intenta crear otra prueba normal: "title obligatorio". Y otra vez, igual. No hay forma de recuperarse sin reiniciar el servidor, y mientras tanto los alumnos tampoco pueden iniciar ni guardar intentos. El archivo en disco no cambia, así que se pierde lo hecho desde ese momento.

**Solución:** validar el título y la descripción antes de modificar nada, y trabajar sobre una copia que solo reemplaza a la real si el guardado tiene éxito (o deshacer el cambio si falla).

### A3. Un cuerpo `null` sin contraseña cuelga la petición: *Reproducido*
**Dónde:** `server.js`, rutas de `/api/exams` (el cuerpo se desestructura antes de comprobar la contraseña).

**Qué pasa:** `POST /api/exams` con cuerpo `null`, **sin cabecera de contraseña**, nunca responde. El servidor registra `Excepción no capturada: Cannot destructure property 'testId' of 'data' as it is null`. Lo mismo pasa con PATCH, PUT y DELETE. En mi corrida el servidor siguió atendiendo, pero el agente observó otra corrida en la que dejó de responder.

**Ejemplo:** cualquiera en la red del aula, sin ser maestro, manda un solo POST con `null` y deja una conexión colgada; con varias repetidas se puede degradar el servidor durante la clase.

**Solución:** después de `JSON.parse`, comprobar que el cuerpo es un objeto, pedir la contraseña **antes** de usarlo y envolver los callbacks en `try/catch` que respondan 400.

### A4. La respuesta correcta de "palabras clave" viaja al alumno: *Verificado en código*
**Dónde:** `studentTestFlowService.js:421` (`publicQuestion` copia `q.keywords`) y `:428` (la respuesta se valida contra esa misma lista).

**Ejemplo:** en un problema "Ana tenía 5 manzanas y le dieron 3 más" con palabras clave `["le dieron", "más"]`, el alumno abre la pestaña Red del navegador y ve exactamente las palabras que el servidor acepta como correctas. En divisiones con residuo, `remainder` también revela la mitad de la respuesta.

**Solución:** no enviar `keywords` ni `remainder` al cliente; validar la respuesta solo en el servidor.

### A5. El servidor no valida el reloj: *Reportado*
**Dónde:** `testService.js` ~240 (`answerStudentQuestion`, `finishStudentAttempt`) y las rutas en vivo.

**Ejemplo:** la prueba dura 10 minutos. El alumno congela el cronómetro de su pantalla (o responde desde otro dispositivo) y entrega a los 30 minutos; el servidor lo acepta como si fuera a tiempo.

**Solución:** al responder y al entregar, calcular el tiempo transcurrido con el reloj del servidor y marcar como `timeout` lo que llegue fuera de plazo.

### A6. Se puede iniciar una prueba con configuración inválida: *Reproducido (agente 6)*
**Dónde:** `testService.js` (`start`).

**Ejemplo (probado):** un borrador con `total: 0` se rechaza al **programar** (422), pero al **iniciar** (`/state` con `start`) devuelve 200 y queda `active`. Un alumno entraría a una prueba vacía.

**Solución:** ejecutar la misma validación completa en `start`.

### A7. Cambiar de panel borra lo que el maestro está editando: *Reportado*
**Dónde:** `TestsCenterTab.tsx:163` (el efecto de carga depende de `pane`).

**Ejemplo:** el maestro cambia el nombre, las operaciones y los alumnos en "Configurar", pulsa "Supervisar" para mirar algo y vuelve. El borrador se reemplazó por lo que había en el servidor, sin aviso.

**Solución:** cargar solo cuando cambia la prueba seleccionada, o avisar si hay cambios sin guardar.

### A8. Una respuesta lenta puede guardar los datos de otra prueba: *Reportado*
**Dónde:** `TestsCenterTab.tsx:160-163` (`loadDetails` y `loadAttempts` no comprueban que la prueba siga seleccionada).

**Ejemplo:** el maestro abre la prueba A y enseguida la B. La respuesta lenta de A llega después y su configuración aparece bajo B. Si pulsa "Guardar borrador", se envía un PATCH a B con el contenido de A: **corrompe la prueba B**. Lo mismo ocurre con la lista de intentos, que se consulta cada 1 a 5 segundos.

**Solución:** descartar respuestas cuya prueba ya no es la seleccionada (contador de petición o `AbortController`).

---

## 4. Prioridad media

### Servidor: validación y estados
| # | Problema | Ejemplo | Solución | Confianza |
|---|---|---|---|---|
| M1 | **Configuración débil al crear y programar** (`testValidation`). | Se guarda y se programa `opsConfig.add.qty = -1` o `'abc'`; una configuración vacía `{}` también se programa. | Validar cantidades como enteros 1-250 y exigir configuración completa al programar e iniciar. | Reproducido (agente 6) |
| M2 | **Alta de pruebas acepta cualquier campo** (`testModel.js:9`, `server.js:1363`). | `POST /api/exams { revision: 999999999, creator: "<uuid ajeno>", description: "x" × 1.9 MB }` crea la prueba con esa revisión, creador falso y descripción gigante. | Lista blanca de campos y límite de descripción. | Reportado |
| M3 | **Asignaciones sin validar y sin control de revisión** (`testService.js:320`, `server.js:1366`). | Dos maestros guardan a la vez y uno pisa al otro; `startsAt: "basura"` queda guardado. | Aceptar solo `targetType`, `groupId`, `accountPlayerId`; exigir `revision`. | Reportado |
| M4 | **Quitar asignaciones con la prueba activa expulsa a alumnos a media prueba.** | El maestro quita a Ana de la lista mientras responde: su siguiente respuesta da 403 "alumno no elegible" y pierde el intento. | Rechazar (409) el cambio si hay intentos abiertos de los alumnos retirados. | Reproducido (agente 6) |
| M5 | **Folios duplicados** (`nextFolio` ignora las archivadas, `create` acepta `folio`). | Se archiva la prueba 0003 y se crea otra: ambas tienen folio 0003 y el alumno busca por folio. | Comprobar unicidad contra todas, también las archivadas. | Reportado |
| M6 | **Programar con fechas pasadas.** | `startsAt: 2020-01-01` hace que la prueba pase a `active` al instante; con `closesAt` pasado, a `closed`. También acepta el año 9999. | Rechazar o pedir confirmación si `startsAt` ya pasó y acotar el año. | Reproducido (agente 6) |
| M7 | **`purge-finished` deja huérfanos y no hace respaldo** (`testService.js:186-201`). | Se borran respuestas y auditoría de las pruebas finalizadas de forma irreversible; los registros oficiales y de recompensas quedan apuntando a intentos que ya no existen. | Respaldar `pruebas.json` antes y limpiar o marcar los huérfanos. | Reportado |
| M8 | **Una lectura escribe en disco** (`get()` y `list()` llaman a `evaluateAvailability`, que persiste). | Con muchas pruebas, cada consulta reescribe el JSON completo; un GET puede fallar por un error de escritura. | Separar la lectura de la actualización de estados. | Reportado |

### Servidor: flujo del alumno
| # | Problema | Ejemplo | Solución | Confianza |
|---|---|---|---|---|
| M9 | **Varios intentos con `allowedAttempts = 1`.** | Repetir `POST /attempts` devuelve 201 con otro `attemptId` cada vez; quedan intentos huérfanos. | Devolver el intento abierto o 409. | Reproducido (agente 6) |
| M10 | **Entregar cierra el intento sin exigir todas las respuestas.** | Responde 1 de 20 y entrega: queda `finished` y consume el intento. | Contar las no respondidas como `timeout` o rechazar. | Reportado |
| M11 | **Resultado descartado si el intento está pausado o desconectado.** | El maestro pausa justo cuando el alumno entrega; la entrega se ignora y el intento sigue "en curso". | Responder con error explícito y que el cliente reintente (hay que verificar el cliente). | Probable |
| M12 | **Dos dispositivos comparten el mismo intento.** | Un compañero dicta respuestas desde otro dispositivo; gana la primera de cada pregunta. | Un `clientId` activo por intento. | Reportado |
| M13 | **Un resultado puede crearse sin haber iniciado la prueba** (`testService.js:313-318`). | Un cliente que nunca inició envía `finished: true, total: 1, correct: 1` y obtiene intento y resultado "terminados". | Rechazar si no existe un intento previo con preguntas del servidor. | Reportado |
| M14 | **Intentos "en curso" para siempre** si el alumno no vuelve y el maestro no detiene la prueba. | Aparecen "en vivo" en supervisión días después. | Barrido que cierre los huérfanos. | Probable |

### Calificación, ranking y recompensas
| # | Problema | Ejemplo | Solución | Confianza |
|---|---|---|---|---|
| M15 | **Exportar el ranking a CSV permite inyectar fórmulas** (`ranking.js:176-188`). | Un alumno se llama `=HYPERLINK("http://sitio","Click")`; al abrir el CSV en Excel se evalúa. | Anteponer `'` a textos que empiecen con `=`, `+`, `-`, `@`. | Reportado |
| M16 | **Publicar una prueba oficial borra en silencio el registro 500 del ranking** (`officialAttemptService.js:49`, `.slice(0,500)`). | Con 500 registros, el más antiguo desaparece aunque sea de otra prueba. | Recortar solo los no oficiales. | Reportado |
| M17 | **El ranking y las pruebas se guardan en dos archivos sin atomicidad** (`officialAttemptService.js:49`). | Si el proceso cae entre ambas escrituras, se puede borrar una participación cuyo resultado ya es visible en el ranking. | Guardar primero `pruebas.json` y reconciliar al iniciar. | Reportado |
| M18 | **Pago de recompensa: entrada fantasma en el registro de Áureos** (`officialRewardService.js:212-229`). | Si falla `savePlayers`, el saldo se restaura pero `aureosLog.json` conserva la entrada; al reintentar se registra dos veces (el saldo sí queda bien). | Registrar el log después de guardar. | Reportado |
| M19 | **Una recompensa pendiente de un alumno borrado bloquea la participación** (`officialRewardService.js:182`). | El alumno se borra y se recrea; su liquidación queda `pending` y esa participación no se puede modificar ni borrar. | Permitir cancelar la liquidación si el alumno ya no existe. | Reportado |
| M20 | **Porcentajes sin redondear de forma uniforme.** | 199/200 = 99.5 %: una pantalla muestra 100 % y el tramo de recompensa usa 99.5. | Una sola función de porcentaje. | Reportado |

### Modos de prueba y banco de problemas
| # | Problema | Ejemplo | Solución | Confianza |
|---|---|---|---|---|
| M21 | **División con residuo con dividendo menor que el divisor** (`studentTestFlowService.js:323-330`). | Sale "12 ÷ 57 = 0 resto 12". | Elegir el dividendo mayor o igual al divisor. | Reportado |
| M22 | **Sentido numérico repite números** (`:412`). | Escritura de 2 cifras con 50 preguntas: unos 12 repetidos. | Muestrear sin reemplazo y validar la cantidad. | Reportado |
| M23 | **Problemas de palabras clave con más de una opción correcta.** | 148 de 201 problemas tienen más de una palabra clave dentro de las 4 opciones; con 4 palabras clave todas son correctas. | Una sola correcta por pregunta o aceptar cualquiera. | Reportado |
| M24 | **Capacidad validada tarde.** | "Suma de 1 cifra, 100 preguntas, sin repetir" (solo hay 81) se guarda y falla recién al activar. | Validar la capacidad al guardar. | Reportado |
| M25 | **Multiplicación: tablas sin rango se ignoran; el reparto por tabla no se garantiza.** | Tablas [2, 3] con rango solo para la 2: la tabla 3 no genera nada. | Exigir un rango por tabla y repartir la cantidad. | Reportado |
| M26 | **Borrar un problema del banco rompe pruebas que lo seleccionaron.** | La prueba falla al guardar o genera menos preguntas en silencio. | Avisar o bloquear al borrar un problema en uso. | Probable |

### Interfaz
| # | Problema | Ejemplo | Solución | Confianza |
|---|---|---|---|---|
| M27 | **"Guardar e iniciar" no es atómico** (`TestsCenterTab.tsx:213`). | Falla el último paso: la prueba queda activa pero el juego no arrancó. | Reconciliar con el servidor y ofrecer "reintentar inicio". | Reportado |
| M28 | **La lista trae solo 100 pruebas y 100 intentos** (`:159-161`). | Con más de 100, las antiguas no aparecen y faltan alumnos en supervisión, sin aviso. | Paginar o mostrar "100 de N". | Reportado |
| M29 | **El campo "tiempo total" no se puede borrar ni validar** (`:347`). | Al vaciar el campo guarda 0 pero la pantalla muestra 10; se acepta 999, -5 o 1.5. | Validar entero 1-60. | Reportado |
| M30 | **Un error de red momentáneo vacía la supervisión** (`:161`). | En plena prueba, la lista de intentos se queda en "sin intentos" y parpadea. | Conservar los datos anteriores y mostrar "reintentando". | Reportado |
| M31 | **Programar con fecha pasada no se detecta en el cliente** (`:219`). | Ver M6. | Validar en el cliente. | Reportado |

---

## 5. Prioridad baja
- `state` con `action: "__proto__"` devuelve un mensaje interno ("testService[method] is not a function"); usar `hasOwnProperty`.
- Códigos HTTP inconsistentes (422 donde corresponde 409); un `GET` a una ruta inexistente responde `200 {"status":"ok"}`.
- `adminRequest` sin tiempo límite: con la red caída el botón queda en "Procesando…" para siempre; un 401 solo muestra "Error 401".
- Sesiones de alumno: la limpieza solo ocurre al crear otra (`studentHttpSession.js`), y `numberSenseAttempts` solo se purga al crear otra evaluación.
- El orden "reciente" usa `Date.parse` sin desempate (`studentTestStatsService.js:25-29`).
- Una revisión de grupo enorme (`revision: 1e15`) bloquea las siguientes ediciones del grupo (probable).
- `frozenProblems` se acepta del cliente sin revalidar el contenido (solo lo puede mandar un maestro).
- Accesibilidad: el `<select>` de supervisión y algunos botones ("Pausar") no dicen a qué alumno pertenecen.
- La contraseña del maestro se envía en el cuerpo del `start` además de la cabecera.
- `title` enviado por el cliente se ignora sin error (se fuerza al folio); no se detectan nombres repetidos.
- La descripción de la prueba no tiene límite en el servidor (el de 2000 caracteres solo aplica dentro de `configuration`).

## 6. Límites de esta revisión
- Los agentes **no cubrieron todo**: no se leyeron `TestModesEditor`, `ProblemSelectionPicker`, `TestRewardsEditor` ni `achievements.js`, tampoco el importador de CSV, los WebSockets de examen a fondo, ni las pruebas con grupos reales.
- La interfaz se revisó **leyendo el código**, no con un navegador. Los hallazgos A7, A8 y M27 a M31 no se reprodujeron en pantalla.
- Reproduje yo A2 y A3, y verifiqué en código A1 y A4. El resto son lecturas de los agentes (marcadas "Reportado") o pruebas en vivo del agente 6.
- Los hallazgos que dependen del cliente del alumno (M11, M14) requieren revisar `math-attack.html`.

## 7. Orden sugerido de corrección
1. **Servidor, seguridad e integridad (A1, A2, A3, A4, A5, A6, M13):** son las que permiten hacer trampa o dejar el sistema inservible. Cada una con un check que reproduzca el caso.
2. **Interfaz (A7, A8, M27, M29, M30):** evitan que el maestro pierda trabajo. Un `useRef` con un contador de petición resuelve A7 y A8.
3. **Validación de configuración (M1, M2, M3, M5, M6, M24):** una lista blanca de campos y la misma validación en crear, programar e iniciar.
4. **Flujo del alumno (M9 a M12, M14):** un intento abierto por alumno, entrega que cuenta sin responder como `timeout`, barrido de huérfanos.
5. **Calidad de las preguntas (M21 a M26):** corregir la división con residuo, sentido numérico sin repeticiones y un acierto único en palabras clave.
6. **Ranking y recompensas (M15 a M20):** CSV seguro y no descartar registros del ranking.

## 8. Línea base de checks existentes

*Pendiente: se completa con el resultado del agente 7.*
