import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  auth,
  createUserProfile,
  getUserProfile,
  sendVerificationEmail,
  signUp as firebaseSignUp,
  signIn as firebaseSignIn,
  resetPassword as firebaseResetPassword,
  updateUserProfile,
} from '../config/firebase';
import { isAdminEmail } from '../config/adminAccounts';
import { isProfileComplete } from '../lib/profileUtils';
import { onAuthStateChanged, User } from 'firebase/auth';
import { withRetryResult } from '../lib/withRetry';
import { getEmailError, sanitizeEmail } from '../lib/formValidation';
import { refreshAuthVerificationState } from '../lib/authToken';

// Función para traducir errores de Firebase a mensajes amigables
const translateFirebaseError = (error: any): string => {
  const errorCode = error.code || '';
  
  switch (errorCode) {
    case 'auth/email-already-in-use':
      return 'Este correo electrónico ya está registrado. Intenta con otro correo o inicia sesión.';
    case 'auth/invalid-email':
    case 'app/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil. Usa al menos 6 caracteres.';
    case 'auth/user-not-found':
      return 'No existe una cuenta con este correo electrónico.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'El correo electrónico o la contraseña son incorrectos. Intenta nuevamente.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos fallidos. Espera unos minutos e intenta nuevamente.';
    case 'auth/user-disabled':
      return 'Esta cuenta ha sido deshabilitada. Contacta al soporte.';
    case 'auth/operation-not-allowed':
      return 'Esta operación no está permitida. Revisa la configuración de Authentication en Firebase.';
    case 'auth/verification-email-failed':
      return 'No pudimos enviar el correo de verificación. Revisa que el correo sea correcto.';
    case 'auth/account-exists-with-different-credential':
      return 'Ya existe una cuenta con este correo. Inicia sesión con tu correo y contraseña.';
    default: {
      const msg = error.message || '';
      if (/failed to load split bundle|unable to resolve module|network request failed/i.test(msg)) {
        return 'Error de conexión con el servidor. Cierra la app, reinicia Expo y vuelve a intentar.';
      }
      if (msg.length > 120 || /<html|<!doctype/i.test(msg)) {
        return 'Ocurrió un error inesperado. Intenta nuevamente.';
      }
      return msg || 'Ocurrió un error inesperado. Intenta nuevamente.';
    }
  }
};

interface AuthContextType {
  user: User | null;
  userProfile: any;
  loading: boolean;
  signUp: (
    email: string,
    password: string,
    profileData: any
  ) => Promise<{ success: boolean; error?: string; verificationEmailSent?: boolean; user?: User | null }>;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string; user?: User | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (profileData: any) => Promise<{ success: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ success: boolean; error?: string; alreadyVerified?: boolean }>;
  refreshUser: () => Promise<{
    success: boolean;
    error?: string;
    emailVerified?: boolean;
    profileComplete?: boolean;
  }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      
      if (currentUser) {
        const profileResult = await withRetryResult(() => getUserProfile(currentUser.uid), {
          attempts: 3,
          baseDelayMs: 400,
        });
        if (profileResult.success) {
          setUserProfile(profileResult.data);
        } else if (currentUser.emailVerified) {
          await refreshAuthVerificationState(currentUser);
          const email = currentUser.email ?? '';
          await createUserProfile(currentUser.uid, { email });
          const retry = await getUserProfile(currentUser.uid);
          if (retry.success) {
            setUserProfile(retry.data);
          } else if (isAdminEmail(email)) {
            setUserProfile({ email, role: 'admin' });
          } else {
            setUserProfile({ email });
          }
        } else {
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signUp = async (email: string, password: string, profileData: any) => {
    try {
      const normalized = sanitizeEmail(email);
      const emailErr = getEmailError(normalized);
      if (emailErr) {
        return { success: false, error: emailErr };
      }

      const result = await firebaseSignUp(normalized, password);
      
      if (!result.success) {
        return { success: false, error: translateFirebaseError({ code: result.code, message: result.error }) };
      }

      return {
        success: true,
        user: result.user,
        verificationEmailSent: (result as { verificationEmailSent?: boolean }).verificationEmailSent,
      };
    } catch (error: any) {
      return { success: false, error: translateFirebaseError(error) };
    }
  };

  const resendVerificationEmail = async () => {
    const u = auth.currentUser;
    if (!u) return { success: false, error: 'No hay sesión activa.' };
    if (u.emailVerified) return { success: true, alreadyVerified: true };
    const result = await sendVerificationEmail(u);
    if (!result.success) {
      return {
        success: false,
        error: translateFirebaseError({ code: result.code, message: result.error }),
      };
    }
    return { success: true };
  };

  const refreshUser = async () => {
    const u = auth.currentUser;
    if (!u) return { success: false, error: 'No hay sesión activa.' };
    try {
      const emailVerified = await refreshAuthVerificationState(u);
      const fresh = auth.currentUser;
      setUser(fresh);
      if (fresh?.uid && emailVerified) {
        let profileResult = await getUserProfile(fresh.uid);
        if (!profileResult.success) {
          await createUserProfile(fresh.uid, { email: fresh.email ?? '' });
          profileResult = await getUserProfile(fresh.uid);
        }
        if (profileResult.success) {
          setUserProfile(profileResult.data);
          return {
            success: true,
            emailVerified: true,
            profileComplete: isProfileComplete(profileResult.data),
          };
        }
      }
      return { success: true, emailVerified, profileComplete: false };
    } catch (error: any) {
      return { success: false, error: translateFirebaseError(error) };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const normalized = sanitizeEmail(email);
      const emailErr = getEmailError(normalized);
      if (emailErr) {
        return { success: false, error: emailErr };
      }

      const result = await firebaseSignIn(normalized, password);
      
      if (!result.success) {
        return { success: false, error: translateFirebaseError({ code: result.code, message: result.error }) };
      }

      return {
        success: true,
        user: result.user,
      };
    } catch (error: any) {
      return { success: false, error: translateFirebaseError(error) };
    }
  };

  const signOut = async () => {
    try {
      await auth.signOut();
      setUserProfile(null);
    } catch (error: any) {
      console.error('Error signing out:', error);
    }
  };

  const resetPassword = async (email: string) => {
    try {
      const result = await firebaseResetPassword(email);
      if (!result.success) {
        return { success: false, error: translateFirebaseError({ code: result.code, message: result.error }) };
      }
      return result;
    } catch (error: any) {
      return { success: false, error: translateFirebaseError(error) };
    }
  };

  const updateProfile = async (profileData: any) => {
    if (!user) {
      return { success: false, error: 'Usuario no autenticado' };
    }

    try {
      const emailVerified = await refreshAuthVerificationState(user);
      if (!emailVerified) {
        return {
          success: false,
          error:
            'Tu correo aún no está verificado en el servidor. Abre el enlace del email y vuelve a intentar.',
        };
      }

      const result = await updateUserProfile(user.uid, profileData);
      
      if (result.success) {
        const refreshed = await getUserProfile(user.uid);
        if (refreshed.success) {
          setUserProfile(refreshed.data);
        } else {
          setUserProfile((prev: any) => ({ ...(prev ?? {}), ...profileData }));
        }
      }
      
      return result;
    } catch (error: any) {
      return { success: false, error: translateFirebaseError(error) };
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      userProfile,
      loading,
      signUp,
      signIn,
      signOut,
      resetPassword,
      updateProfile,
      resendVerificationEmail,
      refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
