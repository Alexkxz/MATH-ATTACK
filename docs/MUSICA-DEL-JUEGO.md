# Música del juego

La música de fondo cambia según la pestaña del escritorio del alumno. Las pistas se generan por código (sin archivos de terceros) y se repiten sin cortes.

## Qué suena y dónde

| Pista | Archivo | Suena en | Carácter |
|---|---|---|---|
| `menu` | `assets/math-attack-menu-theme.wav` | Acceso, Inicio, Pruebas, Misiones, Ranking personal, Tienda y Perfil | Calmada: 90 BPM, Do mayor, 64 s |
| `challenge` | `assets/math-attack-challenge-theme.wav` | **Modo Cálculo Mental, Operaciones y Problemas** (la misma para las tres) | Reto activo y optimista: 126 BPM, Sol mayor / Mi menor, 61 s |
| `duel` | `assets/math-attack-duel-theme.wav` | **Duelo** | Tensa y pesada: 112 BPM, Re menor, 51 s |
| `online` | `assets/math-attack-battle-theme.wav` | **Multijugador** | Batalla de acción: 144 BPM, La menor, 53 s |

## Cómo funciona en el cliente (`math-attack.html`)

- `workspaceMusicTrackForLocation()` decide la pista a partir de las clases de `#studentWorkspace` y, para Cálculo Mental y Duelo (que comparten el asistente de configuración), de `workspaceDynamicState.mode`.
- `workspaceMusicSyncTrack()` hace un fundido cruzado de 0.7 s al cambiar de pestaña. Se ejecuta desde un `MutationObserver` sobre las clases del escritorio y al final de `workspaceDynamicStart()`.
- La pista del menú es el `<audio id="workspaceBackgroundMusic">` del HTML. Las demás se crean y se descargan al entrar por primera vez a su sección (el navegador las guarda 24 h).
- El volumen de todas es `WORKSPACE_MUSIC_VOLUME` (0.75). Para subirlo o bajarlo, cambiar esa constante.
- El botón ♪ del escritorio y el de la pantalla de acceso activan y apagan la música; la preferencia se guarda en `localStorage` (`math-attack-background-music`). Al empezar una partida la música se detiene y, al volver, retoma la pista de la pestaña actual.

## Música durante la partida

Se genera en el navegador (`TRACKS` en `math-attack.html`): Arcade, Épico, Funky, Misterioso y Turbo. La pista se elige en Ajustes y queda guardada en ese dispositivo. Melodía, bajo y acompañamiento comparten un ciclo en múltiplos de 8 tiempos. El interruptor "Música" de Ajustes apaga solo esta; el botón ♪ apaga la de menús.

## Servidor (`server.js`)

El servidor solo entrega los archivos de una lista cerrada (`MENU_MUSIC_FILES`), con `Content-Length`, `Accept-Ranges` y respuestas `206`. Así el navegador conoce la duración y no descarga cada archivo varias veces. **Si agregas una pista, agrégala también a esa lista.**

## Regenerar las pistas

```
npm run music:build
```

Cada pista tiene su script (`scripts/create-*-theme.js`) y comparten el motor `scripts/lib/music-engine.js`. Son deterministas: la misma entrada produce el mismo archivo, byte a byte. Las pistas pesan entre 4.3 y 5.4 MB (estéreo, 22 050 Hz, 16 bits); el nivel medio de cada una está en -25 a -27 dBFS y el volumen final lo fija el cliente.

## Verificación

- `npm run check:workspace-music` recorre todas las pestañas con un alumno real y comprueba que suene una sola pista, la correcta y a volumen 0.75; también cambios rápidos, apagar y encender, y que el servidor entregue tamaño y rangos.
- `npm run check:ui` comprueba que el HTML apunta a la pista del menú.

## Limitación

Las pistas se validaron con mediciones (duración, empalme del bucle, nivel, recortes, estéreo y reparto de frecuencias) y con pruebas de reproducción en navegador, pero no por oído. Si algo suena mal, se corrige en el script de esa pista (acordes, melodías y niveles están al principio de cada uno).
