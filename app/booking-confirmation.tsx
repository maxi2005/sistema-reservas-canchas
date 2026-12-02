import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Share,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BALANCE_PAYMENT_LABEL } from './lib/bookingPolicy';

export default function BookingConfirmationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const { bookingId, canchaNombre, horario, precio, anticipo, saldo, paymentRef, paymentMethod, status } =
    params;
  const totalUsd = precio ? Number(precio) : 0;
  const depositUsd = anticipo ? Number(anticipo) : 0;
  const balanceUsd = saldo ? Number(saldo) : Math.max(0, totalUsd - depositUsd);

  const isPending = status === 'pending';
  const isFreePending = isPending && paymentMethod === 'free';

  const goHome = () => {
    router.replace('/(tabs)/home');
  };

  const goBookings = () => {
    router.replace('/(tabs)/bookings');
  };

  const handleShare = async () => {
    try {
      const msg = isFreePending
        ? `🏟️ *SportBook - Solicitud Padel Urbe*\n\n📍 Cancha: ${canchaNombre}\n📅 Horario: ${horario}\n📷 Carnets enviados\n\n⏳ En espera de validación del administrador.`
        : isPending
        ? `🏟️ *SportBook - Reserva Pendiente*\n\n📍 Cancha: ${canchaNombre}\n📅 Horario: ${horario}\n💰 Anticipo 50%: $${depositUsd || precio}\n💵 ${BALANCE_PAYMENT_LABEL}: $${balanceUsd}\n📷 Comprobante enviado\n\n⏳ En espera de validación.`
        : `🏟️ *SportBook - Reserva Confirmada* ✅\n\n📍 Cancha: ${canchaNombre}\n📅 Horario: ${horario}\n💰 Total: $${precio}\n🆔 ID: ${bookingId}\n\n¡Nos vemos en la cancha! 🎾`;

      await Share.share({ message: msg });
    } catch {
      // silencioso
    }
  };

  const footerPad = Math.max(insets.bottom, 10);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar style="light" />
      <View style={styles.root}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollInner,
            { paddingBottom: footerPad + FOOTER_H },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            <View style={[styles.miniIcon, isPending ? styles.miniIconPending : styles.miniIconOk]}>
              <Ionicons
                name={isPending ? 'time-outline' : 'checkmark'}
                size={30}
                color={isPending ? '#FBC02D' : '#000'}
              />
            </View>
            <View style={styles.topRowText}>
              <Text style={styles.title}>
                {isFreePending ? 'Solicitud enviada' : isPending ? 'Comprobante enviado' : 'Reserva confirmada'}
              </Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                {isFreePending
                  ? 'Validación de carnets pendiente. Revisa Mis reservas.'
                  : isPending
                  ? 'Validación pendiente. Estado en Mis reservas.'
                  : 'Listo. Te esperamos en la cancha.'}
              </Text>
            </View>
          </View>

          <View style={[styles.pill, isPending ? styles.pillPending : styles.pillOk]}>
            <Text style={[styles.pillText, isPending ? styles.pillTextPending : styles.pillTextOk]}>
              {isPending ? 'Pendiente' : 'Confirmado'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Resumen</Text>
            <DetailRow icon="football-outline" label="Cancha" value={String(canchaNombre || '—')} />
            <DetailRow icon="calendar-outline" label="Horario" value={String(horario || '—')} />
            <DetailRow icon="pricetag-outline" label="Total turno" value={`$${totalUsd.toFixed(2)}`} />
            {depositUsd > 0 ? (
              <>
                <DetailRow
                  icon="cash-outline"
                  label="Anticipo pagado"
                  value={`$${depositUsd.toFixed(2)}`}
                  valueColor="#00E676"
                />
                <DetailRow
                  icon="walk-outline"
                  label={BALANCE_PAYMENT_LABEL}
                  value={`$${balanceUsd.toFixed(2)}`}
                />
              </>
            ) : null}
            {paymentMethod !== 'free' && (
              <DetailRow icon="phone-portrait-outline" label="Pago" value="Pago móvil" valueColor="#FBC02D" />
            )}
            {isFreePending ? (
              <DetailRow icon="id-card-outline" label="Carnets" value="Fotos enviadas" valueColor="#FBC02D" />
            ) : isPending ? (
              <DetailRow icon="image-outline" label="Comprobante" value="Foto enviada" valueColor="#FBC02D" />
            ) : paymentRef ? (
              <DetailRow icon="document-text-outline" label="Ref." value={String(paymentRef)} />
            ) : null}
            {bookingId ? (
              <DetailRow
                icon="qr-code-outline"
                label="ID"
                value={`#${String(bookingId).slice(0, 8).toUpperCase()}`}
              />
            ) : null}
          </View>

          {isPending ? (
            <View style={styles.hint}>
              <Ionicons name="information-circle-outline" size={17} color="#FBC02D" />
              <Text style={styles.hintText} numberOfLines={2}>
                {isFreePending
                  ? 'Un administrador verificará los carnets. Revisa Mis reservas.'
                  : 'Un administrador confirmará el pago. Revisa Mis reservas.'}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]}>
          <TouchableOpacity style={styles.footerItem} onPress={handleShare} accessibilityLabel="Compartir">
            <Ionicons name="share-social-outline" size={26} color="#00E676" />
            <Text style={styles.footerLabel}>Compartir</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.footerItem} onPress={goBookings} accessibilityLabel="Mis reservas">
            <Ionicons name="calendar-outline" size={26} color="#fff" />
            <Text style={styles.footerLabel}>Reservas</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.footerItemPrimary} onPress={goHome} accessibilityLabel="Inicio">
            <Ionicons name="home-outline" size={26} color="#000" />
            <Text style={styles.footerLabelPrimary}>Inicio</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const FOOTER_H = 88;

