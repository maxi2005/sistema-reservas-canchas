import React from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AUTH } from '@/constants/authTheme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** Texto orientativo; sustituye por tu política legal real o enlace web. */
const TERMS_BODY = `SportBook — Reservas de canchas de fútbol y pádel

1. Servicio
SportBook facilita la reserva de canchas deportivas entre usuarios y proveedores. Los horarios y precios mostrados dependen de cada sede.

2. Cuenta
Eres responsable de la confidencialidad de tu cuenta y contraseña. Debes proporcionar datos veraces al registrarte.

3. Reservas y pagos
Las condiciones de pago, cancelación y reembolso pueden variar según la cancha. Revisa siempre el detalle antes de confirmar una reserva.

4. Uso aceptable
No está permitido usar la aplicación de forma fraudulenta, para revender reservas sin autorización o para actividades ilícitas.

5. Cambios
Podemos actualizar estos términos. El uso continuado de la app tras cambios implica su aceptación.

6. Contacto
Para dudas sobre reservas o estos términos, contacta al soporte de SportBook a través de los canales indicados en la app.

Última actualización: referencia interna de la app.`;

export function TermsModal({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.title}>Términos y Condiciones</Text>
          <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Ionicons name="close" size={28} color={AUTH.white} />
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.body}>{TERMS_BODY}</Text>
        </ScrollView>
        <TouchableOpacity style={styles.btn} onPress={onClose} activeOpacity={0.85}>
          <Text style={styles.btnText}>Entendido</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AUTH.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AUTH.borderSubtle,
  },
  title: { color: AUTH.white, fontSize: 18, fontWeight: '700', flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 32 },
  body: { color: AUTH.sub, fontSize: 15, lineHeight: 24 },
  btn: {
    margin: 20,
    backgroundColor: AUTH.accent,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnText: { color: '#000', fontSize: 16, fontWeight: '700' },
});
