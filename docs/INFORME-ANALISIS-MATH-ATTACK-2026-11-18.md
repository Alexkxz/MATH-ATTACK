# Informe de análisis: `math-attack.html`

Fecha: 2026-11-18. Rama: `v2`. Es un análisis de solo lectura: no se cambió código.

- **Archivo:** unas 18,011 líneas y 1.2 MB.
  - CSS: líneas 11-3221.
  - HTML: líneas 3222-4770.
  - JS: líneas 4771-17917 y 17938-18004.
- **Método:**
  1. Un escaneo automático de funciones sin referencias.
  2. Cinco agentes de análisis: JS muerto, CSS muerto, bugs en la 1.ª mitad del JS, bugs en la 2.ª mitad del JS, y duplicación/rendimiento.
  3. Dos agentes verificadores que intentaron refutar cada hallazgo leyendo el código real y el servidor.
- **Qué incluye este informe:** solo lo **confirmado** o **parcial** después de esa verificación. Lo que resultó falso se indica al final.

---

## 1. Bugs confirmados (prioridad para corregir)

### Severidad alta

| # | Línea(s) | Problema | Escenario |
|---|---|---|---|
| B1 | 16819, 16157, 14913 (+ `esc()` 14745) | **XSS por nombre de jugador.** `lanUpdatePlayerList`, `renderLives` y `buildS3ColorPicker` meten `p.name` en `innerHTML` sin escapar. El servidor no filtra el nombre (server.js ~1895/1911). Además, `esc()` no escapa comillas. | Un invitado se llama `<img src=x onerror=...>` y ese código corre en el host y en todos los jugadores de la sala. |
| B2 | Cliente 6342/6492/7771; servidor `src/server/http/adminRoutes.js` ~525-538 | **`/api/players/sync` no pide autenticación.** Aplica `Math.max(aureos)` con solo un `id`. | Un alumno edita `localStorage` (`mathattack_aureos`), o manda un POST con el `id` de otro, y le infla los Áureos. |
| B3 | 16081 + 15938 (emisores 16284/16326, 12900/13204) | **Supervivencia descuenta 2 vidas por error.** El receptor recibe `survival_life` (ya descontada) y luego `ans:'wrong'`, que vuelve a restar. | Con 3 vidas, el rival aparece eliminado tras 2 errores y la partida se desincroniza. |
| B4 | 12931 → 13039 | **Literal corrupto `'Ã·'`** (bytes doblemente codificados) que nunca es igual a `'÷'`. | En un examen de división con residuo y error en la vertical, la respuesta no tiene formato "q r r", `submitWriteStandard` hace `return` sin marcarla y la pregunta queda atorada. |
| B5 | 14469-14478 → 12601 | **"Jugar de nuevo" tras una partida de Problemas truena.** `replayGame` no contempla `isProblemsGame()`, arma preguntas sin `keywords` y `q.keywords.some` lanza un TypeError. | Terminar Problemas y pulsar "Jugar de nuevo" o "Reiniciar" (13449). |

### Severidad media

