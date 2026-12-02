import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from './context/AuthContext';
import { AUTH } from '@/constants/authTheme';
import { AuthLogoMark } from '@/components/auth/AuthLogoMark';
import { TermsModal } from '@/components/auth/TermsModal';
import {
  getEmailError,
  getPasswordError,
  sanitizeEmail,
  sanitizePassword,
} from './lib/formValidation';

type FieldErrors = {
  email?: string;
  password?: string;
  confirm?: string;
};

/** Pantalla raíz `/` — crear cuenta (estado aislado para evitar caché Fast Refresh antigua). */
export default function RegisterScreen() {
  return <RegisterForm />;
}

function RegisterForm() {
  const router = useRouter();
  const { signUp } = useAuth();
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [termsOpen, setTermsOpen] = useState(false);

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
    const passErr = getPasswordError(password);
    if (passErr) next.password = passErr;
    if (!confirmPassword.trim()) next.confirm = 'Confirma tu contraseña.';
    else if (password !== confirmPassword) next.confirm = 'Las contraseñas no coinciden.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleContinue = async () => {
    if (!validate()) return;
    const normalizedEmail = sanitizeEmail(email);
    setIsLoading(true);
    try {
      const result = await signUp(normalizedEmail, password, {});
      if (result.success) {
        Alert.alert(
          '¡Cuenta creada!',
          'Te enviamos un correo de verificación. Debes abrirlo para activar tu cuenta antes de reservar.',
          [
            {
              text: 'Continuar',
              onPress: () => router.replace('/verify-email'),
            },
          ]
        );
      } else {
        Alert.alert('Error en registro', result.error || 'No se pudo crear la cuenta. Intenta nuevamente.');
      }
    } catch {
      Alert.alert('Error inesperado', 'Ocurrió un error inesperado. Por favor, intenta nuevamente más tarde.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <View style={styles.logoWrap}>
              <AuthLogoMark compact />
            </View>
            <Text style={styles.appTitle}>SportBook</Text>
            <Text style={styles.headerSubtitle}>
              Reserva canchas de fútbol y pádel en segundos
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Crea tu cuenta</Text>

          <View style={styles.formCard}>
            <Text style={styles.inputLabel}>Correo electrónico</Text>
            <View style={[styles.inputRow, errors.email && styles.inputRowError]}>
              <Ionicons name="mail-outline" size={19} color={AUTH.icon} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="ejemplo@correo.com"
                placeholderTextColor={AUTH.sub}
                value={email}
                onChangeText={(t) => {
                  setEmail(sanitizeEmail(t));
                  clearField('email');
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => passwordRef.current?.focus()}
                accessibilityLabel="Correo electrónico"
              />
            </View>
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

            <Text style={[styles.inputLabel, { marginTop: 18 }]}>Crea una contraseña</Text>
            <View style={[styles.inputRow, errors.password && styles.inputRowError]}>
              <Ionicons name="lock-closed-outline" size={19} color={AUTH.icon} style={styles.inputIcon} />
              <TextInput
                ref={passwordRef}
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={AUTH.sub}
                value={password}
                onChangeText={(t) => {
                  setPassword(sanitizePassword(t));
                  clearField('password');
                }}
                secureTextEntry={!showPassword}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => confirmRef.current?.focus()}
                accessibilityLabel="Contraseña"
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color={AUTH.accent}
                />
              </TouchableOpacity>
            </View>
            {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

            <Text style={[styles.inputLabel, { marginTop: 18 }]}>Confirmar contraseña</Text>
            <View style={[styles.inputRow, errors.confirm && styles.inputRowError]}>
              <Ionicons name="lock-closed-outline" size={19} color={AUTH.icon} style={styles.inputIcon} />
              <TextInput
                ref={confirmRef}
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={AUTH.sub}
                value={confirmPassword}
                onChangeText={(t) => {
                  setConfirmPassword(sanitizePassword(t));
                  clearField('confirm');
                }}
                secureTextEntry={!showConfirm}
                returnKeyType="done"
                onSubmitEditing={handleContinue}
                accessibilityLabel="Confirmar contraseña"
              />
              <TouchableOpacity
                onPress={() => setShowConfirm(!showConfirm)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
              >
                <Ionicons
                  name={showConfirm ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color={AUTH.accent}
                />
              </TouchableOpacity>
            </View>
            {errors.confirm ? <Text style={styles.errorText}>{errors.confirm}</Text> : null}
          </View>

          <TouchableOpacity
            style={[styles.continueButton, isLoading && { opacity: 0.6 }]}
            onPress={handleContinue}
            activeOpacity={0.85}
            disabled={isLoading}
          >
            <Text style={styles.continueButtonText}>
              {isLoading ? 'Creando cuenta...' : 'Crear mi cuenta'}
            </Text>
            {!isLoading ? (
              <Ionicons name="arrow-forward" size={20} color="#000" style={{ marginLeft: 8 }} />
            ) : null}
          </TouchableOpacity>

          <View style={styles.termsRow}>
            <Text style={styles.termsText}>Al registrarte aceptas nuestros </Text>
            <TouchableOpacity onPress={() => setTermsOpen(true)} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}>
              <Text style={styles.termsLink}>Términos y Condiciones</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.loginPromptContainer}>
            <Text style={styles.loginPromptText}>¿Ya tienes una cuenta? </Text>
            <TouchableOpacity onPress={() => router.push('/login')}>
              <Text style={styles.loginPromptLink}>Inicia sesión</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 28 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      <TermsModal visible={termsOpen} onClose={() => setTermsOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: AUTH.bg },
  container: { flex: 1, backgroundColor: AUTH.bg },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 36,
    paddingBottom: 40,
    backgroundColor: AUTH.bg,
  },
  header: { alignItems: 'center', marginBottom: 6 },
  logoWrap: { marginBottom: 14 },
  appTitle: {
    color: AUTH.white,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  headerSubtitle: {
    color: AUTH.sub,
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  sectionTitle: {
    color: AUTH.white,
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 22,
  },
  formCard: {
    backgroundColor: AUTH.card,
    borderRadius: 24,
    padding: 22,
    marginBottom: 22,
  },
  inputLabel: {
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
  inputRowError: { borderColor: AUTH.error },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, color: AUTH.white, fontSize: 15, height: '100%' },
  errorText: { color: AUTH.error, fontSize: 12, marginTop: 8, marginLeft: 4 },
  continueButton: {
    backgroundColor: AUTH.accent,
    flexDirection: 'row',
    paddingVertical: 17,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: AUTH.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  continueButtonText: { color: '#000', fontSize: 17, fontWeight: '700' },
  termsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  termsText: { color: AUTH.sub, fontSize: 13, lineHeight: 20 },
  termsLink: { color: AUTH.accent, fontWeight: '600', textDecorationLine: 'underline', fontSize: 13 },
  loginPromptContainer: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', marginTop: 16 },
  loginPromptText: { color: AUTH.sub, fontSize: 15 },
  loginPromptLink: { color: AUTH.accent, fontSize: 15, fontWeight: '700' },
});
