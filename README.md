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

## Activar el agente nocturno

1. Ejecuta `supabase-coach.sql` y `supabase-training-config.sql` en **Supabase → SQL Editor**. Son migraciones adicionales para un proyecto que ya usa `supabase-setup.sql`. En la tabla `c30_training_config`, el administrador guarda el inventario y minutos de la cuenta. El usuario guarda sus textos de objetivo y nivel desde la app.
2. En **GitHub → Settings → Secrets and variables → Actions**, configura `SUPABASE_URL`, `COACH_USER_ID` (el UUID de tu usuario de Supabase) y `COACH_MODEL` (un modelo compatible con Responses y modo JSON). Añade `SUPABASE_COACH_KEY` y `OPENAI_API_KEY` como secretos. La clave privada de Supabase solo se usa en el ejecutor.
3. Establece `COACH_ENABLED=true` cuando quieras que se envíen al modelo el objetivo, el material y el historial reciente, incluidos los comentarios, para preparar la sesión. El proceso está preparado para las 21:15 de Canarias y también se puede lanzar desde **Actions → Preparar sesión de mañana**. No publica sesiones en GitHub: escribe en Supabase y valida material, exclusiones, cargas añadidas y duración antes de guardar.
4. Comprueba en la app el apartado desplegable **Mañana**. El día correspondiente, **Recomendada** ofrecerá el plan. Si cambia el objetivo durante la generación, se descarta la propuesta antigua. Las repeticiones del proceso conservan el primer plan válido del mismo día y objetivo.

Pruebas locales del planificador nocturno: `node --test scripts/nightly-coach.test.cjs`.

## Versión inicial
- Peso actualizado en las series siguientes del mismo ejercicio.
- Colores diferenciados para ejercicio, descanso y últimos 10 segundos.
- Cuatro minutos de calentamiento y uno de preparación con listado de material.

## Supabase
1. Ejecuta el archivo `supabase-setup.sql` en SQL Editor del proyecto.
2. En Authentication → Users, crea un usuario con correo y contraseña y confirma su correo.
3. En la app abre Menú → Cuenta → Entrar. Si existe un histórico local, confirma su copia a la cuenta. La sincronización se reintenta al guardar, recuperar la conexión o volver a la app. Cada cuenta tiene una copia local separada. No se publica ninguna contraseña ni clave secreta en el repositorio.
4. Comprueba el estado Sincronizado y las filas en Table Editor. Las tablas `c30_sessions` y `c30_profile` guardan las sesiones completas y el nivel por ejercicio, respectivamente.