| # | Línea(s) | Problema |
|---|---|---|
| B6 | 8150, 8375, 12690-12695 | Al terminar Congelar o Antídoto se reinicia `tickTimer` **aunque el modo sea "free" (sin tiempo)**. `handleTimeout` deja la pregunta bloqueada. |
| B7 | 8022, 8050 | **Lupa y 50/50 fallan en modo Inversa.** `parseInt("3 × 4")` da `3`, que no es `correctAns`. El 50/50 puede deshabilitar la opción correcta. |
| B8 | 6607, 9161, 9203 | El botón de prueba se queda **trabado en "Entrando a la prueba…"** si `handleExamStart` sale temprano (grado distinto) o si `applyPrueba` falla. No hay `catch` que lo restaure. |
| B9 | 6701-6740 | **El logout no llama `/api/student/logout`** ni limpia `_examActive`, `_pendingExamConfig` ni la clase `exam-active`. En un equipo compartido la cookie del alumno anterior sigue viva y `saveResultMessages.js` (35-36) puede acreditarle resultados y Áureos a la cuenta equivocada. |
| B10 | 12704-12712 | `tickTimer` resta 0.1 en cada `setInterval(100)`. Con la pestaña en segundo plano el navegador frena el intervalo y **el tiempo rinde hasta 10 veces más**. Es explotable en pruebas. Conviene calcularlo con `Date.now()`. |
| B11 | 15629, 13430 | `mpOnDisconnected` no limpia `timerIv`. La partida sigue corriendo oculta y al final `showResults` aparece encima del menú. |
| B12 | 11954-11957, 11930 | Con matriz, la división se arma sin `_divA` y la pregunta muestra **"undefined ÷ N"**. Solo pasa cuando no llegan preguntas del servidor. |
| B13 | 13718 | La expresión de división en Resultados sale invertida: "3 ÷ 4" en lugar de "12 ÷ 3". |
| B14 | 16086-16099 | En modo Robo con 3-4 jugadores, cada rival suma el 25 %, así que **se crean puntos de la nada**. |
| B15 | 11875-11890 | Si un POST falla, la cola `_numberSenseAnswerQueue` se rompe y todo el intento de "Subir nivel" falla sin reintento. |
| B16 | 10739 → 10765 | Literal corrupto `'Ã—'`. **El paso 2 de voz en Inversa con multiplicación nunca se acepta** (se puede saltar con "Saltar esta vez"). |
| B17 | 7759-7783 | La `doShopLogin` activa no llama `/api/student/auth` ni `reconnectAuthenticatedStudentSocket()`. El socket puede seguir con la identidad anterior. |

### Severidad baja

- **Literal `['+','?','?','?']` en 17360** (mojibake guardado como `?`). Contamina `selectedOps` y la configuración guardada (en 17306 está bien).
- **Color de invitados (15714, 15768):** `t.playerId===1` compara contra un String y nunca coincide. Además, todos los invitados toman `cfg.guestColor`.
- **Poderes desactivados (7824):** usa `_examActive` en lugar de `_examPlaythrough`, así que las partidas normales con una prueba pendiente pierden los poderes.
- **Socket de alumno (15407-15408):** el `onclose` del socket viejo puede poner en null el socket nuevo y dejar un socket huérfano. Falta comprobar `if(soloWS===ws)`.
- **Textos corruptos visibles:** 11137 (`'ðŸŽ¤ MicrÃ³fono desconectado'`) y 11889 (`'Inicia sesiÃ³n…'`).
- **Clave repetida en 10068/10071:** `sendSessionUpdate` tiene `timeLeft` duplicada y el `Math.round` no sirve.
- **Cuenta regresiva 3-2-1 (11272):** no se puede cancelar; un logout durante la cuenta igual arranca `initGame`.
- **`isBotMode` (9206, 7746):** no se reinicia en `applyPrueba` ni en la práctica desde la tienda. El camino para que importe es estrecho.
- **`selDiff`/`selAns`/`v2` (9823, 10367, 10408):** usan selectores globales que mezclan el estado de varias pantallas; por ejemplo, una dificultad elegida en `#s3DiffGrid` puede validar el paso 2.
- **`handleExamPause(true,'Conexión')` (15408):** el 2.º argumento se ignora y la pausa siempre dice "Maestro".
- **Skin `'durazno'` (11329/11333):** no existe en `AV_SKIN`, así que siempre se usa el color por defecto.
- **Música de fondo (`_bgStart`, 16907):** si `resume()` termina después de `stopBgMusic`, la música arranca de todos modos.
- **`lanDisconnect` (16825):** al salir voluntariamente muestra "No se pudo conectar…" porque no anula `onclose`.
- **Tiempo de prueba (6626):** `/api/student/tests` se pide cada 15 s, el panel parpadea en "Cargando pruebas…" y pierde el foco.
- **División entre cero (9216):** en preguntas de problemas con ÷, `Math.floor(a/b)` no cuida `b=0`.

---

## 2. Código obsoleto (sin uso), confirmado

Se verificó que nada lo llama: ni el HTML (`onclick`), ni plantillas, ni `window[...]`, ni los tests de `scripts/`, ni `maestro.html` o `src/`. Las únicas apariciones están en copias viejas dentro de `.runtime/`.

### JavaScript (unas 350 líneas)

