import { Stack } from 'expo-router';
import { LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { isRunningInExpoGo } from 'expo';
// Importamos los contextos que tienes en tu carpeta app/
import { BookingProvider } from './context/BookingContext';
import { ProfileProvider } from './ProfileContext';
import { AuthProvider } from './context/AuthContext';
import { BcvRateProvider } from './context/BcvRateContext';
import { AdminNavigationGate } from './components/AdminNavigationGate';
import { AdminPendingBookingWatcher } from './components/AdminPendingBookingWatcher';
import { ProfileCompletionGate } from './components/ProfileCompletionGate';
import { EmailVerificationGate } from './components/EmailVerificationGate';

if (isRunningInExpoGo()) {
  LogBox.ignoreLogs([
    'expo-notifications: Android Push notifications',
    'expo-notifications` functionality is not fully supported in Expo Go',
  ]);
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
    <AuthProvider>
      <BcvRateProvider>
      <AdminNavigationGate />
      <AdminPendingBookingWatcher />
      <EmailVerificationGate />
      <ProfileCompletionGate />
      <ProfileProvider>
        <BookingProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              gestureEnabled: false,
            }}
          >
            {/* 1. Pantalla inicial (Login Premium) */}
            <Stack.Screen name="index" />

            {/* 2. Pantalla de inicio de sesión */}
            <Stack.Screen name="login" />

            {/* Verificación de correo (Firebase) */}
            <Stack.Screen name="verify-email" />

            {/* 3. Pantalla de completar datos */}
            <Stack.Screen name="complete-profile" />

            {/* 4. Pantalla de recuperación de contraseña */}
            <Stack.Screen name="forgot-password" />

            {/* 5. Pantalla de datos estudiantiles para reservas gratuitas */}
            <Stack.Screen name="student-data" />

            {/* 7. Pantalla de confirmación de reserva */}
            <Stack.Screen name="booking-confirmation" />

            {/* 8. Panel de Administrador */}
            <Stack.Screen name="admin" />

            {/* 6. El interior de la app (Las pestañas) */}
            <Stack.Screen name="(tabs)" />
          </Stack>
        </BookingProvider>
      </ProfileProvider>
      </BcvRateProvider>
    </AuthProvider>
    </SafeAreaProvider>
  );
}
