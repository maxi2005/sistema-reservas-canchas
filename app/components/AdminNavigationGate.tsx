import { useEffect, useRef } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { isAdminUser } from '../config/adminAccounts';

const ADMIN_ALLOWED_ROOTS = new Set(['admin', 'verify-email', 'complete-profile']);

/**
 * Usuarios con `users/{uid}.role === "admin"` solo usan la app para el panel `/admin`
 * (validar pagos / reservas pendientes). El resto de rutas redirige a `/admin`.
 */
export function AdminNavigationGate() {
  const { user, userProfile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const lastRedirectRef = useRef<string | null>(null);

  const root = typeof segments[0] === 'string' ? segments[0] : '';
  const isAdmin = isAdminUser(user, userProfile);

  useEffect(() => {
    lastRedirectRef.current = null;
  }, [user?.uid]);

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    if (!user.emailVerified) return;

    if (isAdmin) {
      if (ADMIN_ALLOWED_ROOTS.has(root)) return;

      const target = '/admin';
      if (lastRedirectRef.current === target) return;
      lastRedirectRef.current = target;
      router.replace('/admin');
      return;
    }

    if (root === 'admin') {
      const target = '/(tabs)/home';
      if (lastRedirectRef.current === target) return;
      lastRedirectRef.current = target;
      router.replace('/(tabs)/home');
    }
  }, [loading, user?.uid, user?.emailVerified, isAdmin, root, router]);

  return null;
}