function DetailRow({
  icon,
  label,
  value,
  valueColor,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={15} color="#00E676" />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, valueColor ? { color: valueColor } : null]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#121212' },
  root: { flex: 1, backgroundColor: '#121212' },
  scroll: { flex: 1 },
  scrollInner: { paddingHorizontal: 20, paddingTop: 16 },

  topRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  miniIcon: {
    width: 62,
    height: 62,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniIconOk: { backgroundColor: '#00E676' },
  miniIconPending: { backgroundColor: '#FBC02D22', borderWidth: 2, borderColor: '#FBC02D' },
  topRowText: { flex: 1, minWidth: 0 },
  title: { color: '#fff', fontSize: 23, fontWeight: '800', marginBottom: 4 },
  subtitle: { color: '#8e8e93', fontSize: 14, lineHeight: 20 },

  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    marginBottom: 14,
  },
  pillOk: { backgroundColor: '#00E67618', borderWidth: 1, borderColor: '#00E67655' },
  pillPending: { backgroundColor: '#FBC02D18', borderWidth: 1, borderColor: '#FBC02D55' },
  pillText: { fontSize: 13, fontWeight: '800' },
  pillTextOk: { color: '#00E676' },
  pillTextPending: { color: '#FBC02D' },

  card: {
    backgroundColor: '#1c1c1e',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2c2c2e',
  },
  cardTitle: { color: '#fff', fontSize: 14, fontWeight: '700', marginBottom: 10, opacity: 0.95 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#121212',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#2c2c2e',
  },
  rowLabel: { color: '#8e8e93', fontSize: 13, width: 64 },
  rowValue: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'right' },

  hint: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FBC02D10',
    borderWidth: 1,
    borderColor: '#FBC02D33',
  },
  hintText: { flex: 1, color: '#8e8e93', fontSize: 13, lineHeight: 18 },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: '#121212',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#3a3a3c',
    paddingTop: 10,
    paddingHorizontal: 8,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.35, shadowRadius: 6 },
      android: { elevation: 12 },
    }),
  },
  footerItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  footerItemPrimary: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#00E676',
    marginHorizontal: 3,
  },
  footerLabel: { color: '#aeaeb2', fontSize: 12, fontWeight: '700', marginTop: 4 },
  footerLabelPrimary: { color: '#000', fontSize: 12, fontWeight: '800', marginTop: 4 },
});
