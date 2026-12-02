import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  SafeAreaView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from './context/AuthContext';
import { isProfileComplete } from './lib/profileUtils';
import { isAdminUser } from './config/adminAccounts';
import { AUTH } from '@/constants/authTheme';
import { AuthLogoMark } from '@/components/auth/AuthLogoMark';
import { getEmailError, sanitizeEmail } from './lib/formValidation';
import { getUserProfile } from './config/firebase';

type FieldErrors = { email?: string; password?: string };

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const passwordRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const clearField = (key: keyof FieldErrors) => {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};
    const emailErr = getEmailError(email);
    if (emailErr) next.email = emailErr;
    if (!password.trim()) next.password = 'Ingresa tu contraseña.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    setIsLoading(true);
    try {
      const result = await signIn(email.trim(), password);
      if (result.success) {
        if (result.user && !result.user.emailVerified) {
          router.replace('/verify-email');
        } else if (result.user) {
          const prof = await getUserProfile(result.user.uid);
          if (isAdminUser(result.user, prof.success ? prof.data : null)) {
            router.replace('/admin' as any);
          } else if (!prof.success || !isProfileComplete(prof.data)) {
            router.replace({
              pathname: '/complete-profile',
              params: { email: email.trim() },
            });
          } else {
            router.replace({ pathname: '/(tabs)/home', params: { welcome: '1' } });
          }
        } else {
          router.replace({ pathname: '/(tabs)/home', params: { welcome: '1' } });
        }
      } else {
        Alert.alert('Error de inicio de sesión', result.error || 'Correo o contraseña incorrectos.');
      }
    } catch {
      Alert.alert('Error inesperado', 'Ocurrió un error inesperado. Por favor, intenta nuevamente más tarde.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, backgroundColor: AUTH.bg }}
      >
        <ScrollView
          style={{ flex: 1, backgroundColor: AUTH.bg }}
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.logoWrap}>
            <AuthLogoMark />
          </View>

          <Text style={s.title}>Iniciar Sesión</Text>
          <Text style={s.subtitle}>
            Reserva canchas de fútbol y pádel.{'\n'}¿Listo para el próximo partido?
          </Text>

          <View style={s.card}>
            <Text style={s.label}>Correo electrónico</Text>
            <View style={[s.inputRow, errors.email && s.inputRowError]}>
              <Ionicons name="mail-outline" size={19} color={AUTH.icon} style={s.icoLeft} />
              <TextInput
                style={s.input}
                placeholder="ejemplo@correo.com"
                placeholderTextColor={AUTH.sub}
                value={email}
                onChangeText={(t) => {
                  setEmail(sanitizeEmail(t));
                  clearField('email');
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => passwordRef.current?.focus()}
                accessibilityLabel="Correo electrónico"
              />
            </View>
            {errors.email ? <Text style={s.errorText}>{errors.email}</Text> : null}

            <Text style={[s.label, { marginTop: 18 }]}>Contraseña</Text>
            <View style={[s.inputRow, errors.password && s.inputRowError]}>
              <Ionicons name="lock-closed-outline" size={19} color={AUTH.icon} style={s.icoLeft} />
              <TextInput
                ref={passwordRef}
                style={s.input}
                placeholder="••••••••"
                placeholderTextColor={AUTH.sub}
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  clearField('password');
                }}
                secureTextEntry={!showPass}
                returnKeyType="done"
                onSubmitEditing={handleLogin}
                accessibilityLabel="Contraseña"
              />
              <TouchableOpacity
                onPress={() => setShowPass(!showPass)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <Ionicons
                  name={showPass ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color={AUTH.accent}
                />
              </TouchableOpacity>
            </View>
            {errors.password ? <Text style={s.errorText}>{errors.password}</Text> : null}
          </View>

          <TouchableOpacity
            style={[s.btnPrimary, isLoading && { opacity: 0.6 }]}
            onPress={handleLogin}
            activeOpacity={0.85}
            disabled={isLoading}
          >
            <Text style={s.btnPrimaryText}>
              {isLoading ? 'Iniciando sesión...' : 'Entrar a mi cuenta'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.forgotWrap} onPress={() => router.push('/forgot-password')}>
            <Text style={s.forgotText}>¿Olvidaste tu contraseña?</Text>
          </TouchableOpacity>

          <View style={s.registerRow}>
            <Text style={s.registerMuted}>¿No tienes una cuenta? </Text>
            <TouchableOpacity onPress={() => router.push('/')}>
              <Text style={s.registerLink}>Regístrate</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AUTH.bg },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 36,
    paddingBottom: 32,
    backgroundColor: AUTH.bg,
  },
  logoWrap: { alignItems: 'center', marginBottom: 28 },
  title: {
    color: AUTH.white,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    color: AUTH.sub,
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 26,
  },
  card: {
    backgroundColor: AUTH.card,
    borderRadius: 24,
    padding: 22,
    marginBottom: 22,
  },
  label: {
    color: AUTH.white,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AUTH.inputBg,
    borderRadius: 22,
    paddingHorizontal: 16,
    height: 54,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputRowError: {
    borderColor: AUTH.error,
  },
  icoLeft: { marginRight: 10 },
  input: { flex: 1, color: AUTH.white, fontSize: 15, height: '100%' },
  errorText: {
    color: AUTH.error,
    fontSize: 12,
    marginTop: 8,
    marginLeft: 4,
  },
  btnPrimary: {
    backgroundColor: AUTH.accent,
    borderRadius: 28,
    paddingVertical: 17,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: AUTH.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  btnPrimaryText: { color: '#000000', fontSize: 17, fontWeight: '700' },
  forgotWrap: { alignItems: 'center', marginTop: 8, marginBottom: 20 },
  forgotText: {
    color: AUTH.accent,
    fontSize: 15,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  registerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  registerMuted: { color: AUTH.sub, fontSize: 14 },
  registerLink: { color: AUTH.accent, fontSize: 14, fontWeight: '700' },
});
