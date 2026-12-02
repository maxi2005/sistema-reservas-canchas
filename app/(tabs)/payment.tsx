import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Clipboard,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useBookings } from '../context/BookingContext';
import { useAuth } from '../context/AuthContext';
import { useBcvRate } from '../context/BcvRateContext';
import { BcvRateBanner } from '../components/BcvRateBanner';
import {
  pickPaymentProofFromCamera,
  pickPaymentProofFromGallery,
} from '../lib/paymentProofImage';
import {
  BALANCE_PAYMENT_HINT,
  BALANCE_PAYMENT_LABEL,
  BOOKING_DEPOSIT_PERCENT,
  getBalanceUsd,
  getDepositUsd,
} from '../lib/bookingPolicy';
import {
  extractTimeSlotsFromDateField,
  getBookingDurationLabel,
} from '../lib/courtTimeSlots';
import { ScreenLayout } from '@/components/ScreenLayout';
import { useResponsive } from '@/hooks/useResponsive';

export default function PaymentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { addBooking } = useBookings();
  const { user } = useAuth();

  const { canchaNombre, precio, horario, sportType: sportTypeRaw, image } = params;
  const imageSource = image && !isNaN(Number(image)) ? Number(image) : 0;

  const [paymentProof, setPaymentProof] = useState<string | null>(null);
  const [pickingProof, setPickingProof] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const { rate: bcvRate, loading: loadingRate, formatBs, usdToBs, isRefreshing } = useBcvRate();

  const precioNum = precio ? Number(precio) : 0;
  const horarioStr = (horario as string) || '';
  const slotCount = extractTimeSlotsFromDateField(horarioStr)?.slots.length ?? 1;
  const depositUsd = getDepositUsd(precioNum);
  const balanceUsd = getBalanceUsd(precioNum);
  const depositBs = usdToBs(depositUsd);
  const depositBsForCopy = depositBs.toFixed(2);
  const courtNameStr = (canchaNombre as string) || 'Cancha';
  const sportTypeStr = Array.isArray(sportTypeRaw) ? sportTypeRaw[0] : sportTypeRaw;

  const bankDetails = {
    name: 'Banco Nacional de Crédito BNC',
    rif: 'J500969210',
    phone: '04120498278',
  };

  const copyToClipboard = async (text: string, fieldName: string) => {
    try {
      await Clipboard.setString(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      Alert.alert('Error', 'No se pudo copiar al portapapeles.');
    }
  };

  const copyTransferInstructions = async () => {
    const body = [
      `Reserva ${courtNameStr}`,
      horario ? `Horario: ${horario}` : '',
      `Anticipo 50%: ${formatBs(depositBs)} (tasa BCV ${formatBs(bcvRate)} / USD)`,
      `Equivalente anticipo: $${depositUsd.toFixed(2)} USD`,
      `Total turno: $${precioNum.toFixed(2)} USD · ${BALANCE_PAYMENT_LABEL}: $${balanceUsd.toFixed(2)} USD`,
      '',
      'Pago móvil a:',
      `Banco: ${bankDetails.name}`,
      `RIF: ${bankDetails.rif}`,
      `Teléfono: ${bankDetails.phone}`,
    ]
      .filter(Boolean)
      .join('\n');
    await copyToClipboard(body, 'all');
  };

  const handlePickGallery = async () => {
    setPickingProof(true);
    try {
      const uri = await pickPaymentProofFromGallery();
      if (uri) setPaymentProof(uri);
    } finally {
      setPickingProof(false);
    }
  };

  const handlePickCamera = async () => {
    setPickingProof(true);
    try {
      const uri = await pickPaymentProofFromCamera();
      if (uri) setPaymentProof(uri);
    } finally {
      setPickingProof(false);
    }
  };

  const handleSendPayment = async () => {
    if (isProcessing) return;
    if (!paymentProof) {
      Alert.alert('Comprobante requerido', 'Sube una foto del comprobante de tu pago móvil para continuar.');
      return;
    }

    if (!user?.uid) {
      Alert.alert('Sesión', 'Inicia sesión de nuevo para enviar tu reserva.');
      return;
    }

    setIsProcessing(true);
    try {
      const parsedSlots = extractTimeSlotsFromDateField(horarioStr);
      const newBooking = {
        courtName: courtNameStr,
        date: horarioStr || 'Fecha Pendiente',
        time: getBookingDurationLabel(courtNameStr, slotCount),
        timeSlots: parsedSlots?.slots,
        ...(sportTypeStr ? { sportType: String(sportTypeStr) } : {}),
        price: precioNum,
        depositPaid: depositUsd,
        balanceDue: balanceUsd,
        depositPercent: BOOKING_DEPOSIT_PERCENT,
        status: 'pending' as const,
        paymentProof,
        image: imageSource,
      };

      const result = await addBooking(newBooking);

      if (result.success) {
        router.replace({
          pathname: '/booking-confirmation' as any,
          params: {
            bookingId: result.id || '',
            canchaNombre: courtNameStr,
            horario: (horario as string) || '',
            precio: precioNum,
            anticipo: depositUsd,
            saldo: balanceUsd,
            paymentMethod: 'mobile',
            status: 'pending',
          },
        });
      } else {
        Alert.alert('Error', result.error || 'No se pudo procesar el pago. Intenta nuevamente.');
      }
    } catch (error) {
      console.error('Error guardando reserva de pago:', error);
      Alert.alert('Error', 'No se pudo procesar el pago. Intenta nuevamente.');
    } finally {
      setIsProcessing(false);
    }
  };

  const { moderate, isCompact } = useResponsive();

  return (
    <ScreenLayout
      keyboard
      footer={
        <TouchableOpacity
          style={[
            styles.continueButton,
            (isProcessing || !paymentProof) && styles.continueButtonDisabled,
          ]}
          onPress={handleSendPayment}
          disabled={isProcessing || !paymentProof}
        >
          <Text style={styles.continueButtonText}>
            {isProcessing ? 'Enviando...' : 'Enviar reserva con comprobante'}
          </Text>
        </TouchableOpacity>
      }
    >
      <StatusBar style="light" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isCompact && { fontSize: moderate(18) }]}>Pago</Text>
        <View style={{ width: 24 }} />
      </View>
          <View style={styles.bookingSummaryCard}>
            {imageSource ? (
              <Image source={imageSource} style={styles.bookingSummaryImage} />
            ) : null}
            <View style={styles.bookingSummaryTextCol}>
              <Text style={styles.bookingSummaryLabel}>Tu reserva</Text>
              <Text style={styles.bookingSummaryCourt}>{courtNameStr}</Text>
              {sportTypeStr ? (
                <Text style={styles.bookingSummaryHorario}>{String(sportTypeStr)}</Text>
              ) : null}
              {horario ? (
                <Text style={styles.bookingSummaryHorario}>{horario as string}</Text>
              ) : null}
              <View style={styles.bookingSummaryRow}>
                <Text style={styles.bookingSummaryMuted}>Total turno</Text>
                <Text style={styles.bookingSummaryUsd}>${precioNum.toFixed(2)} USD</Text>
              </View>
              <View style={styles.bookingSummaryRow}>
                <Text style={styles.bookingSummaryMuted}>Anticipo 50% (ahora)</Text>
                <Text style={[styles.bookingSummaryUsd, { color: '#00E676' }]}>
                  ${depositUsd.toFixed(2)} USD
                </Text>
              </View>
              <View style={styles.bookingSummaryRow}>
                <Text style={styles.bookingSummaryMuted}>{BALANCE_PAYMENT_LABEL}</Text>
                <Text style={styles.bookingSummaryUsd}>${balanceUsd.toFixed(2)} USD</Text>
              </View>
              <View style={styles.bookingSummaryRow}>
                <Text style={styles.bookingSummaryMuted}>Pago móvil anticipo</Text>
                {loadingRate ? (
                  <Text style={styles.bookingSummaryBs}>…</Text>
                ) : (
                  <Text style={styles.bookingSummaryBs}>{formatBs(depositBs)}</Text>
                )}
              </View>
              {!loadingRate && (
                <TouchableOpacity
                  style={styles.copyMontoBtn}
                  onPress={() => copyToClipboard(depositBsForCopy, 'monto')}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={copiedField === 'monto' ? 'checkmark-circle' : 'copy-outline'}
                    size={18}
                    color="#00E676"
                  />
                  <Text style={styles.copyMontoBtnText}>
                    {copiedField === 'monto' ? 'Monto copiado' : 'Copiar monto en bolívares'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <BcvRateBanner compact />

          <Text style={styles.flowHint}>
            Paga el anticipo del 50% por pago móvil (datos abajo) y sube el comprobante.{' '}
            {BALANCE_PAYMENT_HINT}
          </Text>

          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>1 · Datos para transferir</Text>
          </View>

          <View style={styles.bankInfoCard}>
            <Text style={styles.bankInfoTitle}>Realiza tu pago móvil a</Text>

            <View style={styles.bankDetailRow}>
              <Text style={styles.bankLabel}>Banco</Text>
              <Text style={styles.bankValue}>{bankDetails.name}</Text>
            </View>

            <View style={styles.bankDetailRow}>
              <Text style={styles.bankLabel}>RIF</Text>
              <TouchableOpacity
                style={styles.copyRow}
                onPress={() => copyToClipboard(bankDetails.rif, 'rif')}
              >
                <Text style={styles.bankValue}>{bankDetails.rif}</Text>
                <Ionicons
                  name={copiedField === 'rif' ? 'checkmark-circle' : 'copy-outline'}
                  size={16}
                  color="#00E676"
                  style={{ marginLeft: 8 }}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.bankDetailRow}>
              <Text style={styles.bankLabel}>Teléfono</Text>
              <TouchableOpacity
                style={styles.copyRow}
                onPress={() => copyToClipboard(bankDetails.phone, 'phone')}
              >
                <Text style={styles.bankValue}>{bankDetails.phone}</Text>
                <Ionicons
                  name={copiedField === 'phone' ? 'checkmark-circle' : 'copy-outline'}
                  size={16}
                  color="#00E676"
                  style={{ marginLeft: 8 }}
                />
              </TouchableOpacity>
            </View>

            {copiedField && copiedField !== 'monto' ? (
              <View style={styles.copiedBanner}>
                <Ionicons name="checkmark-circle" size={14} color="#00E676" />
                <Text style={styles.copiedBannerText}>¡Copiado al portapapeles!</Text>
              </View>
            ) : null}

          </View>

          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>2 · Comprobante de pago</Text>
          </View>

          <View style={styles.proofCard}>
            <Text style={styles.proofTitle}>Foto del comprobante *</Text>
            <Text style={styles.proofHint}>
              Debe verse el monto, la fecha y la referencia del pago móvil.
            </Text>

            {paymentProof ? (
              <View style={styles.proofPreviewWrap}>
                <Image source={{ uri: paymentProof }} style={styles.proofPreview} resizeMode="contain" />
                <TouchableOpacity
                  style={styles.proofChangeBtn}
                  onPress={() => setPaymentProof(null)}
                  disabled={pickingProof}
                >
                  <Ionicons name="trash-outline" size={18} color="#FF5252" />
                  <Text style={styles.proofChangeBtnText}>Quitar foto</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.proofPlaceholder}>
                <Ionicons name="receipt-outline" size={48} color="#444" />
                <Text style={styles.proofPlaceholderText}>Aún no has subido el comprobante</Text>
              </View>
            )}

            <View style={styles.proofActions}>
              <TouchableOpacity
                style={[styles.proofPickBtn, pickingProof && styles.proofPickBtnDisabled]}
                onPress={handlePickGallery}
                disabled={pickingProof}
                activeOpacity={0.85}
              >
                {pickingProof ? (
                  <ActivityIndicator color="#00E676" size="small" />
                ) : (
                  <>
                    <Ionicons name="images-outline" size={22} color="#00E676" />
                    <Text style={styles.proofPickBtnText}>Galería</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.proofPickBtn, pickingProof && styles.proofPickBtnDisabled]}
                onPress={handlePickCamera}
                disabled={pickingProof}
                activeOpacity={0.85}
              >
                <Ionicons name="camera-outline" size={22} color="#00E676" />
                <Text style={styles.proofPickBtnText}>Cámara</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.pendingNotice}>
            <Ionicons name="information-circle-outline" size={20} color="#FBC02D" />
            <Text style={styles.pendingNoticeText}>
              Tu reserva quedará en estado{' '}
              <Text style={{ color: '#FBC02D', fontWeight: 'bold' }}>Pendiente</Text> hasta que el
              administrador revise tu comprobante.
            </Text>
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Anticipo a pagar (50%)</Text>
              {loadingRate ? (
                <Text style={styles.summaryAmount}>Calculando...</Text>
              ) : (
                <Text style={[styles.summaryAmount, { color: '#00E676' }]}>{formatBs(depositBs)}</Text>
              )}
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Anticipo USD</Text>
              <Text style={styles.summaryAmount}>${depositUsd.toFixed(2)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{BALANCE_PAYMENT_LABEL}</Text>
              <Text style={styles.summaryAmount}>${balanceUsd.toFixed(2)}</Text>
            </View>
            <View style={[styles.summaryRow, { marginBottom: 0 }]}>
              <Text style={styles.summaryLabel}>Tasa BCV</Text>
              <Text style={[styles.summaryAmount, { fontSize: 13, color: '#888' }]}>
                {loadingRate
                  ? '...'
                  : `1 USD = ${formatBs(bcvRate)}${isRefreshing ? ' ↻' : ''}`}
              </Text>
            </View>
          </View>

    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 25,
  },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: 'white', flex: 1, textAlign: 'center' },
  bookingSummaryCard: {
    flexDirection: 'row',
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#2A2A2C',
    gap: 14,
  },
  bookingSummaryImage: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#2C2C2E' },
  bookingSummaryTextCol: { flex: 1, minWidth: 0 },
  bookingSummaryLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  bookingSummaryCourt: { color: '#fff', fontSize: 17, fontWeight: '700' },
  bookingSummaryHorario: { color: '#aaa', fontSize: 13, marginTop: 4, lineHeight: 18 },
  bookingSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  bookingSummaryMuted: { color: '#888', fontSize: 13 },
  bookingSummaryUsd: { color: '#fff', fontSize: 15, fontWeight: '600' },
  bookingSummaryBs: { color: '#00E676', fontSize: 16, fontWeight: '700' },
  copyMontoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,230,118,0.12)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  copyMontoBtnText: { color: '#00E676', fontSize: 13, fontWeight: '600' },
  flowHint: { color: '#888', fontSize: 13, lineHeight: 20, marginBottom: 18 },
  stepPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,230,118,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 10,
  },
  stepPillText: { color: '#00E676', fontSize: 12, fontWeight: '700' },
  bankInfoCard: { backgroundColor: '#1C1C1E', borderRadius: 16, padding: 20, marginBottom: 20 },
  bankInfoTitle: { color: 'white', fontSize: 16, fontWeight: 'bold', marginBottom: 15 },
  bankDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  bankLabel: { color: '#888', fontSize: 14 },
  bankValue: { color: 'white', fontSize: 14, fontWeight: '500' },
  copyRow: { flexDirection: 'row', alignItems: 'center' },
  copiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,230,118,0.1)',
    borderRadius: 8,
    padding: 8,
    marginTop: 8,
    gap: 6,
  },
  copiedBannerText: { color: '#00E676', fontSize: 12, fontWeight: '600' },
  copyAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    backgroundColor: '#00E676',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  copyAllBtnText: { color: '#121212', fontSize: 14, fontWeight: '700', flex: 1 },
  proofCard: {
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#2A2A2C',
  },
  proofTitle: { color: 'white', fontSize: 16, fontWeight: 'bold', marginBottom: 8 },
  proofHint: { color: '#666', fontSize: 12, lineHeight: 18, marginBottom: 16 },
  proofPreviewWrap: { marginBottom: 16 },
  proofPreview: {
    width: '100%',
    aspectRatio: 4 / 3,
    maxHeight: 240,
    borderRadius: 12,
    backgroundColor: '#121212',
  },
  proofChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 8,
  },
  proofChangeBtnText: { color: '#FF5252', fontSize: 14, fontWeight: '600' },
  proofPlaceholder: {
    aspectRatio: 16 / 9,
    maxHeight: 160,
    minHeight: 120,
    borderRadius: 12,
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#2A2A2C',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  proofPlaceholderText: { color: '#555', fontSize: 13, marginTop: 10 },
  proofActions: { flexDirection: 'row', gap: 12 },
  proofPickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#00E676',
    borderRadius: 12,
    paddingVertical: 14,
  },
  proofPickBtnDisabled: { opacity: 0.5 },
  proofPickBtnText: { color: '#00E676', fontSize: 15, fontWeight: '600' },
  pendingNotice: {
    flexDirection: 'row',
    backgroundColor: 'rgba(251,192,45,0.08)',
    borderWidth: 1,
    borderColor: '#FBC02D',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    gap: 10,
    alignItems: 'flex-start',
  },
  pendingNoticeText: { color: '#888', fontSize: 13, flex: 1, lineHeight: 20 },
  summaryCard: { backgroundColor: '#1C1C1E', borderRadius: 16, padding: 20, marginBottom: 20 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  summaryLabel: { color: '#888', fontSize: 14 },
  summaryAmount: { color: '#00E676', fontSize: 16, fontWeight: 'bold', flexShrink: 1, textAlign: 'right' },
  continueButton: {
    backgroundColor: '#00E676',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  continueButtonDisabled: { backgroundColor: '#333', opacity: 0.7 },
  continueButtonText: { color: '#000', fontSize: 16, fontWeight: 'bold' },
});
