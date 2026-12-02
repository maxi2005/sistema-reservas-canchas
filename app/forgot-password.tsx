import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from './context/AuthContext';
import { ScreenLayout } from '@/components/ScreenLayout';
import { useResponsive } from '@/hooks/useResponsive';
import { getEmailError, sanitizeEmail } from './lib/formValidation';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { moderate, isCompact } = useResponsive();

  const handleRecoverPassword = async () => {
    const emailErr = getEmailError(email);
    if (emailErr) {
      Alert.alert('Error', emailErr);
      return;
    }

    setIsLoading(true);

    try {
      const result = await resetPassword(email);
      
      if (result.success) {
        Alert.alert(
          "Correo Enviado", 
          `Hemos enviado un enlace de recuperación a ${email}. Por favor revisa tu bandeja de entrada y carpeta de spam.`,
          [
            { text: "OK", onPress: () => router.back() }
          ]
        );
      } else {
        Alert.alert("Error", result.error || "No se pudo enviar el correo de recuperación. Intenta nuevamente.");
      }
    } catch {
      Alert.alert("Error inesperado", "Ocurrió un error inesperado. Por favor, intenta nuevamente más tarde.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScreenLayout keyboard contentContainerStyle={styles.scrollContent}>
      <StatusBar style="light" />
        
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isCompact && { fontSize: moderate(18) }]}>Recuperar Contraseña</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.iconContainer}>
        <View style={[styles.iconCircle, { width: moderate(110), height: moderate(110), borderRadius: moderate(55) }]}>
          <Ionicons name="mail-unread-outline" size={moderate(56)} color="#00E676" />
        </View>
        <Text style={[styles.title, isCompact && { fontSize: moderate(22) }]}>¿Olvidaste tu contraseña?</Text>
        <Text style={styles.subtitle}>
          No te preocupes. Ingresa tu correo electrónico y te enviaremos un enlace para recuperar tu cuenta.
        </Text>
      </View>

      <View style={styles.formContainer}>
        <Text style={styles.inputLabel}>Correo Electrónico</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="mail-outline" size={20} color="#666" style={styles.inputIcon} />
          <TextInput 
            style={styles.input} 
            placeholder="tu_correo@gmail.com" 
            placeholderTextColor="#666" 
            value={email} 
            onChangeText={(t) => setEmail(sanitizeEmail(t))}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      </View>

      <TouchableOpacity 
        style={[styles.recoverButton, isLoading && styles.disabledButton]} 
        onPress={handleRecoverPassword}
        disabled={isLoading}
      >
        <Text style={styles.recoverButtonText}>
          {isLoading ? "Enviando..." : "Enviar Enlace de Recuperación"}
        </Text>
      </TouchableOpacity>

      <View style={styles.infoContainer}>
        <View style={styles.infoRow}>
          <Ionicons name="information-circle-outline" size={16} color="#888" />
          <Text style={styles.infoText}>
            El enlace de recuperación expirará en 24 horas
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="shield-checkmark-outline" size={16} color="#888" />
          <Text style={styles.infoText}>
            Tu información está segura con nosotros
          </Text>
        </View>
      </View>
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 32,
  },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    marginBottom: 32,
  },
  backButton: { marginRight: 15 },
  headerTitle: { 
    fontSize: 20, 
    fontWeight: 'bold', 
    color: 'white',
    flex: 1,
    textAlign: 'center',
  },
  iconContainer: {
    alignItems: 'center',
    marginBottom: 36,
  },
  iconCircle: {
    backgroundColor: '#1C1C1E',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 2,
    borderColor: '#00E676',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
    textAlign: 'center',
    lineHeight: 20,
  },
  formContainer: {
    marginBottom: 28,
  },
  inputLabel: { 
    color: '#888', 
    marginBottom: 8, 
    fontSize: 12,
  },
  inputContainer: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#1C1C1E', 
    borderRadius: 12, 
    paddingHorizontal: 15, 
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#2A2A2C',
  },
  inputIcon: { marginRight: 10 },
  input: { 
    flex: 1, 
    color: 'white', 
    fontSize: 16,
    paddingVertical: 12,
  },
  recoverButton: { 
    backgroundColor: '#00E676', 
    borderRadius: 12, 
    paddingVertical: 16, 
    alignItems: 'center',
    marginBottom: 28,
  },
  disabledButton: {
    backgroundColor: '#333',
    opacity: 0.6,
  },
  recoverButtonText: { 
    color: '#000', 
    fontSize: 16, 
    fontWeight: 'bold',
    textAlign: 'center',
  },
  infoContainer: {},
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  infoText: {
    color: '#888',
    fontSize: 12,
    marginLeft: 8,
    flex: 1,
  },
});
