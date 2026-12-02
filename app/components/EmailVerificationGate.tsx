import { useEffect, useRef } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from '../context/AuthContext';

/**
 * Usuarios con sesión pero correo sin verificar solo pueden usar `/verify-email`
 * hasta confirmar el enlace (evita usar la app con correos inventados).
 */
export function EmailVerificationGate() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const lastRedirectRef = useRef<string | null>(null);

  const root = typeof segments[0] === 'string' ? segments[0] : '';

  useEffect(() => {
    lastRedirectRef.current = null;
  }, [user?.uid]);

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    if (user.emailVerified) return;
    if (root === 'verify-email') return;

    const target = '/verify-email';
    if (lastRedirectRef.current === target) return;
    lastRedirectRef.current = target;

    router.replace(target);
  }, [loading, user?.uid, user?.emailVerified, root, router]);

  return null;
}
