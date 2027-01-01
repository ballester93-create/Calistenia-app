# CALISTHENICS 30
Aplicación web de entrenamiento en casa. Sesiones de hasta 30 minutos, con calentamiento, preparación del material, series, descanso y registro local.

## Publicación
En Settings → Pages, seleccionar Deploy from a branch, main y /(root), y guardar. Abrir la dirección indicada por GitHub Pages en Safari y añadirla a la pantalla de inicio.

## Datos
El histórico y nivel se guardan en localStorage, no en GitHub. Si se inicia sesión, también se sincronizan con Supabase usando permisos RLS por usuario. La sección Histórico → Copia permite trasladarlos mediante JSON. El funcionamiento sin conexión requiere una primera visita con Internet. Los sonidos, bloqueo de pantalla y almacenamiento dependen del navegador. Los recordatorios diarios externos no están implementados.

## Planificación por objetivo

1. En **Menú → Mi objetivo**, escribe con tus palabras qué quieres conseguir y cómo es tu nivel actual. El inventario y los minutos por sesión vienen del perfil privado de Supabase.
2. El selector de inicio permite elegir **Recomendada** o una rutina concreta. La recomendación usa la propuesta del día guardada en Supabase. Si todavía no hay una, aplica reglas locales. Consulta el material desplegando **Material** en la sesión.
3. Las sesiones del agente admiten bloques independientes, con rondas y descansos propios, cardio continuo y días de descanso. Durante un ejercicio puedes seleccionar una variante compatible si existe. El registro guarda el ejercicio propuesto y el que hiciste realmente.
4. Al terminar solo se pide el esfuerzo y un comentario opcional. La app conserva el plan, las series y el tiempo automáticamente. El agente nocturno dispone del comentario cuando el historial se ha sincronizado.

## Archivos del entrenador

**Menú → Archivos** ofrece copias locales. Las sesiones se sincronizan con Supabase. Tras aplicar la migración del entrenador, también se sincronizan el objetivo y las referencias, y la app lee de Supabase los planes fechados que escribe el agente. Los YAML no intervienen en el proceso nocturno.

- `goals.yaml`, `athlete.yaml` y `material.yaml` guardan el objetivo, el nivel, las exclusiones y el material disponible.
- `tests.json` conserva las marcas de referencia anotadas al actualizar el objetivo.
- `plan.yaml` contiene la propuesta vigente. Cada `sessions/AAAA-MM-DD.yaml` reúne las sesiones de ese día. Una sesión iniciada se escribe primero con su plan y luego se actualiza con el resultado. Los entrenamientos anteriores mantienen los datos que la app ya tenía.

Los archivos YAML usan notación JSON válida en YAML 1.2. Un agente externo puede leerlos y devolver una propuesta desde **Archivos → Propuesta de un agente**. La app valida duración, catálogo, exclusiones y material antes de aceptarla. La propuesta se usa para la próxima sesión y se consume al guardarla. El intercambio es manual.

Formato de propuesta (`reps` indica segundos en los ejercicios cronometrados):

```json
{
  "why": "Practicamos dominadas con la carga registrada la última vez.",
  "minutes": 20,
  "rounds": 2,
  "rest": 60,
  "blocks": [[{"k": "pull", "reps": 4, "kg": 0}, {"k": "pushup", "reps": 6, "kg": 0}]]
}
```

Los identificadores válidos del catálogo están en `catalog.js`. Una propuesta admite también un día de descanso o bloques con valores independientes de `rounds`, `rest`, `between` y `exercises`. Para probar la app localmente, sirve la carpeta con un servidor HTTP en `localhost` y ábrela en el navegador.

## Agente nocturno desde Codex Desktop

La tarea local de Codex usa la suscripción de ChatGPT. Supabase es el almacén de la cuenta y de los planes.

1. Prepara las tablas públicas con `supabase-setup.sql`, `supabase-coach.sql`, `supabase-training-config.sql` y `supabase-codex.sql`. El administrador de Supabase guarda los minutos y el inventario de la cuenta, y vincula la credencial local cifrada al usuario autorizado. El usuario guarda el objetivo y el nivel en la app.
2. Prueba `node --use-env-proxy scripts/codex-coach.cjs check` desde el proyecto local. La tarea necesita acceso al dominio de Supabase y mantener el ordenador y Codex Desktop abiertos a la hora programada.
3. La tarea lee el contexto autorizado con `read`, valida la propuesta y la envía con `publish`. Una propuesta válida para mañana aparece en **Mañana** y pasa a **Recomendada** ese día. Para cada fecha y versión del objetivo se conserva la primera propuesta guardada.

Pruebas locales: `node --test scripts/coach.test.cjs`.

## Versión inicial
- Peso actualizado en las series siguientes del mismo ejercicio.
- Colores diferenciados para ejercicio, descanso y últimos 10 segundos.
- Cuatro minutos de calentamiento y uno de preparación con listado de material.

## Supabase
1. Ejecuta el archivo `supabase-setup.sql` en SQL Editor del proyecto.
2. En Authentication → Users, crea un usuario con correo y contraseña y confirma su correo.
3. En la app abre Menú → Cuenta → Entrar. Si existe un histórico local, confirma su copia a la cuenta. La sincronización se reintenta al guardar, recuperar la conexión o volver a la app. Cada cuenta tiene una copia local separada. No se publica ninguna contraseña ni clave secreta en el repositorio.
4. Comprueba el estado Sincronizado y las filas en Table Editor. Las tablas `c30_sessions` y `c30_profile` guardan las sesiones completas y el nivel por ejercicio, respectivamente.

## Aviso de entrenamiento

En **Menú → Cuenta**, pulsa **Activar aviso de las 06:30** y permite las notificaciones. El aviso usa la hora de Canarias y se activa por dispositivo. En iPhone, instala la app desde Safari en la pantalla de inicio y ábrela desde allí. Los días de descanso y las sesiones ya completadas quedan fuera del aviso.

Para desplegarlo, aplica `supabase-reminders.sql` después de `supabase-coach.sql` y despliega `supabase/functions/c30-training-reminder/index.ts` como función de Supabase con el nombre `c30-training-reminder`. Desactiva la verificación JWT del gateway para esta función. La consulta de la clave pública es anónima y el envío solo acepta la credencial privada del cron, guardada en Vault. Publica también los cambios del sitio en GitHub Pages.