| Función / variable | Líneas | Nota |
|---|---|---|
| `isOperationsDivisionMode` | 4968-4970 | |
| `buildColumnStepsDiv` | 5273-5291 | La división ya usa `buildDivisionVerticalState`. |
| `buildAlignedEditableDigitCells` y `buildEditableDigitCells` | 5470-5486 | La 2.ª solo la usa la 1.ª. |
| `detectServer` | 6208-6220 | La reemplazó `soloWS.onopen` más el timeout (15436/15455). |
| `toggleRegPanel` | 6385-6388 | |
| `showPinAccountOverlay`, `doAccountLogin`, `skipAccountLogin` y `_loginFromShop` (nunca declarada) | 6439-6477 | Todo el **overlay de PIN** está muerto: también su HTML (4699-4716) y su CSS (~1687). |
| `doShopLogin` (**1.ª versión**) | 6478-6503 | La pisa la declaración de 7759. Además usaba `#shopLoginOverlay`, que no existe en el DOM. |
| `setLocalInventory` | 6518-6520 | |
| `buyCosmetic` | 7706 | |
| `startDirPractice` | 7708-7757 | 50 líneas. |
| `rgbToHex` | 14918-14923 | |
| `s3SelQty` | 15279-15283 | |
| Bloque mojibake: `repairMojibakeValue`, `repairMojibakeNode`, `installMojibakeRepair`, `restoreQuestionMarkFallbacks` | **16946-17099** | Unas 150 líneas. El comentario de 17046 confirma que ya no se usa. Ya existe en `src/client/maestro/textHelpers.js`. |
| `_cdCyclePool` | 11587 | Se declara y nunca se lee. |
| `T0_BPM` | 16862 | |
| Redefiniciones: `CF_DATA` (13405/13410) y `MP_MODE_DESCS` (15642/15669) | | Se pueden borrar las primeras asignaciones. |
| Rama inalcanzable en `s3SelAns` | 15187-15191 | |
| Doble escritura de `botBox.innerHTML` | 13629 | El `setTimeout(0)` sobrescribe la primera. |

### CSS (unas 90 líneas, más reglas que quedan pisadas)

- **Selectores sin uso:**
  - `.mp-maxp-btn` (64-68).
  - Pestañas y elección LAN antiguas: `.mp-tabs`, `.mp-tab`, `.mp-choice*` (1113-1131).
  - `.mp-code-big`, `.mp-digits`, `.mp-ip-*`, `.mp-btn-row` (1135-1159).
  - `.player-tag` (78-79, 258-260, 1840, 1871).
  - `.qty-grid` (107).
  - `.borrow-mark/old/new` (431-452).
  - `.t-my-next-match` (1288-1292).
  - `.shop-x`, `.shop-balance*`, `.shop-no-account`, `.shop-item-inv`.
  - `.power-dock-sub/help`.
  - `.workspace-range-pair`, `.game-ranking-top`.
- **Reglas totalmente pisadas** por otra posterior con la misma especificidad (18 casos), por ejemplo:
  - tienda inline 2159-2170 (la pisan 2177-2221);
  - `.avatar-profile-layout` 2195 y 2200 (las pisan 3175 y 3204);
  - `@media(min-width:821px)` 2518-2520;
  - `#powerDock` 2817 y 2873.
- **2.º bloque `<style>` (3120-3221):** es una capa de parches (28 selectores repetidos). Conviene fundirlo con el 1.º, igual que el 3.º bloque (`annIn`).

### SVG y keyframes duplicados (unos 12 KB)

- 15 íconos SVG idénticos se repiten 2 a 4 veces entre la configuración local y la online, por ejemplo `_kea`, `_kme`, `_kha`, `_kex`, `_kta` (×4), `_kwr` (×3) y `_kop*`.
- Cada copia trae su propio `<style>@keyframes`, y en la práctica ese `<style>` es **global**: si alguien edita solo una copia, la última definición gana en todas.
- Propuesta: keyframes una sola vez en el CSS y `<symbol>`/`<use>` para los íconos.

---

## 3. Optimización y duplicación

