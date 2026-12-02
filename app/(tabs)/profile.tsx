import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, Alert, Image, ScrollView, TextInput, Modal, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../context/AuthContext';
import { checkUniqueField } from '../config/firebase';
import { isProfileComplete } from '../lib/profileUtils';
import {
  formatVePhoneForStorage,
  isValidCedulaFull,
  isValidVePhoneDigits,
  sanitizeCedulaFull,
  sanitizeVePhoneDigits,
  vePhoneDigitsFromStored,
  VE_CEDULA_DIGITS_MAX,
  VE_PHONE_DIGITS_MAX,
} from '../lib/veIdentityInput';
import {
  getFullNameError,
  sanitizeFullName,
  FULL_NAME_MAX,
} from '../lib/formValidation';
import * as ImagePicker from 'expo-image-picker';

const COLORS = {
  bg: '#121212',
  card: '#1C1C1E',
  border: '#2A2A2C',
  accent: '#00E676', 
  textMain: 'white',
  textSub: '#888',
};

const ProfileItem = ({ iconName, iconType = 'Ionicons', label, value }: any) => (
  <View style={styles.profileItem}>
    <View style={styles.iconContainer}>
      {iconType === 'Ionicons' ? (
        <Ionicons name={iconName} size={22} color={COLORS.accent} />
      ) : (
        <MaterialCommunityIcons name={iconName} size={22} color={COLORS.accent} />
      )}
    </View>
    <View style={styles.textContainer}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value || 'No especificado'}</Text>
    </View>
  </View>
);

