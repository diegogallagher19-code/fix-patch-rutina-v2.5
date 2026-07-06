# Mi Rutina — arquitectura modular + sistema de notificaciones

## Cómo correrla
Es una PWA estática. Sirve la carpeta con cualquier servidor HTTP (no abras
`index.html` con doble clic — los módulos ES y el service worker necesitan
`http://` o `https://`, `file://` no funciona):

```bash
npx serve .
# o
python3 -m http.server 8080
```

Luego entra desde el navegador (para probar notificaciones en iPhone, agrega
la app a la pantalla de inicio desde Safari).

## Publicarla en GitHub Pages (queda online, sin servidor local)

Como es una PWA 100% estática, GitHub Pages la sirve gratis por `https://`
(soluciona de paso lo de `file://` de arriba: nunca más hace falta abrir un
servidor a mano). No requiere build ni configuración extra.

**Opción A — sin usar la terminal:**

1. Entra a [github.com/new](https://github.com/new), crea un repositorio
   (puede ser público o privado) y **no** marques "Add a README".
2. Dentro del repo recién creado, click en **Add file → Upload files** y
   arrastra *todo el contenido* de esta carpeta (incluida la subcarpeta
   `icons/` y `js/` completa) — no arrastres la carpeta en sí, sino lo que
   tiene adentro, para que `index.html` quede en la raíz del repo.
3. Click en **Commit changes**.
4. Ve a **Settings → Pages**, en "Source" elige **Deploy from a branch**,
   rama `main` y carpeta `/ (root)`, y guarda.
5. Espera uno o dos minutos y la app queda online en:
   `https://<tu-usuario>.github.io/<nombre-del-repo>/`

**Opción B — con git:**

```bash
cd mi-rutina
git init
git add -A
git commit -m "Mi Rutina v2.5.0"
git branch -M main
git remote add origin https://github.com/<tu-usuario>/<nombre-del-repo>.git
git push -u origin main
```

Luego activa Pages igual que en el paso 4 de la Opción A.

**Actualizar la app más adelante:** cuando cambies algo, sube los archivos
de nuevo (Opción A) o haz `git add -A && git commit -m "..." && git push`
(Opción B). Como el service worker usa `SW_VERSION` para invalidar el
caché (ver `sw.js`), acuérdate de subir esa constante en cada cambio para
que a los usuarios les llegue la versión nueva.

## Estructura

```
index.html
manifest.json
sw.js                      ← service worker (necesario para notificaciones en 2do plano)
icons/                     ← iconos placeholder, reemplázalos por los tuyos
js/
  app.js                   ← arranque + router de pantallas
  config.js                ← constantes compartidas (CONFIG, días, uid, fmtCLP...)
  state.js                 ← estado central de la app (perfil, horario, rutinas, etc.)
  services/
    storageService.js      ← wrapper de localStorage
    notificationService.js ← el servicio de notificaciones pedido
    alarmService.js         ← encapsula la lógica de "alarmas" sobre notificationService
    weatherService.js
    mealService.js
    cloudService.js         ← sync opcional con Supabase (antes vivía suelto en el HTML)
    progressService.js      ← streaks, cumplimiento, racha, objetivos
  widgets/
    progressWidget.js       ← panel de progreso por categoría (barras + %)
    streakWidget.js         ← racha / objetivos / semana
    weeklyWidget.js         ← barras de cumplimiento por rango
    budgetWidget.js         ← mini presupuesto + tortas
  ui/
    dashboard.js  (Inicio)
    calendar.js   (Agenda: vista Lista de siempre + el nuevo editor visual)
    scheduleEditor.js (V2.5.0 · editor visual: línea de tiempo con arrastre, grilla semanal, copiar día)
    budget.js     (Presupuesto)
    stats.js      (Estadísticas — pantalla nueva)
    settings.js   (Ajustes: notificaciones, rutina diaria, personalizadas, nube)
    onboarding.js
    modal.js
  utils/
    charts.js               ← barras/tortas SVG reutilizados
```

## notificationService.js

Toda la app pasa por acá en vez de llamar `new Notification(...)` directamente:

```js
import * as notificationService from './services/notificationService.js';

notificationService.requestPermission();
notificationService.scheduleNotification({
  category: 'entrenamiento',
  title: 'Entrenamiento',
  body: 'Hoy toca Muay Thai en 30 minutos',
  time: '17:30',
  days: ['Martes'],
});
notificationService.cancelNotification(id);
notificationService.cancelAll('entrenamiento');
notificationService.showInstantNotification('Mi Rutina', 'Recordatorio manual');
```

Funciones: `requestPermission()`, `hasPermission()`, `isSupported()`,
`scheduleNotification(entry)`, `cancelNotification(id)`, `cancelAll(category?)`,
`showInstantNotification(title, body, opts?)`, `listScheduled(category?)`,
`startScheduler()` / `stopScheduler()`.

Por debajo agenda las notificaciones en localStorage y corre un chequeo cada
30s comparando la hora actual contra lo agendado (igual que hacía el
`checkScheduleForNotifications` original, pero reutilizable y sin tocar el DOM).

## alarmService.js

Es la capa que sabe traducir tu estado de la app (horario, rutinas, comidas,
entrenamientos, recordatorios personalizados) en llamadas a
`notificationService`. Se llama `alarmService.syncFromState(state)` cada vez
que cambia algo relevante (agregas una actividad, activas notificaciones,
editas la rutina diaria, etc.) y reconstruye todo lo agendado desde cero.

Como se explica en el comentario del archivo: en una PWA de iPhone no se
pueden crear alarmas reales que despierten el teléfono como la app Reloj,
así que esta capa usa notificaciones locales por ahora, pero queda aislada
para que el día de mañana (push real, integración nativa) solo haya que
tocar este archivo.

## Las 4 categorías de notificaciones

1. Rutina — Ajustes → "Rutina diaria": despertar, limpiar, estudiar, dormir.
   Cada una con su hora editable y un switch para activarla/desactivarla.
2. Comidas — se generan automáticamente desde tu Agenda (cualquier
   actividad tipo "Comida").
3. Entrenamiento — también viene de tu Agenda (tipo "Entrenamiento"), pero
   el aviso se dispara 30 minutos antes ("Hoy toca Muay Thai").
4. Personalizadas — Ajustes → "Personalizadas": el usuario crea sus propios
   recordatorios con título, mensaje, hora y días.

## Pantalla de Estadísticas

Arriba, un resumen rápido estilo el mockup pedido: "Hoy" con el % general y
el desglose por Rutina / Alimentación / Entrenamiento / Presupuesto,
"Últimos 30 días", "Mejor racha" y "Objetivos cumplidos". Debajo se mantiene
el detalle completo que ya tenía la app (gráficos de barras, tortas de
presupuesto, logros y análisis).

## V2.5.0 · Editor visual de rutinas (js/ui/scheduleEditor.js)

La Agenda ahora tiene dos vistas, con un botón arriba para cambiar entre
ellas ("📋 Lista" / "🗓️ Editor visual"). La vista Lista es exactamente la
de siempre, sin ningún cambio. La vista Editor abre por defecto y tiene dos
sub-vistas:

- **Día** — línea de tiempo vertical de un solo día. Cada actividad es un
  bloque que se arrastra verticalmente para cambiar la hora, tiene un
  tirador abajo para arrastrar y cambiar la duración, un ícono 📄 para
  duplicarla y un ícono ✕ para eliminarla (con "Deshacer" por 5 segundos).
  Tocar el bloque sin arrastrar abre el modal completo de editar de
  siempre (tipo, prioridad, días, recordatorio), que ahora también tiene
  un botón para eliminar.
- **Semana** — los 7 días en columnas, de un vistazo, sin arrastre (en un
  teléfono, 7 columnas angostas no dan margen para arrastrar entre días
  sin errores). Tocar un bloque abre el mismo modal completo, donde sí se
  puede cambiar de día con precisión.

**"Copiar día"** (el botón 🔁 junto al selector Día/Semana) es el
equivalente de "copiar semana" en una app que no tiene semanas distintas,
solo un horario recurrente: clona todas las actividades del día actual
hacia otro(s) día(s) elegido(s), reemplazando o agregando a lo que ya
tenga el día de destino.

## Notas

- `js/config.js` tiene el mismo bloque CONFIG (Supabase / VAPID) que antes
  vivía al final del HTML — sigue funcionando 100% local si lo dejas vacío.
- Los íconos en `icons/` son placeholders generados para que el manifest y
  el apple-touch-icon no rompan; reemplázalos por el arte real cuando quieras.
