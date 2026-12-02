import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from './context/AuthContext';
import { isProfileComplete } from './lib/profileUtils';
import { AUTH } from '@/constants/authTheme';
import { AuthLogoMark } from '@/components/auth/AuthLogoMark';
import { ScreenLayout } from '@/components/ScreenLayout';
import { useResponsive } from '@/hooks/useResponsive';

const STEPS = [
  {
    icon: 'mail-open-outline' as const,
    title: 'Revisa tu bandeja',
    detail: 'Busca un correo de SportBook (revisa spam si no lo ves).',
  },
  {
    icon: 'link-outline' as const,
    title: 'Abre el enlace',
    detail: 'Pulsa el botón de confirmación dentro del correo.',
  },
  {
    icon: 'checkmark-circle-outline' as const,
    title: 'Confirma aquí',
    detail: 'Vuelve a la app y pulsa «Continuar» abajo.',
  },
];

function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 1) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at);
  const visible = local.slice(0, 2);
  return `${visible}${'•'.repeat(Math.min(local.length - 2, 4))}${domain}`;
}

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { user, userProfile, resendVerificationEmail, refreshUser, signOut } = useAuth();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const { moderate, isCompact, screenPadding } = useResponsive();

  const email = user?.email ?? '';
  const displayEmail = email ? maskEmail(email) : 'tu correo';

  const goNextAfterVerified = (profileComplete?: boolean) => {
    const done = profileComplete ?? isProfileComplete(userProfile);
    if (!done) {
      router.replace({ pathname: '/complete-profile', params: { email } });
      return;
    }
    router.replace('/(tabs)/home');
  };

  const handleResend = async () => {
    if (!user) {
      Alert.alert('Sesión', 'Inicia sesión de nuevo para verificar tu correo.');
      router.replace('/login');
      return;
    }
    setSending(true);
    try {
      const result = await resendVerificationEmail();
      if (result.alreadyVerified) {
        goNextAfterVerified();
        return;
      }
      if (result.success) {
        Alert.alert('Correo reenviado', 'Revisa tu bandeja de entrada y la carpeta de spam.');
      } else {
        Alert.alert('No se pudo enviar', result.error || 'Intenta de nuevo en unos minutos.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleChecked = async () => {
    if (!user) {
      Alert.alert('Sesión', 'Inicia sesión de nuevo para verificar tu correo.');
      router.replace('/login');
      return;
    }
    setChecking(true);
    try {
      const result = await refreshUser();
      if (!result.success) {
        Alert.alert('Error', result.error || 'No se pudo comprobar el estado.');
        return;
      }
      if (result.emailVerified) {
        goNextAfterVerified(result.profileComplete);
      } else {
        Alert.alert(
          'Aún sin verificar',
          'No detectamos la verificación todavía. Abre el enlace del correo y vuelve a pulsar «Continuar».'
        );
      }
    } catch {
      Alert.alert('Error', 'No se pudo comprobar la verificación. Intenta de nuevo.');
    } finally {
      setChecking(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/');
  };

  const busy = sending || checking;

  return (
    <ScreenLayout keyboard contentContainerStyle={[styles.scroll, { paddingHorizontal: screenPadding }]}>
      <StatusBar style="light" />

      <View style={styles.hero}>
        <AuthLogoMark compact />
        <Text style={[styles.brand, isCompact && { fontSize: moderate(22) }]}>SportBook</Text>
        <Text style={[styles.title, isCompact && { fontSize: moderate(24) }]}>Confirma tu correo</Text>
        <Text style={styles.subtitle}>
          Un paso más para activar tu cuenta y reservar canchas.
        </Text>
      </View>

      {/* Tarjeta tipo “sobre” con el destino del correo */}
      <View style={styles.envelopeCard}>
        <View style={styles.envelopeGlow} />
        <View style={styles.envelopeTop}>
          <View style={styles.envelopeIconWrap}>
            <Ionicons name="mail" size={moderate(28)} color={AUTH.accent} />
          </View>
          <View style={styles.envelopeBadge}>
            <Ionicons name="paper-plane" size={12} color="#000" />
            <Text style={styles.envelopeBadgeText}>Enviado</Text>
          </View>
        </View>
        <Text style={styles.envelopeLabel}>Correo de verificación enviado a</Text>
        <Text style={styles.envelopeEmail} numberOfLines={1}>
          {displayEmail}
        </Text>
        <View style={styles.envelopeHintRow}>
          <Ionicons name="time-outline" size={14} color={AUTH.sub} />
          <Text style={styles.envelopeHint}>Puede tardar 1–2 minutos en llegar</Text>
        </View>
      </View>

      {/* Pasos */}
      <View style={styles.stepsCard}>
        <Text style={styles.stepsTitle}>¿Qué debes hacer?</Text>
        {STEPS.map((step, index) => (
          <View key={step.title} style={[styles.stepRow, index < STEPS.length - 1 && styles.stepRowBorder]}>
            <View style={styles.stepIndex}>
              <Text style={styles.stepIndexText}>{index + 1}</Text>
            </View>
            <View style={styles.stepIcon}>
              <Ionicons name={step.icon} size={20} color={AUTH.accent} />
            </View>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>{step.title}</Text>
              <Text style={styles.stepDetail}>{step.detail}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.tipBox}>
        <Ionicons name="folder-open-outline" size={18} color="#FBC02D" />
        <Text style={styles.tipText}>
          Si no lo encuentras, revisa <Text style={styles.tipBold}>Spam</Text> o{' '}
          <Text style={styles.tipBold}>Promociones</Text>.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.btnPrimary, busy && styles.btnDisabled]}
        onPress={handleChecked}
        disabled={busy}
        activeOpacity={0.88}
      >
        {checking ? (
          <ActivityIndicator color="#000" />
        ) : (
          <>
            <Ionicons name="checkmark-circle" size={22} color="#000" style={{ marginRight: 8 }} />
            <Text style={styles.btnPrimaryText}>Continuar — ya verifiqué</Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.btnSecondary, busy && styles.btnDisabled]}
        onPress={handleResend}
        disabled={busy}
        activeOpacity={0.85}
      >
        {sending ? (
          <ActivityIndicator color={AUTH.accent} />
        ) : (
          <>
            <Ionicons name="refresh-outline" size={18} color={AUTH.accent} style={{ marginRight: 6 }} />
            <Text style={styles.btnSecondaryText}>Reenviar correo</Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut} activeOpacity={0.75}>
        <Ionicons name="log-out-outline" size={16} color={AUTH.sub} />
        <Text style={styles.signOutText}>Usar otra cuenta</Text>
      </TouchableOpacity>
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingTop: 8,
    paddingBottom: 36,
  },
  hero: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brand: {
    color: AUTH.accent,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 14,
    marginBottom: 6,
  },
  title: {
    color: AUTH.white,
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    color: AUTH.sub,
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 12,
  },
  envelopeCard: {
    backgroundColor: AUTH.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: `${AUTH.accent}35`,
    padding: 20,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  envelopeGlow: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: `${AUTH.accent}12`,
  },
  envelopeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  envelopeIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: `${AUTH.accent}18`,
    borderWidth: 1,
    borderColor: `${AUTH.accent}40`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  envelopeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: AUTH.accent,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  envelopeBadgeText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '800',
  },
  envelopeLabel: {
    color: AUTH.sub,
    fontSize: 13,
    marginBottom: 4,
  },
  envelopeEmail: {
    color: AUTH.white,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  envelopeHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: AUTH.borderSubtle,
  },
  envelopeHint: {
    color: AUTH.sub,
    fontSize: 12,
  },
  stepsCard: {
    backgroundColor: '#141414',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: AUTH.borderSubtle,
    paddingVertical: 4,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  stepsTitle: {
    color: AUTH.white,
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: AUTH.borderSubtle,
    marginBottom: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    gap: 10,
  },
  stepRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#252525',
  },
  stepIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: `${AUTH.accent}22`,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepIndexText: {
    color: AUTH.accent,
    fontSize: 11,
    fontWeight: '800',
  },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#1E1E1E',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
  },
  stepBody: { flex: 1 },
  stepTitle: {
    color: AUTH.white,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 3,
  },
  stepDetail: {
    color: AUTH.sub,
    fontSize: 12,
    lineHeight: 17,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#1A1810',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FBC02D40',
    padding: 14,
    marginBottom: 22,
  },
  tipText: {
    flex: 1,
    color: '#CCC',
    fontSize: 13,
    lineHeight: 19,
  },
  tipBold: {
    color: '#FBC02D',
    fontWeight: '700',
  },
  btnPrimary: {
    flexDirection: 'row',
    backgroundColor: AUTH.accent,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: AUTH.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  btnPrimaryText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '800',
  },
  btnSecondary: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: `${AUTH.accent}50`,
  },
  btnSecondaryText: {
    color: AUTH.accent,
    fontSize: 15,
    fontWeight: '700',
  },
  btnDisabled: { opacity: 0.55 },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  signOutText: {
    color: AUTH.sub,
    fontSize: 14,
    fontWeight: '600',
  },
});
