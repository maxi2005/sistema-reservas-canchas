# Configuración de Firebase para SportBook

## 🚀 Pasos para configurar Firebase

### 1. Crear proyecto en Firebase Console
1. Ve a [https://console.firebase.google.com/](https://console.firebase.google.com/)
2. Haz clic en "Agregar proyecto"
3. Nombre del proyecto: `SportBook-App`
4. Habilita Google Analytics (opcional)
5. Haz clic en "Crear proyecto"

### 2. Configurar Autenticación
1. En el menú izquierdo, ve a **Authentication**
2. Haz clic en "Comenzar"
3. Selecciona **Email/Contraseña**
4. Actívala y haz clic en "Guardar"
5. También puedes activar otros métodos como Google, Facebook, etc.

### 3. Configurar Firestore Database
1. En el menú izquierdo, ve a **Firestore Database**
2. Haz clic en "Crear base de datos"
3. Selecciona **Iniciar en modo de prueba** (para desarrollo)
4. Elige una ubicación para tus datos (ej: us-central1)
5. Haz clic en "Habilitar"

### 4. Obtener las credenciales de Firebase
1. En el menú izquierdo, ve a **Configuración del proyecto** (ícono de engranaje)
2. Ve a **General**
3. En la sección "Tus apps", haz clic en el ícono de Web (`</>`)
4. Nombre de la app: `SportBook Web`
5. Haz clic en "Registrar app"
6. Copia el objeto `firebaseConfig`

### 5. Actualizar el archivo de configuración
Reemplaza el contenido de `app/config/firebase.ts` con tus credenciales:

```typescript
const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_AUTH_DOMAIN",
  projectId: "TU_PROJECT_ID",
  storageBucket: "TU_STORAGE_BUCKET",
  messagingSenderId: "TU_MESSAGING_SENDER_ID",
  appId: "TU_APP_ID"
};
```

### 6. Reglas de seguridad de Firestore
En Firebase Console > Firestore Database > Reglas, reemplaza con:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Usuarios solo pueden acceder a sus propios datos
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Usuarios solo pueden acceder a sus propias reservas
    match /bookings/{bookingId} {
      allow read, write: if request.auth != null && 
        request.auth.uid == resource.data.userId;
      allow create: if request.auth != null && 
        request.auth.uid == request.resource.data.userId;
    }
    
    // Las canchas son de solo lectura para todos los usuarios autenticados
    match /courts/{courtId} {
      allow read: if request.auth != null;
    }
  }
}
```

### 7. Instalar dependencias de Firebase
Ejecuta en tu terminal:
```bash
npm install firebase
```

### 8. Estructura de datos en Firestore

#### Colección `users`
```javascript
{
  "userId": {
    "email": "usuario@ejemplo.com",
    "name": "Nombre del Usuario",
    "phone": "04141234567",
    "createdAt": timestamp,
    "updatedAt": timestamp
  }
}
```

#### Colección `bookings`
```javascript
{
  "bookingId": {
    "userId": "userId_del_usuario",
    "courtName": "Padel Urbe",
    "courtNumber": "Cancha 1",
    "date": "15/03/2026 | 6:00 PM",
    "time": "1.5 Horas",
    "price": 0,
    "status": "upcoming",
    "image": image_url,
    "studentData": {
      "nombre": "Luis Eduardo Pérez Martinez",
      "cedula": "12345678",
      "carrera": "Ingeniería informática",
      "semestre": "5to trimestre",
      "email": "luis@correo.com",
      "telefono": "04141234567"
    },
    "createdAt": timestamp,
    "updatedAt": timestamp
  }
}
```

#### Colección `courts`
```javascript
{
  "courtId": {
    "name": "Padel Urbe",
    "location": "Universidad URBE",
    "description": "Canchas universitarias de alto rendimiento.",
    "price": 0,
    "isFree": true,
    "image": "image_url",
    "createdAt": timestamp,
    "updatedAt": timestamp
  }
}
```

## 🔧 Funcionalidades implementadas

### ✅ Autenticación
- Registro de usuarios con email y contraseña
- Inicio de sesión
- Recuperación de contraseña
- Manejo de estado de autenticación

### ✅ Base de Datos
- Creación y gestión de perfiles de usuario
- Sistema de reservas completo
- Gestión de canchas
- Sincronización en tiempo real

### ✅ Contextos de React
- `AuthProvider`: Manejo de autenticación
- `BookingProvider`: Gestión de reservas
- `ProfileProvider`: Datos del perfil

## 🚀 Siguientes pasos

1. **Configura tu proyecto Firebase** siguiendo los pasos anteriores
2. **Actualiza las credenciales** en `app/config/firebase.ts`
3. **Prueba la autenticación** en la app
4. **Verifica las reservas** en Firestore Console
5. **Ajusta las reglas de seguridad** según necesites

## Cuenta de administrador (validar pagos y reservas pendientes)

1. Crea el usuario en **Firebase Authentication** (correo y contraseña), o usa uno ya existente.
2. En **Firestore** abre la colección `users` y el documento cuyo ID sea el **UID** de ese usuario (el mismo que aparece en Authentication).
3. Añade el campo **`role`** (tipo string) con valor **`admin`**. Si el documento no existe, créalo con `role: "admin"` y, si quieres, `email` igual al del login.
4. Copia y **publica** en la consola las reglas del archivo **`FIRESTORE_RULES.txt`** del proyecto (impiden que alguien se asigne `admin` solo desde la app).
5. Al iniciar sesión con esa cuenta, la app mostrará **únicamente** el panel de administración (aprobar / rechazar reservas con pago pendiente). **Salir** cierra la sesión.

## 📱 Flujo completo de la app

1. **Registro**: Usuario se registra → se crea en Authentication y Firestore
2. **Login**: Usuario inicia sesión → se obtiene su perfil
3. **Reservas**: Usuario reserva → se guarda en su colección de bookings
4. **Historial**: Usuario ve sus reservas → se filtran por userId
5. **Recuperación**: Usuario olvida contraseña → se envía email de reset

## 🛠️ Troubleshooting

### Error "Cannot find module 'firebase'"
- Asegúrate de haber instalado: `npm install firebase`
- Reinicia el servidor de desarrollo

### Error de permisos en Firestore
- Verifica las reglas de seguridad
- Asegúrate de que el usuario esté autenticado

### Error de autenticación
- Verifica que Authentication esté activado en Firebase Console
- Revisa las credenciales en firebaseConfig

¡Listo! Con estos pasos tu app SportBook estará completamente integrada con Firebase. 🎉
