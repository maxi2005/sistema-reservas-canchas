import React, { useState } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, TextInput, 
  Alert, Image
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useBookings } from './context/BookingContext';
import { useAuth } from './context/AuthContext';
import { ScreenLayout } from '@/components/ScreenLayout';
import { useResponsive } from '@/hooks/useResponsive';
import {
  sanitizeCedulaFull,
  sanitizeVePhoneDigits,
  vePhoneDigitsFromStored,
  isValidCedulaFull,
  isValidVePhoneDigits,
  VE_CEDULA_DIGITS_MAX,
  VE_PHONE_DIGITS_MAX,
} from './lib/veIdentityInput';
import {
  getFullNameError,
  getSemestreError,
  getEmailError,
  sanitizeFullName,
  sanitizeShortText,
  sanitizeEmail,
  FULL_NAME_MAX,
} from './lib/formValidation';
import { extractTimeSlotsFromDateField, getBookingDurationLabel } from './lib/courtTimeSlots';

export default function StudentDataScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { addBooking } = useBookings();
  const { user, userProfile } = useAuth();

  // Datos recibidos
  const { canchaNombre: canchaRaw, horario: horarioRaw, courtNumber: courtNumberRaw, image } = params;
  const canchaNombre = Array.isArray(canchaRaw) ? canchaRaw[0] : canchaRaw;
  const horario = Array.isArray(horarioRaw) ? horarioRaw[0] : horarioRaw;
  const courtNumber = Array.isArray(courtNumberRaw) ? courtNumberRaw[0] : courtNumberRaw;
  const imageSource = image && !isNaN(Number(image)) ? Number(image) : 0;

  // Estados para los datos del estudiante
  const [nombreCompleto, setNombreCompleto] = useState(userProfile?.name || '');
  const [cedula, setCedula] = useState(userProfile?.cedula || '');
  const [carrera, setCarrera] = useState('');
  const [semestre, setSemestre] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [telefono, setTelefono] = useState(
    vePhoneDigitsFromStored(userProfile?.phone || '')
  );
  
  const [carnetImage, setCarnetImage] = useState<string | null>(null);

  const isPadelUrbe = typeof canchaNombre === 'string' && canchaNombre.includes('Urbe');
  const selectedCourt = isPadelUrbe ? (courtNumber || 'Cancha 1') : undefined;

  const companionOptions = isPadelUrbe ? ([2, 3] as const) : ([0, 1, 2, 3] as const);

  // Estados para acompañantes (Urbe: mínimo 2 personas con carnet)
  const [companionCount, setCompanionCount] = useState<number>(isPadelUrbe ? 2 : 0);
  const [companionImages, setCompanionImages] = useState<{ [key: number]: string }>({});

  const pickImage = async () => {
    // Solicitar permisos
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Se necesitan permisos de cámara para tomar una foto del carnet.');
      return;
    }

    // Tomar foto con la cámara
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 2],
      quality: 0.5,
    });

    if (!result.canceled) {
      setCarnetImage(result.assets[0].uri);
    }
  };

  const pickCompanionImage = async (index: number) => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Se necesitan permisos de cámara para continuar.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 2],
      quality: 0.5,
    });

    if (!result.canceled) {
      setCompanionImages(prev => ({ ...prev, [index]: result.assets[0].uri }));
    }
  };

  const handleReserve = async () => {
    if (isPadelUrbe && !selectedCourt) {
      Alert.alert('Cancha requerida', 'Vuelve atrás y selecciona Cancha 1 o Cancha 2.');
      return;
    }

    const nameError = getFullNameError(nombreCompleto);
    if (nameError) {
      Alert.alert('Nombre inválido', nameError);
      return;
    }

    const cedulaNorm = sanitizeCedulaFull(cedula);
    if (!isValidCedulaFull(cedulaNorm)) {
      Alert.alert('Cédula inválida', 'Usa formato V-12345678 o E-12345678 (6 a 8 dígitos).');
      return;
    }

    if (!isValidVePhoneDigits(telefono)) {
      Alert.alert('Teléfono inválido', 'Ingresa 10 dígitos de móvil venezolano (ej. 4141234567).');
      return;
    }

    const emailError = getEmailError(email);
    if (emailError) {
      Alert.alert('Correo inválido', emailError);
      return;
    }

    if (!isPadelUrbe) {
      if (!carrera.trim()) {
        Alert.alert('Carrera requerida', 'Indica tu carrera.');
        return;
      }
      const semestreError = getSemestreError(semestre);
      if (semestreError) {
        Alert.alert('Semestre inválido', semestreError);
        return;
      }
    }

    // Validar fotos faltantes de los compañeros
    const missingCompanionImages = Array.from({ length: companionCount }).some(
      (_, i) => !companionImages[i]
    );

    if (!carnetImage || missingCompanionImages) {
      Alert.alert("Datos incompletos", "Por favor completa todos los campos obligatorios y asegúrate de tomar las fotos de todos los carnets declarados.");
      return;
    }

    const carnetsArray = Array.from({ length: companionCount }).map((_, i) => companionImages[i]);
    const horarioStr = horario || 'Fecha Pendiente';
    const slotCount = extractTimeSlotsFromDateField(horarioStr)?.slots.length ?? 1;

    const newBooking = {
      courtName: canchaNombre || 'Cancha',
      ...(isPadelUrbe && selectedCourt ? { courtNumber: selectedCourt } : {}),
      date: horarioStr,
      time: getBookingDurationLabel(canchaNombre || 'Cancha', slotCount),
      timeSlots: extractTimeSlotsFromDateField(horarioStr)?.slots,
      price: 0,
      status: 'pending' as const,
      image: imageSource,
      studentData: {
        nombre: sanitizeFullName(nombreCompleto),
        cedula: cedulaNorm,
        carrera: isPadelUrbe ? '' : sanitizeShortText(carrera),
        semestre: isPadelUrbe ? '' : semestre.trim(),
        email: sanitizeEmail(email),
        telefono: telefono,
        carnetPhoto: carnetImage,
        companionCarnets: carnetsArray
      }
    };

    try {
      const result = await addBooking(newBooking);
      
      if (result.success) {
        router.replace({
          pathname: "/booking-confirmation" as any,
          params: {
            bookingId: result.id || '',
            canchaNombre: canchaNombre || 'Cancha',
            horario: horario || '',
            precio: 0,
            paymentMethod: 'free',
            status: 'pending'
          }
        });
      } else {
        Alert.alert("Error", result.error || "No se pudo registrar la reserva. Intenta nuevamente.");
      }
    } catch (error) {
      console.error('Error guardando reserva:', error);
      Alert.alert("Error", "No se pudo registrar la reserva. Intenta nuevamente.");
    }
  };

  const { isCompact, moderate } = useResponsive();

  return (
    <ScreenLayout keyboard>
      <StatusBar style="light" />
        
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isCompact && { fontSize: moderate(17) }]}>Datos del Estudiante</Text>
      </View>

        {/* TARJETA RESUMEN */}
        <View style={styles.summaryCard}>
          <View style={styles.row}>
            <Text style={styles.label}>Cancha</Text>
            <Text style={styles.valueText}>
              {canchaNombre}
              {isPadelUrbe && selectedCourt ? ` · ${selectedCourt}` : ''}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Horario</Text>
            <Text style={styles.valueText}>{horario}</Text>
          </View>
          
          <View style={styles.divider} />

          <View style={styles.row}>
            <Text style={styles.labelBold}>Tipo</Text>
            <Text style={styles.freeText}>Reserva Gratuita</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Información Personal</Text>
        
        {/* INPUT: NOMBRE COMPLETO */}
        <Text style={styles.inputLabel}>Nombre Completo *</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="person-outline" size={20} color="#666" style={styles.inputIcon} />
          <TextInput 
            style={styles.input} 
            placeholder="Ej: Luis Eduardo Pérez Martinez" 
            placeholderTextColor="#666" 
            value={nombreCompleto} 
            onChangeText={(t) => setNombreCompleto(sanitizeFullName(t))}
            maxLength={FULL_NAME_MAX}
          />
        </View>

        {/* INPUT: CÉDULA */}
        <Text style={styles.inputLabel}>Cédula de Identidad *</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="card-outline" size={20} color="#666" style={styles.inputIcon} />
          <TextInput 
            style={styles.input} 
            placeholder="Ej: V-12345678" 
            placeholderTextColor="#666" 
            value={cedula} 
            onChangeText={(t) => setCedula(sanitizeCedulaFull(t))}
            maxLength={VE_CEDULA_DIGITS_MAX + 2}
          />
        </View>

        {!isPadelUrbe ? (
          <>
            <Text style={styles.inputLabel}>Carrera *</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="school-outline" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Ej: Ingeniería informática"
                placeholderTextColor="#666"
                value={carrera}
                onChangeText={(t) => setCarrera(sanitizeShortText(t))}
              />
            </View>

            <Text style={styles.inputLabel}>Trimestre *</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="library-outline" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Ej: 5to trimestre"
                placeholderTextColor="#666"
                value={semestre}
                onChangeText={(t) => setSemestre(sanitizeShortText(t, 10))}
              />
            </View>
          </>
        ) : null}

        {/* INPUT: EMAIL */}
        <Text style={styles.inputLabel}>Correo Electrónico</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="mail-outline" size={20} color="#666" style={styles.inputIcon} />
          <TextInput 
            style={styles.input} 
            placeholder="Ej: luis@correo.com" 
            placeholderTextColor="#666" 
            keyboardType="email-address"
            value={email} 
            onChangeText={(t) => setEmail(sanitizeEmail(t))}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        {/* INPUT: TELÉFONO */}
        <Text style={styles.inputLabel}>Teléfono</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="call-outline" size={20} color="#666" style={styles.inputIcon} />
          <TextInput 
            style={styles.input} 
            placeholder="Ej: 0414-1234567" 
            placeholderTextColor="#666" 
            keyboardType="phone-pad"
            value={telefono} 
            onChangeText={(t) => setTelefono(sanitizeVePhoneDigits(t))}
            maxLength={VE_PHONE_DIGITS_MAX}
          />
        </View>

        {/* SECCIÓN FOTO DEL CARNET */}
        <Text style={styles.sectionTitle}>Foto del Carnet Estudiantil *</Text>
        
        <TouchableOpacity style={styles.imageUploadButton} onPress={pickImage}>
          {carnetImage ? (
            <Image source={{ uri: carnetImage }} style={styles.carnetImage} />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="camera-outline" size={40} color="#666" />
              <Text style={styles.imagePlaceholderText}>Tomar foto del carnet</Text>
            </View>
          )}
        </TouchableOpacity>

        {carnetImage && (
          <TouchableOpacity style={styles.changePhotoButton} onPress={pickImage}>
            <Text style={styles.changePhotoText}>Cambiar foto</Text>
          </TouchableOpacity>
        )}

        {/* SELECTOR DE ACOMPAÑANTES */}
        <Text style={styles.sectionTitle}>¿Cuántos acompañantes irán contigo?</Text>
        <View style={styles.courtSelectionContainer}>
          {companionOptions.map((num) => (
            <TouchableOpacity
              key={`comp-${num}`}
              style={[
                styles.companionOption,
                companionCount === num && styles.companionOptionSelected
              ]}
              onPress={() => setCompanionCount(num)}
            >
              <Text
                style={[
                  styles.companionOptionText,
                  companionCount === num && styles.companionOptionTextSelected
                ]}
              >
                {num === 0
                  ? 'Ninguno'
                  : `${num} persona${num > 1 ? 's' : ''}`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* SUBIDA DINÁMICA DE CARNETS ACOMPAÑANTES */}
        {Array.from({ length: companionCount }).map((_, i) => (
          <View key={`companion-${i}`} style={{ marginBottom: 20 }}>
            <Text style={[styles.sectionTitle, { fontSize: 14, color: '#888', marginBottom: 10 }]}>
              Foto Carnet Acompañante {i + 1} *
            </Text>
            
            <TouchableOpacity style={[styles.imageUploadButton, { height: 150 }]} onPress={() => pickCompanionImage(i)}>
              {companionImages[i] ? (
                <Image source={{ uri: companionImages[i] }} style={styles.carnetImage} />
              ) : (
                <View style={[styles.imagePlaceholder, { height: 150 }]}>
                  <Ionicons name="camera-outline" size={30} color="#666" />
                  <Text style={styles.imagePlaceholderText}>Tomar foto del carnet {i + 1}</Text>
                </View>
              )}
            </TouchableOpacity>
            
            {companionImages[i] && (
              <TouchableOpacity style={styles.changePhotoButton} onPress={() => pickCompanionImage(i)}>
                <Text style={styles.changePhotoText}>Cambiar foto {i + 1}</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}

        <View style={{ flex: 1 }} />

        {/* BOTÓN INFERIOR */}
        <TouchableOpacity
          style={styles.reserveButton}
          onPress={handleReserve}
        >
          <Text style={styles.reserveButtonText}>
            Enviar solicitud de reserva
          </Text>
        </TouchableOpacity>

    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 25 },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: 'white', flex: 1, flexWrap: 'wrap' },
  
  // Estilos de la Tarjeta Resumen
  summaryCard: { backgroundColor: '#1C1C1E', borderRadius: 16, padding: 20, marginBottom: 30 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  label: { color: '#888', fontSize: 14 },
  valueText: { color: 'white', fontSize: 14, fontWeight: '500', textAlign: 'right', flex: 1, marginLeft: 12 },
  labelBold: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  divider: { height: 1, backgroundColor: '#2C2C2E', marginVertical: 10 },
  freeText: { color: '#00E676', fontSize: 16, fontWeight: 'bold' },
  
  sectionTitle: { color: 'white', fontSize: 16, fontWeight: 'bold', marginBottom: 20 },
  
  // Estilos de los Inputs
  inputLabel: { color: '#888', marginBottom: 8, fontSize: 12 },
  inputContainer: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#1C1C1E', 
    borderRadius: 12, 
    paddingHorizontal: 15, 
    marginBottom: 20,
    height: 50
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, color: 'white', fontSize: 16, height: '100%' },

  // Estilos para la imagen del carnet
  imageUploadButton: {
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#2A2A2C',
    borderStyle: 'dashed',
    marginBottom: 15,
    overflow: 'hidden'
  },
  imagePlaceholder: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePlaceholderText: {
    color: '#666',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center'
  },
  carnetImage: {
    width: '100%',
    height: 200,
    resizeMode: 'cover'
  },
  changePhotoButton: {
    alignSelf: 'center',
    marginBottom: 20
  },
  changePhotoText: {
    color: '#00E676',
    fontSize: 14,
    fontWeight: '600'
  },

  courtSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  courtHint: {
    color: '#888',
    fontSize: 12,
    marginBottom: 10,
    lineHeight: 18,
  },
  // Estilos para selección de canchas
  courtSelectionContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  courtOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    borderWidth: 1,
    borderColor: '#2A2A2C',
    borderRadius: 12,
    padding: 15,
    marginHorizontal: 5,
  },
  courtOptionTextCol: {
    flex: 1,
    marginLeft: 10,
  },
  courtOptionSelected: {
    borderColor: '#00E676',
    backgroundColor: '#1C1C1E',
  },
  courtOptionOccupied: {
    borderColor: '#FF5252',
    backgroundColor: 'rgba(255, 82, 82, 0.1)',
  },
  courtOptionText: {
    color: '#666',
    fontSize: 14,
    fontWeight: '500',
  },
  courtOptionTextSelected: {
    color: '#00E676',
    fontWeight: 'bold',
  },
  courtOptionTextOccupied: {
    color: '#FF5252',
    fontWeight: '700',
  },
  courtOccupiedBadge: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    color: '#FF5252',
  },
  courtBlockedBadge: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '600',
    color: '#FF9800',
  },

  // Seleccion de Acompañantes
  companionOption: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    borderWidth: 1,
    borderColor: '#2A2A2C',
    borderRadius: 12,
    paddingVertical: 12,
    marginHorizontal: 4,
  },
  companionOptionSelected: {
    borderColor: '#00E676',
    backgroundColor: '#1C1C1E',
  },
  companionOptionText: {
    color: '#666',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  companionOptionTextSelected: {
    color: '#00E676',
    fontWeight: 'bold',
  },

  // Botón
  reserveButton: { backgroundColor: '#00E676', borderRadius: 50, paddingVertical: 16, alignItems: 'center', marginTop: 20, marginBottom: 30 },
  reserveButtonDisabled: { backgroundColor: '#333', opacity: 0.85 },
  reserveButtonText: { color: '#000', fontSize: 16, fontWeight: 'bold' },
  reserveButtonTextDisabled: { color: '#AAA', fontSize: 14 },
});
