# Guía rápida de Firebase — SECRET LOVE (Plan Gratuito Spark)

El código de conexión ya está configurado en [`js/firebase-config.js`](js/firebase-config.js) para tu proyecto **`secret-love-e6a5a`**. Solo realiza estos 3 pasos una vez en [Firebase Console](https://console.firebase.google.com/):

## 1. Activar Authentication (Acceso del Panel Admin)
1. Abre tu proyecto **`secret-love-e6a5a`**.
2. En el menú lateral ve a **Compilación → Authentication → Comenzar**.
3. En **Proveedores de acceso**, habilita **Correo electrónico/contraseña** (solo la primera opción) y haz clic en **Guardar**.
4. Ve a la pestaña **Users** → **Agregar usuario** y crea la cuenta de la propietaria (correo + contraseña segura). Con esa cuenta iniciarás sesión en `admin.html`.

## 2. Crear Cloud Firestore y aplicar Reglas de Seguridad
1. En el menú lateral ve a **Compilación → Firestore Database → Crear base de datos**.
2. Elige la ubicación más cercana (ej. `southamerica-east1` o `us-central1`) e inicia en **Modo de producción**.
3. Abre la pestaña **Reglas**, reemplaza el contenido con el de [`firestore.rules`](firestore.rules) y haz clic en **Publicar**:
   - Lectura pública (`allow read: if true`) para mostrar el catálogo a tus clientas.
   - Escritura protegida (`allow write: if request.auth != null`) únicamente para tu usuario autenticado.

## 3. Primera configuración desde `admin.html`
1. Inicia sesión en `admin.html` con tu correo y contraseña.
2. Ve a **Configuración** y guarda tu **número de WhatsApp** (ej. `59171234567`), eslogan, frase secundaria y mensaje de discreción.
3. Crea tus categorías activas y sube tus primeras prendas (hasta 3 fotografías por prenda, comprimidas automáticamente en el navegador).

> **Nota:** No necesitas habilitar Firebase Storage ni agregar tarjeta de crédito; las fotografías optimizadas (máx. 800 px, calidad 0.78) se almacenan directamente en Firestore dentro del plan gratuito Spark.