| Prioridad | Qué | Dónde | Ahorro aprox. | Riesgo |
|---|---|---|---|---|
| Alta | **Avatar en línea duplicado.** `buildAvatarSVG` ya delega en `window.MATH_ATTACK_AVATAR_RENDERER`, así que la copia en línea solo es respaldo. **Los catálogos difieren**: en línea `cat` cuesta 45 (`unlockId:'animal_cat'`) y en el módulo compartido `cat`/`bluey` son `free:true`. Hay que decidir cuál vale, ponerlo en el módulo y quitar la copia. | 6753-7366 | unas 590 líneas | Medio |
| Alta | **Configuración local y online duplicadas.** `selAns/s3SelAns`, `selDiff/s3SelDiff`, `selManner/s3SelManner`, `selTblMode/s3SelTblMode`, `buildTP/tp*` y `onRange*/onQpt*` frente a sus versiones `s3*`. Se pueden unir en un `selectOption(btn,ctx)` con contexto `{prefix, validate, guard}` y generar los grids desde datos. | JS 10361-10404 frente a 15179-15317; HTML 3469-3845 frente a 3848-4096 | unas 300 líneas | Medio-alto (los tests `check:*-ui` dependen de los ids y `onclick` actuales) |
| Media | **Generadores de preguntas.** `buildQ`, `buildQRandom` y `buildQSeeded` repiten lógica, y la rama de división de `buildQSeeded` está copiada dos veces. Se pueden unir en `buildQuestions({rng,manner})`. | 12015-12180 | unas 60 líneas | Medio |
| Media | **Helpers repetidos:** `localStorage.setItem(PLAYER_KEY,…)` aparece 26 veces (crear `persistPlayer()`); hay 30 `fetch` sin función envoltorio (crear `apiJson()`); `clearInterval(timerIv);timerIv=setInterval(...)` aparece 9 veces (crear `resumeTimer()`, que además arregla B6). | Varios | unas 80 líneas | Bajo |
| Media | **Red y sondeo:** `/api/ranking` se descarga **completo** y se filtra por nombre en el cliente (17145, 17826), lo que también es un problema de privacidad. `ensureProblemBankLoaded` nunca guarda en caché (17134). `sendSessionUpdate` serializa todo cada 2 s (10079). `list_rooms` cada 3 s sigue durante la partida. | | | Bajo |
| Baja | Dos `AudioContext` (16855 y 17975), tres funciones de toast distintas, el botón "¡Comenzar!" duplicado y una escala de z-index caótica (9999, 12010, 1100…). | | | Bajo |
| Baja | **Pasar a módulos:** `questionGen.js` (funciones puras, se pueden probar con Node), `verticalNotebook.js`, `audio.js`, `api.js` y `storage.js`, con el patrón UMD de `tableRanges.js`. | | | Medio |

---

## 4. Hallazgos descartados o corregidos en la verificación

- **"El modo sin servidor nunca funciona":** falso en la práctica. `detectServer` está muerta, pero el timeout de 15455 sí llama a `onServerResult(false)` correctamente.
- **"`doShopLogin` descarta los Áureos por `pName`":** falso. `handleAureosEarned` compara primero por `accountPlayerId`.
- **"El avatar en línea es código muerto":** parcial. Se usa como respaldo; el problema real es la diferencia de catálogos.
- **"Hay un MutationObserver de mojibake activo":** falso. No hay ninguno activo, así que hoy no cuesta rendimiento; solo es código muerto.

---

## 5. Orden sugerido de trabajo

1. **Seguridad:**
   - B1: escapar los nombres en el cliente (ampliar `esc()` para que escape `"` y `'`) y limitar o filtrar `playerName` en el servidor.
   - B2: proteger o eliminar `/api/players/sync`.
   - B9: hacer logout real.
2. **Literales corruptos:** cambiar `'Ã·'` y `'Ã—'` por `'÷'` y `'×'` (10739, 12931, 13697), corregir los textos de 11137 y 11889 y el arreglo de 17360. Añadir esos casos a `npm run check:mojibake`.
3. **Bugs de juego:** B3 (Supervivencia), B5 (`replayGame`), B6/B10 (timer), B7, B8 y B11.
4. **Limpieza de código muerto** en un commit aparte: JS, overlay de PIN, CSS sin uso y bloque mojibake.
5. **Refactor:** primero el avatar, luego unificar la configuración local y online.

### Estado tras la primera ronda de correcciones (revisada el 2026-11-18)