export default function ProfileScreen() {
  const router = useRouter();
  const { user, userProfile, signOut, updateProfile } = useAuth();
  const profile = userProfile;
  const profileReady = isProfileComplete(userProfile);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Estado del modal de edición
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCedula, setEditCedula] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const goCompleteProfile = () => {
    router.push({
      pathname: '/complete-profile',
      params: { email: user?.email ?? profile?.email ?? '' },
    });
  };

  const openEditModal = () => {
    setEditName(profile?.name || '');
    setEditPhone(vePhoneDigitsFromStored(profile?.phone || ''));
    setEditCedula(profile?.cedula || '');
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    const trimmedName = sanitizeFullName(editName);
    const nameError = getFullNameError(trimmedName);
    if (nameError) {
      Alert.alert('Nombre inválido', nameError);
      return;
    }
    if (!user?.uid) {
      Alert.alert('Sesión', 'Inicia sesión de nuevo para guardar tu perfil.');
      return;
    }

    const trimmedCedula = sanitizeCedulaFull(editCedula);
    const trimmedPhone = formatVePhoneForStorage(editPhone);

    if (trimmedCedula && !isValidCedulaFull(trimmedCedula)) {
      Alert.alert('Cédula inválida', 'Formato V-12345678 o E-12345678 (6 a 8 dígitos).');
      return;
    }

    if (!trimmedCedula) {
      Alert.alert('Cédula requerida', 'Ingresa tu cédula de identidad.');
      return;
    }

    if (!editPhone.trim() || !isValidVePhoneDigits(editPhone)) {
      Alert.alert('Teléfono inválido', 'Ingresa 10 dígitos de móvil venezolano (ej. 4141234567).');
      return;
    }

    if (trimmedCedula) {
      const cedulaCheck = await checkUniqueField('cedula', trimmedCedula, user.uid);
      if (!cedulaCheck.success) {
        Alert.alert('No se pudo verificar la cédula', cedulaCheck.error || 'Revisa tu conexión.');
        return;
      }
      if (!cedulaCheck.isUnique) {
        Alert.alert('Cédula registrada', 'Este número de cédula ya está en otra cuenta.');
        return;
      }
    }

    if (trimmedPhone) {
      const phoneCheck = await checkUniqueField('phone', trimmedPhone, user.uid);
      if (!phoneCheck.success) {
        Alert.alert('No se pudo verificar el teléfono', phoneCheck.error || 'Revisa tu conexión.');
        return;
      }
      if (!phoneCheck.isUnique) {
        Alert.alert('Teléfono registrado', 'Este teléfono ya está asociado a otra cuenta.');
        return;
      }
    }

    setIsSaving(true);
    const result = await updateProfile({
      name: trimmedName,
      phone: trimmedPhone,
      cedula: trimmedCedula,
      email: user.email ?? profile?.email,
    });
    setIsSaving(false);
    if (result.success) {
      setEditModalVisible(false);
      Alert.alert("¡Actualizado!", "Tu perfil fue actualizado correctamente.");
    } else {
      Alert.alert("Error", result.error || "No se pudo actualizar el perfil.");
    }
  };

  const pickImage = async () => {
    if (!user?.uid) {
      Alert.alert('Sesión', 'Inicia sesión de nuevo para cambiar tu foto.');
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        "Permisos necesarios",
        "Necesitamos acceso a tu galería para que puedas subir una foto de perfil."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.35,
      base64: true,
    });

    if (result.canceled || !user?.uid) return;

    const asset = result.assets[0];
    const rawB64 = asset.base64;
    if (!rawB64) {
      Alert.alert('Imagen', 'No se pudo leer la foto. Prueba con otra imagen.');
      return;
    }

    const base64Image = `data:image/jpeg;base64,${rawB64}`;
    const maxChars = 900_000;
    if (base64Image.length > maxChars) {
      Alert.alert(
        'Imagen demasiado grande',
        'Elige una foto más pequeña o recórtala en la galería antes de subirla.'
      );
      return;
    }

    setUploadingPhoto(true);
    try {
      const updateResult = await updateProfile({ avatar: base64Image });

      if (updateResult.success) {
        Alert.alert('¡Éxito!', 'Tu foto de perfil se guardó correctamente.');
      } else {
        Alert.alert('Error', updateResult.error || 'No se pudo guardar la foto de perfil.');
      }
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Cerrar Sesión", "¿Estás seguro de que quieres salir?", [
      { text: "Cancelar", style: "cancel" },
      { 
        text: "Sí, Salir", 
        style: "destructive", 
        onPress: async () => { 
          await signOut();
          router.replace('/'); 
        } 
      }
    ]);
  };

  const formatCedula = (cedula: string) => {
    if (!cedula) return 'N/A';
    const clean = cedula.replace(/\D/g, '');
    return clean.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        
        <View style={styles.header}>
          <Text style={styles.title}>Mi Perfil</Text>
        </View>

        <View style={styles.profileCard}>
          {profile ? (
            <>
              {!profileReady ? (
                <TouchableOpacity style={styles.incompleteBanner} onPress={goCompleteProfile} activeOpacity={0.85}>
                  <Ionicons name="information-circle-outline" size={22} color="#121212" />
                  <Text style={styles.incompleteBannerText}>
                    Tu perfil está incompleto. Toca aquí para agregar nombre, cédula y teléfono.
                  </Text>
                </TouchableOpacity>
              ) : null}

              <View style={styles.welcomeSection}>
                <View style={styles.avatarContainer}>
                  {uploadingPhoto ? (
                    <ActivityIndicator size="large" color={COLORS.accent} />
                  ) : profile.avatar ? (
                    <Image source={{ uri: profile.avatar }} style={styles.avatarImage} />
                  ) : (
                    <Ionicons name="person" size={70} color="#333" />
                  )}
                </View>

                <TouchableOpacity
                  style={[styles.editPhotoButton, uploadingPhoto && { opacity: 0.55 }]}
                  onPress={pickImage}
                  activeOpacity={0.8}
                  disabled={uploadingPhoto}
                >
                  <Ionicons name="camera" size={16} color="black" />
                  <Text style={styles.editPhotoText}>
                    {uploadingPhoto ? 'Subiendo…' : profile.avatar ? 'Cambiar Foto' : 'Subir Foto'}
                  </Text>
                </TouchableOpacity>

                <Text style={styles.profileGreeting}>{profile.name ? profile.name.split(' ')[0] : 'Usuario'}</Text>
                <Text style={styles.profileSubtitle}>Miembro SportBook</Text>
              </View>
              
              <View style={styles.divider} />
              
              <ProfileItem iconName="person-outline" label="Nombre Completo" value={profile.name} />
              <ProfileItem iconName="card-account-details-outline" iconType="MaterialCommunityIcons" label="Cédula" value={formatCedula(profile.cedula)} />
              <ProfileItem iconName="call-outline" label="Teléfono" value={profile.phone} />
              <ProfileItem iconName="mail-outline" label="Email" value={profile.email} />

              {/* BOTÓN EDITAR PERFIL */}
              <TouchableOpacity style={styles.editProfileButton} onPress={openEditModal} activeOpacity={0.8}>
                <Ionicons name="create-outline" size={18} color={COLORS.accent} />
                <Text style={styles.editProfileButtonText}>Editar Información</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.noProfile}>
              <Ionicons name="alert-circle-outline" size={60} color={COLORS.textSub} />
              <Text style={styles.noProfileText}>No hay datos registrados en tu cuenta.</Text>
              <TouchableOpacity style={styles.completeProfileButton} onPress={goCompleteProfile} activeOpacity={0.85}>
                <Ionicons name="person-add-outline" size={20} color="black" />
                <Text style={styles.completeProfileButtonText}>Completar perfil</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.spacer} />

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={20} color="#FF5252" style={styles.logoutIcon} />
          <Text style={styles.logoutText}>Cerrar Sesión</Text>
        </TouchableOpacity>
        
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* MODAL DE EDICIÓN */}
      <Modal visible={editModalVisible} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Editar Perfil</Text>
                <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                  <Ionicons name="close" size={26} color="white" />
                </TouchableOpacity>
              </View>

              <Text style={styles.editLabel}>Nombre Completo *</Text>
              <View style={styles.editInputContainer}>
                <Ionicons name="person-outline" size={18} color="#666" style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.editInput}
                  value={editName}
                  onChangeText={(t) => setEditName(sanitizeFullName(t))}
                  placeholder="Nombre y apellido"
                  placeholderTextColor="#555"
                  autoCapitalize="words"
                  maxLength={FULL_NAME_MAX}
                />
              </View>

              <Text style={styles.editLabel}>Cédula de Identidad</Text>
              <View style={styles.editInputContainer}>
                <Ionicons name="card-outline" size={18} color="#666" style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.editInput}
                  value={editCedula}
                  onChangeText={(t) => setEditCedula(sanitizeCedulaFull(t))}
                  placeholder="V-12345678"
                  placeholderTextColor="#555"
                  maxLength={VE_CEDULA_DIGITS_MAX + 2}
                />
              </View>

              <Text style={styles.editLabel}>Teléfono</Text>
              <View style={styles.editInputContainer}>
                <Ionicons name="call-outline" size={18} color="#666" style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.editInput}
                  value={editPhone}
                  onChangeText={(t) => setEditPhone(sanitizeVePhoneDigits(t))}
                  placeholder="4141234567"
                  placeholderTextColor="#555"
                  keyboardType="phone-pad"
                  maxLength={VE_PHONE_DIGITS_MAX}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
                onPress={handleSaveProfile}
                disabled={isSaving}
              >
                <Text style={styles.saveButtonText}>
                  {isSaving ? 'Guardando...' : 'Guardar Cambios'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, paddingHorizontal: 20 },
  header: { marginTop: 20, marginBottom: 25 },
  title: { fontSize: 28, fontWeight: 'bold', color: 'white' },
  
  profileCard: { backgroundColor: COLORS.card, padding: 25, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border },
  welcomeSection: { alignItems: 'center', marginBottom: 15 },
  
  avatarContainer: { width: 120, height: 120, borderRadius: 60, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center', marginBottom: 15, borderWidth: 2, borderColor: COLORS.accent, overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  
  editPhotoButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.accent, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, marginBottom: 20 },
  editPhotoText: { color: 'black', fontSize: 13, fontWeight: 'bold', marginLeft: 6 },

  profileGreeting: { color: 'white', fontSize: 22, fontWeight: 'bold', marginBottom: 4 },
  profileSubtitle: { color: COLORS.textSub, fontSize: 14 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 20 },
  profileItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  iconContainer: { backgroundColor: COLORS.bg, padding: 12, borderRadius: 12, marginRight: 15, borderWidth: 1, borderColor: COLORS.border },
  textContainer: { flex: 1 },
  label: { color: COLORS.textSub, fontSize: 12, marginBottom: 4 },
  value: { color: 'white', fontSize: 16, fontWeight: '500' },
  noProfile: { alignItems: 'center', marginVertical: 40 },
  noProfileText: { color: COLORS.textSub, marginTop: 15, textAlign: 'center', marginBottom: 20 },
  completeProfileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accent,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 14,
    gap: 8,
  },
  completeProfileButtonText: { color: 'black', fontSize: 16, fontWeight: '700' },
  incompleteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
    gap: 10,
  },
  incompleteBannerText: { flex: 1, color: '#121212', fontSize: 13, fontWeight: '600', lineHeight: 18 },

  editProfileButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.accent, borderRadius: 12, paddingVertical: 12, gap: 8, marginTop: 5 },
  editProfileButtonText: { color: COLORS.accent, fontSize: 15, fontWeight: '600' },

  spacer: { flex: 1 },
  logoutButton: { backgroundColor: COLORS.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 18, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, marginTop: 20 },
  logoutIcon: { marginRight: 10 },
  logoutText: { color: '#FF5252', fontSize: 16, fontWeight: 'bold' },
  
  // Modal de edición
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1C1C1E', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 28, paddingBottom: 40, borderWidth: 1, borderColor: '#2A2A2C' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { color: 'white', fontSize: 20, fontWeight: 'bold' },
  editLabel: { color: COLORS.textSub, fontSize: 12, marginBottom: 8 },
  editInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#121212', borderRadius: 12, paddingHorizontal: 15, marginBottom: 20, height: 52, borderWidth: 1, borderColor: '#2A2A2C' },
  editInput: { flex: 1, color: 'white', fontSize: 16 },
  saveButton: { backgroundColor: COLORS.accent, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 6 },
  saveButtonDisabled: { backgroundColor: '#333' },
  saveButtonText: { color: 'black', fontSize: 16, fontWeight: 'bold' },
});