import { useEffect, useRef } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { isAdminUser } from '../config/adminAccounts';
import { isProfileComplete } from '../lib/profileUtils';

const EXEMPT_ROUTES = new Set([
  'complete-profile',
  'verify-email',
  'login',
  'forgot-password',
  'index',
  'admin',
]);

/**
 * Si el usuario inició sesión y verificó el correo pero no completó el perfil,
 * lo envía a `/complete-profile` (p. ej. cerró la app sin rellenar los datos).
 */
export function ProfileCompletionGate() {
  const { user, userProfile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const lastRedirectRef = useRef<string | null>(null);

  const root = typeof segments[0] === 'string' ? segments[0] : '';
  const profileComplete = isProfileComplete(userProfile);
  const isAdmin = isAdminUser(user, userProfile);

  useEffect(() => {
    lastRedirectRef.current = null;
  }, [user?.uid]);

  useEffect(() => {
    if (loading) return;
    if (!user?.emailVerified) return;
    if (isAdmin) return;
    if (profileComplete) return;
    if (EXEMPT_ROUTES.has(root)) return;

    const target = '/complete-profile';
    if (lastRedirectRef.current === target) return;
    lastRedirectRef.current = target;

    router.replace({
      pathname: '/complete-profile',
      params: { email: user.email ?? '' },
    });
  }, [loading, user?.uid, user?.emailVerified, user?.email, profileComplete, isAdmin, root, router]);

  return null;
}
