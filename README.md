# CALISTHENICS 30
Aplicación web de entrenamiento en casa. Sesiones de hasta 30 minutos, con calentamiento, preparación del material, series, descanso y registro local.

## Publicación
En Settings → Pages, seleccionar Deploy from a branch, main y /(root), y guardar. Abrir la dirección indicada por GitHub Pages en Safari y añadirla a la pantalla de inicio.

## Datos
El histórico y nivel se guardan en localStorage, no en GitHub. Si se inicia sesión, también se sincronizan con Supabase usando permisos RLS por usuario. La sección Histórico → Copia permite trasladarlos mediante JSON. El funcionamiento sin conexión requiere una primera visita con Internet. Los sonidos, bloqueo de pantalla y almacenamiento dependen del navegador. Los recordatorios diarios externos no están implementados.

## Versión inicial
- Peso actualizado en las series siguientes del mismo ejercicio.
- Colores diferenciados para ejercicio, descanso y últimos 10 segundos.
- Cuatro minutos de calentamiento y uno de preparación con listado de material.

## Supabase
1. Ejecuta el archivo `supabase-setup.sql` en SQL Editor del proyecto.
2. En Authentication → Users, crea un usuario con correo y contraseña y confirma su correo.
3. En la app abre Menú → Cuenta → Entrar. Si existe un histórico local, confirma su copia a la cuenta. La sincronización se reintenta al guardar, recuperar la conexión o volver a la app. Cada cuenta tiene una copia local separada. No se publica ninguna contraseña ni clave secreta en el repositorio.
4. Comprueba el estado Sincronizado y las filas en Table Editor. Las tablas `c30_sessions` y `c30_profile` guardan las sesiones completas y el nivel por ejercicio, respectivamente.