- **Corregidos y verificados en el código:**
  - B1: `esc()` ahora escapa comillas y se usa en 16157, 16819 y 14913.
  - B2: `/api/players/sync` (server.js ~1159) exige una sesión de alumno válida, rechaza `id` ajenos (403) e ignora el saldo que manda el cliente: solo devuelve el saldo del servidor. El handler viejo de `adminRoutes.js` se eliminó.
  - El saldo en la interfaz ahora sale de `getWalletBalance()` (6514): las cuentas del servidor usan el saldo real y el local solo aplica a perfiles sin cuenta.
  - B6 completo: Escudo y Segunda oportunidad usan `resumeQuestionTimerIfNeeded()`.
  - Textos visibles 11139 y 11891 corregidos.
  - B3: Supervivencia ya no descuenta doble.
  - B4: comparación de `÷` en 12931.
  - B9: el logout llama a `/api/student/logout` y limpia el estado de examen.
  - B10: el temporizador calcula el tiempo con `Date.now()`.
  - B16: `'×'` en 10739.
  - Literal de 13697.
- **Detalle menor:** Congelar y Antídoto (8160, 8385) siguen con su propia condición `timeLimit>0` en lugar de `resumeQuestionTimerIfNeeded()`. Funciona porque los modos sin tiempo ponen `timeLimit=0`, pero conviene unificarlo.
- **Corregidos en la segunda ronda (revisados el 2026-11-18):**
  - B5 (`replayGame` reinicia el estado de Problemas, línea ~14492) y B11 (`mpOnDisconnected` detiene `timerIv` y `countdownIv`, línea ~15659): verificados en el código.
  - B7 (Lupa y 50/50 en Inversa) y B8 (botón de pruebas): Codex los reportó corregidos, **yo no los verifiqué en el código**.
  - B12: la división con matriz se arma con la forma canónica (`table` divisor, `_divA` dividendo) y quita duplicados bien (~11974).
  - B13: en Resultados se revisa `_divA` antes que `a` y `b` (~13742).
  - B14: Robo con 3 o 4 jugadores. El reparto del botín se hace en el servidor (`src/server/ws/stealSettlement.js`, reparto 9/8/8 sobre 25). **No lo verifiqué en ejecución**: solo pasó `check:steal-power`, y `check-steal-settlement.js` quedó sin correr.
  - B15: "Subir nivel" reintenta cada respuesta hasta 3 veces y trata el 409 con `expected` como éxito (server.js ~927).
  - B17: `doShopLogin` cierra la sesión del servidor si falla la validación.
  - Literal `['+','?','?','?']` de ~17387 corregido, y división entre cero en Problemas (~9237).
  - Limpieza parcial de código muerto (bloque mojibake, primera `doShopLogin`, `rgbToHex`, `s3SelQty`, `_cdCyclePool` y reglas CSS). Siguen el overlay de PIN y otras 9 funciones sin uso.
  - Catálogo de avatares: el Gato cuesta 45 Áureos en el módulo compartido (`avatarRenderer.js:205`); el accesorio "Gatito" conserva 30.
- **Detalle menor:** Congelar y Antídoto (8160, 8385) siguen con su propia condición `timeLimit>0` en lugar de `resumeQuestionTimerIfNeeded()`. Funciona porque los modos sin tiempo ponen `timeLimit=0`, pero conviene unificarlo.
- **Pendientes:** B7 y B8 por verificar, los bugs de severidad baja, el resto del código muerto, el refactor de avatar y de configuración local/online, y la vulnerabilidad de la sección siguiente.
- **`check:ui`** ya pasa: Codex actualizó el test del ranking.
- **Checks que fallan y no dependen de estos cambios:** `check:daily-streak` (falla también en HEAD) y el tramo `check-multiplayer-browser-modes` del check de salas (intermitente en HEAD y en el árbol actual; se atoran pestañas en la cuenta regresiva).

### Vulnerabilidad previa: acreditar Áureos y logros por nombre sin sesión

