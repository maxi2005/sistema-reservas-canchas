import React, { useState } from 'react';
import { 
  View, Text, StyleSheet, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, Alert 
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from './context/AuthContext'; 
import { checkUniqueField } from './config/firebase';
import { useResponsive } from '@/hooks/useResponsive';
import {
  formatCedulaWithType,
  formatVePhoneForStorage,
  isValidCedulaDigits,
  isValidVePhoneDigits,
  sanitizeCedulaDigits,
  sanitizeVePhoneDigits,
  VE_CEDULA_DIGITS_HINT,
  VE_CEDULA_DIGITS_MAX,
  VE_PHONE_DIGITS_HINT,
  VE_PHONE_DIGITS_MAX,
} from './lib/veIdentityInput';
import {
  getNamePartError,
  sanitizeNamePart,
  NAME_PART_MAX,
} from './lib/formValidation';
import {
  isPermissionDeniedError,
  permissionDeniedMessage,
} from './lib/authToken';

// Paleta de colores premium de SportBook
const COLORS = {
  bg: '#121212',
  card: '#1C1C1E',
  border: '#2A2A2C',
  accent: '#00E676', // Verde Neón
  bs: '#FBC02D',    // Dorado
  textMain: 'white',
  textSub: '#888',
  icon: '#666'
};

export default function CompleteProfileScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user, updateProfile, refreshUser } = useAuth(); 
  
  // Recibimos el email de la pantalla anterior
  const userEmail =
    user?.email ?? (typeof params.email === 'string' ? params.email : '');

  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [cedula, setCedula] = useState('');
  const [cedulaTipo, setCedulaTipo] = useState('V'); // V o E
  const [telefono, setTelefono] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { screenPadding, moderate, isCompact } = useResponsive();

  const handleContinue = async () => {
    if (isSaving) return;

    // Validación de campos
    const nombreError = getNamePartError(nombre, 'El nombre');
    if (nombreError) {
      Alert.alert('Nombre inválido', nombreError);
      return;
    }
    const apellidoError = getNamePartError(apellido, 'El apellido');
    if (apellidoError) {
      Alert.alert('Apellido inválido', apellidoError);
      return;
    }

    if (!cedula.trim() || !telefono.trim()) {
      Alert.alert("Faltan datos", "Por favor completa todos los campos para continuar.");
      return;
    }

    if (!isValidCedulaDigits(cedula)) {
      Alert.alert(
        'Cédula inválida',
        `Ingresa entre ${VE_CEDULA_DIGITS_HINT} (solo números).`
      );
      return;
    }

    if (!isValidVePhoneDigits(telefono)) {
      Alert.alert(
        'Teléfono inválido',
        `Usa un móvil venezolano de ${VE_PHONE_DIGITS_HINT}.`
      );
      return;
    }

    // Verificar que el usuario esté autenticado
    if (!user) {
      Alert.alert("Error", "No hay un usuario autenticado. Por favor, inicia sesión nuevamente.");
      return;
    }

    setIsSaving(true);
    try {
    const verified = await refreshUser();
    if (!verified.success) {
      Alert.alert('Error', verified.error || 'No se pudo comprobar tu sesión.');
      return;
    }
    if (verified.emailVerified === false) {
      Alert.alert(
        'Correo sin verificar',
        'Abre el enlace del correo de verificación y pulsa «Continuar — ya verifiqué» antes de completar tu perfil.'
      );
      router.replace('/verify-email');
      return;
    }

    const finalCedula = formatCedulaWithType(cedulaTipo, cedula);
    const finalPhone = formatVePhoneForStorage(telefono);
    
    // Verificar que la cédula y teléfono no existan en otro usuario
    const cedulaCheck = await checkUniqueField('cedula', finalCedula, user.uid);
    if (!cedulaCheck.success) {
      Alert.alert(
        'No se pudo verificar la cédula',
        cedulaCheck.error ||
          'Revisa tu conexión. Si acabas de actualizar las reglas de Firebase, confirma que publicaste las reglas que incluyen la colección profileUniqueKeys.'
      );
      return;
    }
    if (!cedulaCheck.isUnique) {
      Alert.alert("Cédula Registrada", "Este número de cédula ya está registrado en otra cuenta.");
      return;
    }

    const phoneCheck = await checkUniqueField('phone', finalPhone, user.uid);
    if (!phoneCheck.success) {
      Alert.alert(
        'No se pudo verificar el teléfono',
        phoneCheck.error ||
          'Revisa tu conexión o las reglas de Firestore (colección profileUniqueKeys).'
      );
      return;
    }
    if (!phoneCheck.isUnique) {
      Alert.alert("Teléfono Registrado", "Este número de teléfono ya está asociado a otra cuenta.");
      return;
    }

    // Guardar perfil en Firestore
    const profileData = {
      name: `${sanitizeNamePart(nombre).trim()} ${sanitizeNamePart(apellido).trim()}`,
      cedula: finalCedula,
      phone: finalPhone,
      email: userEmail
    };

    console.log('Usuario autenticado:', user.uid); // Debug
    console.log('Guardando perfil:', profileData); // Debug
    const result = await updateProfile(profileData);
    console.log('Resultado:', result); // Debug
    
    if (result.success) {
      const refreshed = await refreshUser();
      if (refreshed.success && refreshed.emailVerified === false) {
        router.replace('/verify-email');
        return;
      }
      router.replace('/(tabs)/home');
    } else {
      Alert.alert(
        'Error',
        isPermissionDeniedError({ message: result.error })
          ? permissionDeniedMessage()
          : result.error || 'No se pudo guardar tu perfil. Intenta nuevamente.'
      );
    }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'No se pudo guardar tu perfil. Intenta nuevamente.';
      Alert.alert(
        'Error',
        isPermissionDeniedError(error) ? permissionDeniedMessage() : message
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        style={styles.container}
      >
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingHorizontal: screenPadding }]} showsVerticalScrollIndicator={false}>
          
          {/* HEADER PREMIUM Y ORIGINAL */}
          <View style={styles.header}>
            <View style={styles.logoBadge}>
              <MaterialCommunityIcons name="soccer" size={40} color={COLORS.accent} />
            </View>
            <Text style={[styles.title, isCompact && { fontSize: moderate(22) }]}>Completa tu perfil</Text>
            <Text style={styles.subtitle}>
              Necesitamos algunos datos adicionales para completar tu registro y que puedas reservar
            </Text>
          </View>

          {/* FORMULARIO PREMIUM */}
          <View style={styles.formCard}>
            
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Nombre</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="person-outline" size={20} color={COLORS.icon} style={styles.inputIcon} />
                <TextInput 
                  style={styles.input} 
                  placeholder="José" 
                  placeholderTextColor={COLORS.textSub} 
                  value={nombre} 
                  onChangeText={(t) => setNombre(sanitizeNamePart(t))}
                  autoCapitalize="words"
                  maxLength={NAME_PART_MAX}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Apellido</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="person-outline" size={20} color={COLORS.icon} style={styles.inputIcon} />
                <TextInput 
                  style={styles.input} 
                  placeholder="Pérez" 
                  placeholderTextColor={COLORS.textSub} 
                  value={apellido} 
                  onChangeText={(t) => setApellido(sanitizeNamePart(t))}
                  autoCapitalize="words"
                  maxLength={NAME_PART_MAX}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Número de identificación (Cédula)</Text>
              
              {/* BOTONES V/E */}
              <View style={styles.cedulaTypeContainer}>
                <TouchableOpacity 
                  style={[styles.cedulaTypeButton, cedulaTipo === 'V' && styles.cedulaTypeButtonActive]}
                  onPress={() => setCedulaTipo('V')}
                >
                  <Text style={[styles.cedulaTypeText, cedulaTipo === 'V' && styles.cedulaTypeTextActive]}>
                    V- Venezolano
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.cedulaTypeButton, cedulaTipo === 'E' && styles.cedulaTypeButtonActive]}
                  onPress={() => setCedulaTipo('E')}
                >
                  <Text style={[styles.cedulaTypeText, cedulaTipo === 'E' && styles.cedulaTypeTextActive]}>
                    E- Extranjero
                  </Text>
                </TouchableOpacity>
              </View>
              
              <View style={styles.inputContainer}>
                <Ionicons name="id-card-outline" size={20} color={COLORS.icon} style={styles.inputIcon} />
                <Text style={styles.cedulaPrefix}>{cedulaTipo}-</Text>
                <TextInput 
                  style={styles.input} 
                  placeholder="12345678" 
                  placeholderTextColor={COLORS.textSub} 
                  value={cedula} 
                  onChangeText={(t) => setCedula(sanitizeCedulaDigits(t))}
                  keyboardType="numeric"
                  maxLength={VE_CEDULA_DIGITS_MAX}
                />
              </View>
            </View>

            {/* CAJA ESPECIAL PARA EL TELÉFONO */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Número de teléfono</Text>
              <View style={styles.phoneContainer}>
                <View style={styles.countryCodeBox}>
                  <Text style={styles.countryCodeText}>🇻🇪 +58</Text>
                </View>
                <TextInput 
                  style={styles.phoneInput} 
                  placeholder="414-1234567" 
                  placeholderTextColor={COLORS.textSub} 
                  value={telefono} 
                  onChangeText={(t) => setTelefono(sanitizeVePhoneDigits(t))}
                  keyboardType="phone-pad"
                  maxLength={VE_PHONE_DIGITS_MAX}
                />
              </View>
            </View>

          </View>

          {/* BOTÓN PRINCIPAL (Verde Neón) */}
          <TouchableOpacity
            style={[styles.continueButton, isSaving && { opacity: 0.6 }]}
            onPress={handleContinue}
            activeOpacity={0.8}
            disabled={isSaving}
          >
            <Text style={styles.continueButtonText}>
              {isSaving ? 'Guardando...' : 'Continuar'}
            </Text>
            <Ionicons name="arrow-forward" size={20} color="black" style={{ marginLeft: 8 }} />
          </TouchableOpacity>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1 },
  scrollContent: { paddingTop: 40, paddingBottom: 60 },
  
  // Header Premium y Original
  header: { alignItems: 'center', marginBottom: 40, marginTop: 10 },
  logoBadge: { backgroundColor: COLORS.card, padding: 15, borderRadius: 20, marginBottom: 20, borderWidth: 1, borderColor: '#333', shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 5, elevation: 4 },
  title: { color: COLORS.textMain, fontSize: 24, fontWeight: 'bold', textAlign: 'center', marginBottom: 15 },
  subtitle: { color: COLORS.textSub, fontSize: 14, textAlign: 'center', lineHeight: 20, paddingHorizontal: 10 },
  
  // Formulario Premium
  formCard: { backgroundColor: COLORS.card, padding: 25, borderRadius: 24, borderWidth: 1, borderColor: '#2A2A2C', marginBottom: 40 },
  inputGroup: { marginBottom: 22 },
  inputLabel: { color: COLORS.textMain, fontSize: 14, fontWeight: '600', marginBottom: 10, marginLeft: 2 },
  
  // Input normal
  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bg, borderRadius: 12, paddingHorizontal: 15, height: 55, borderWidth: 1, borderColor: '#333' },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, color: COLORS.textMain, fontSize: 16, height: '100%' },
  
  // Input de Teléfono
  phoneContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bg, borderRadius: 12, borderWidth: 1, borderColor: '#333', overflow: 'hidden' },
  countryCodeBox: { paddingHorizontal: 15, height: 55, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderRightColor: '#333' },
  countryCodeText: { color: COLORS.textMain, fontSize: 16, fontWeight: '500' },
  phoneInput: { flex: 1, color: COLORS.textMain, fontSize: 16, height: 55, paddingHorizontal: 15 },
  
  // Estilos para botones V/E
  cedulaTypeContainer: { flexDirection: 'row', marginBottom: 10 },
  cedulaTypeButton: { 
    flex: 1, 
    paddingVertical: 10, 
    paddingHorizontal: 15, 
    borderRadius: 8, 
    borderWidth: 1, 
    borderColor: '#333',
    alignItems: 'center',
    marginRight: 5
  },
  cedulaTypeButtonActive: { 
    backgroundColor: COLORS.accent, 
    borderColor: COLORS.accent 
  },
  cedulaTypeText: { 
    color: COLORS.textSub, 
    fontSize: 12, 
    fontWeight: '500' 
  },
  cedulaTypeTextActive: { 
    color: 'black', 
    fontWeight: 'bold' 
  },
  cedulaPrefix: { 
    color: COLORS.accent, 
    fontSize: 16, 
    fontWeight: 'bold', 
    marginRight: 5 
  },
  
  // Botón Principal (Verde Neón)
  continueButton: { backgroundColor: COLORS.accent, flexDirection: 'row', paddingVertical: 20, borderRadius: 50, justifyContent: 'center', alignItems: 'center', shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  continueButtonText: { color: 'black', fontSize: 18, fontWeight: 'bold' }
});