# CALISTHENICS 30
Aplicación web de entrenamiento en casa. Sesiones de hasta 30 minutos, con calentamiento, preparación del material, series, descanso y registro local.

## Publicación
En Settings → Pages, seleccionar Deploy from a branch, main y /(root), y guardar. Abrir la dirección indicada por GitHub Pages en Safari y añadirla a la pantalla de inicio.

## Datos
El histórico y nivel se guardan en localStorage, no en GitHub. Si se inicia sesión, también se sincronizan con Supabase usando permisos RLS por usuario. La sección Histórico → Copia permite trasladarlos mediante JSON. El funcionamiento sin conexión requiere una primera visita con Internet. Los sonidos, bloqueo de pantalla y almacenamiento dependen del navegador. Los recordatorios diarios externos no están implementados.

## Planificación por objetivo

1. En **Menú → Mi objetivo**, elige una prioridad, si quieres mejorar o mantener, un ejercicio de referencia y el material disponible. Puedes indicar también una marca actual, una meta, un objetivo secundario y el tiempo de la sesión.
2. **Tu próxima sesión** muestra la propuesta y el motivo. El planificador local aplica reglas sobre el objetivo y el histórico. Una valoración exigente reduce las próximas repeticiones comparables. Una sesión parcial por falta de tiempo reduce el volumen previsto. Las sustituciones solo se incorporan automáticamente si encajan con el material, las exclusiones y la disciplina.
3. En **Resumen**, puedes añadir variantes, ejercicios omitidos, material usado y comentarios. Se guardan con la prescripción original y el registro de series. El texto libre queda disponible para revisión. El planificador local usa los campos estructurados y no llama a un modelo de IA.

## Archivos del entrenador

En **Menú → Archivos**, vincula una carpeta privada en un navegador compatible con File System Access. La app actualiza los archivos durante esa visita y guarda los datos en una subcarpeta separada por cuenta. En cualquier navegador puedes descargar cada archivo desde esa pantalla. El objetivo, las referencias y los archivos descargados son locales. **Histórico → Copia** incluye el objetivo y las referencias en la copia portátil.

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

Los identificadores válidos del catálogo están en `index.html`. Para probar la app localmente, sirve la carpeta con un servidor HTTP en `localhost` y ábrela en el navegador.

## Versión inicial
- Peso actualizado en las series siguientes del mismo ejercicio.
- Colores diferenciados para ejercicio, descanso y últimos 10 segundos.
- Cuatro minutos de calentamiento y uno de preparación con listado de material.

## Supabase
1. Ejecuta el archivo `supabase-setup.sql` en SQL Editor del proyecto.
2. En Authentication → Users, crea un usuario con correo y contraseña y confirma su correo.
3. En la app abre Menú → Cuenta → Entrar. Si existe un histórico local, confirma su copia a la cuenta. La sincronización se reintenta al guardar, recuperar la conexión o volver a la app. Cada cuenta tiene una copia local separada. No se publica ninguna contraseña ni clave secreta en el repositorio.
4. Comprueba el estado Sincronizado y las filas en Table Editor. Las tablas `c30_sessions` y `c30_profile` guardan las sesiones completas y el nivel por ejercicio, respectivamente.