- **Qué pasa:** un WebSocket sin sesión de alumno puede enviar `save_result` con el nombre de otro alumno y el servidor acredita Áureos, logros y partidas a esa cuenta.
- **Causa:** `resolveAccountPlayer` ([src/identity.js](../src/identity.js)) llama a `resolveCanonicalPlayer` con `{id, name}`, y cuando el mensaje no trae ID busca la ficha por nombre. Se usa en `handleSaveResult` ([src/server/ws/saveResultMessages.js](../src/server/ws/saveResultMessages.js)).
- **Evidencia:** `scripts/check-save-result-identity.js` (sin registrar en `package.json`). Una cuenta de 100 Áureos pasa a 158 (8 de recompensa más 50 del logro `perfect`) con un socket anónimo. Ocurre igual en HEAD y en el árbol actual, así que **ya existía antes de los cambios de Codex**.
- **Relacionado:** el respaldo por nombre que Codex agregó en `handleSaveResult` quedó sustituido por una búsqueda con el ID de la sesión autenticada (`ws._studentAccountPlayerId` resuelto con el mapa de identidades legadas). Con eso, las cuentas autenticadas con ID antiguo ahora se acreditan al guardar el resultado. En HEAD no se acreditaban, por eso el check de salas pasó de esperar 199 y 70 a 249 y 120 (se suma el logro `perfect`, +50).
- **Otra vía sin probar:** el segundo jugador de un duelo local (`localDuelSecondary`) se resuelve con un ID que manda el cliente.
- **Estado: cerrada (revisada el 2026-11-18).** Codex implementó el cambio y lo verifiqué:
  - `handleSaveResult` acredita Áureos, logros y partidas solo a la cuenta del socket autenticado (`ws._studentAccountPlayerId`). Nunca busca por nombre ni por un ID del mensaje.
  - Los resultados de invitados y del segundo jugador de un duelo local no acreditan ninguna cuenta.
  - La sesión HTTP dura 30 minutos y el cliente la renueva cada 10; al volver a abrir la app intenta renovarla.
  - `scripts/check-save-result-identity.js` (ya registrado como `check:save-result-identity`) comprueba el ataque y el caso legítimo.
- **Limitaciones que quedan:** un invitado aún puede aparecer en el ranking con el nombre que escribió (no cobra en ninguna cuenta), y el segundo jugador de un duelo local solo recibe recompensas si se autentica.

### Cierre de sesión por inactividad: sala de espera sin proteger (corregido)

- **Qué pasaba:** la sesión se cierra tras 3 minutos sin actividad en los menús, pero `studentSessionIsProtected()` (math-attack.html ~6664) solo protegía el juego, la espera de resultados online y los guardados pendientes. Un anfitrión esperando jugadores en su sala sin tocar nada terminaba en la pantalla de login, y el servidor mandaba `host_left` a los invitados, así que la sala de los demás se deshacía.
- **Corrección (reglas actuales):**
  - **Menús:** aviso a los 2 minutos sin actividad y cierre de sesión a los 3.
  - **Esperando en una sala (anfitrión en `#lanHosting` o invitado en `#lanGuestWait`):** aviso a los 4 minutos y cierre a los 5. El aviso dice "¿Sigues ahí? Mueve el cursor o toca la pantalla para seguir esperando en la sala" y muestra la cuenta regresiva de 60 s.
  - **Cualquier actividad** (cursor, teclas, toques, scroll) cancela el aviso y reinicia el conteo.
  - **Sin límite:** juego en curso, cuenta regresiva, espera de resultados online, guardados pendientes y prueba anunciada o en curso (`_examActive && !_examDone`).
  - Constantes: `STUDENT_SESSION_IDLE_MS` (3 min), `STUDENT_SESSION_ROOM_IDLE_MS` (5 min) y `STUDENT_SESSION_WARNING_LEAD_MS` (1 min) en math-attack.html ~6660.
- **Verificación:** `check:student-idle-protection` (nuevo): menús (sin aviso antes de los 2 min, aviso a los 2, cancelación con el cursor, cierre a los 3) y sala con anfitrión e invitado (sin aviso a los 3.5 min, aviso a los 4.5, el cursor cancela el del anfitrión, cierre del invitado y luego del anfitrión a los 5.5). `check:aureos-game-flow` también pasa. Captura del aviso en 360 px y 1280 px: cabe completo, sin encimarse ni generar scroll horizontal.
- **Pendiente:** un alumno con una prueba anunciada que nunca la inicie no será desconectado por inactividad, y mientras la página siga abierta su sesión se renueva cada 10 minutos. Si eso es un problema (equipo compartido), habría que fijar un tope de espera para la prueba. La cuenta regresiva y la espera de la prueba están protegidas por lectura del código, sin prueba propia en navegador.

Antes y después de cada paso, verificar con `npm run check`, `check:syntax`, `check:mojibake`, `check:individual-ui`, `check:desktop-all-screens`, `check:multiplayer-simulated-games` y `check:exam-write-mode-ui`.
