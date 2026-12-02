import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { APP } from '@/constants/theme';
import { formatUsd, normalizeUsdPrice } from '../lib/bcvRate';
import { useBookings } from '../context/BookingContext';
import {
  CANCEL_MIN_HOURS_BEFORE,
  compareBookingsNewestFirst,
  isBookingSlotEnded,
} from '../lib/bookingTime';
import { BALANCE_PAYMENT_LABEL, getBalanceUsd, getDepositUsd } from '../lib/bookingPolicy';
import { useResponsive } from '@/hooks/useResponsive';

const getCourtImage = (courtName: string) => {
  if (!courtName) return require('../../assets/images/LaCantera.jpg');
  const name = courtName.toLowerCase();
  if (name.includes('urbe')) return require('../../assets/images/PadelUrbe.jpg');
  if (name.includes('cantera')) return require('../../assets/images/LaCantera.jpg');
  if (name.includes('caimanera')) return require('../../assets/images/LaCaimanera.jpg');
  return require('../../assets/images/LaCantera.jpg');
};

type TabType = 'upcoming' | 'pending' | 'history';

const STATUS_COLORS: Record<string, string> = {
  upcoming: '#00E676',
  pending: '#FBC02D',
  completed: '#888',
  cancelled: '#FF5252',
};

const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Confirmado',
  pending: 'Pendiente',
  completed: 'Completado',
  cancelled: 'Cancelado',
};

export default function BookingsScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('upcoming');
  const [refreshing, setRefreshing] = useState(false);
  const { bookings, loading, bookingsError, updateBookingStatus, refreshBookings, cancelBookingWithRefund } =
    useBookings();
  const { screenPadding, listBottomPad, moderate } = useResponsive();
  const thumbW = moderate(84);
  const thumbH = moderate(120);

  useFocusEffect(
    useCallback(() => {
      void refreshBookings('soft');
    }, [refreshBookings])
  );

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshBookings('soft');
    } finally {
      setRefreshing(false);
    }
  }, [refreshBookings]);

  const filteredBookings = useMemo(() => {
    const filtered = bookings.filter((item: any) => {
      const ended = isBookingSlotEnded(item);
      if (activeTab === 'upcoming') {
        return item.status === 'upcoming' && !ended;
      }
      if (activeTab === 'pending') return item.status === 'pending';
      if (activeTab === 'history') {
        return (
          item.status === 'completed' ||
          item.status === 'cancelled' ||
          (item.status === 'upcoming' && ended)
        );
      }
      return false;
    });

    if (activeTab === 'history') {
      return [...filtered].sort(compareBookingsNewestFirst);
    }
    return filtered;
  }, [bookings, activeTab]);

  const pendingCount = bookings.filter((b: any) => b.status === 'pending').length;

  const handleFinished = (id: string) => {
    Alert.alert("Confirmar Partido", "¿Ya terminaste de jugar este partido?", [
      { text: "No todavía", style: "cancel" },
      { 
        text: "Sí, ya jugué", 
        onPress: async () => {
          const result = await updateBookingStatus(id, 'completed');
          if (!result.success) {
            Alert.alert("Error", result.error || "No se pudo actualizar el estado de la reserva.");
          }
        }
      }
    ]);
  };

  const handleCancel = (id: string) => {
    const booking = bookings.find((b: any) => b.id === id);
    const msg = booking?.status === 'upcoming'
      ? `¿Cancelar esta reserva? Solo puedes cancelar hasta ${CANCEL_MIN_HOURS_BEFORE} horas antes del turno.`
      : '¿Cancelar esta reserva? Esta acción no se puede deshacer.';

    Alert.alert('Cancelar Reserva', msg, [
      { text: "No, mantener", style: "cancel" },
      {
        text: "Sí, cancelar",
        style: "destructive",
        onPress: async () => {
          const result = await cancelBookingWithRefund(id);
          if (result.success) {
            Alert.alert("Cancelada", "Tu reserva ha sido cancelada.");
          } else {
            Alert.alert("Error", result.error || "No se pudo cancelar la reserva.");
          }
        },
      },
    ]);
  };

  const renderBookingItem = ({ item }: { item: any }) => {
    const imageSource = getCourtImage(item.courtName || '');
    const statusColor = STATUS_COLORS[item.status] || '#888';
    const statusLabel = STATUS_LABELS[item.status] || item.status;
    const slotEnded = isBookingSlotEnded(item);
    const isPending = item.status === 'pending';
    const isUpcoming = item.status === 'upcoming' && !slotEnded;
    const isPastUnconfirmed = item.status === 'upcoming' && slotEnded;
    const isCancelled = item.status === 'cancelled';
    
    return (
      <View style={[styles.card, isPending && styles.cardPending]}>
        <Image source={imageSource} style={[styles.cardImage, { width: thumbW, height: thumbH }]} />
        
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <View style={styles.courtInfo}>
              <Text style={styles.courtName}>{item.courtName || 'Cancha'}</Text>
              {item.sportType ? (
                <Text style={styles.courtNumber}>{item.sportType}</Text>
              ) : null}
              {item.courtNumber && (
                <Text style={styles.courtNumber}>{item.courtNumber}</Text>
              )}
            </View>
            <View style={[styles.statusBadge, { backgroundColor: `${statusColor}15`, borderColor: `${statusColor}60` }]}>
              <Ionicons 
                name={isPending ? "time-outline" : isUpcoming ? "checkmark-circle" : isCancelled ? "close-circle" : "checkmark-done"} 
                size={11} 
                color={statusColor} 
              />
              <Text style={[styles.statusText, { color: statusColor }]}>
                {isPastUnconfirmed ? 'Turno pasado' : statusLabel}
              </Text>
            </View>
          </View>

          {isPastUnconfirmed ? (
            <View style={styles.pastNotice}>
              <Text style={styles.pastNoticeText}>
                Este turno ya terminó. Confírmalo para moverlo al historial.
              </Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Ionicons name="calendar-outline" size={14} color="#888" />
            <Text style={styles.infoText}>{item.date || 'Fecha'}</Text>
          </View>
          
          <View style={styles.infoRow}>
            <Ionicons name="time-outline" size={14} color="#888" />
            <Text style={styles.infoText}>{item.time || 'Hora'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="cash-outline" size={14} color="#888" />
            <Text style={normalizeUsdPrice(item.price) === 0 ? styles.freePriceText : styles.priceText}>
              {normalizeUsdPrice(item.price) === 0
                ? 'GRATIS'
                : item.depositPaid != null
                  ? `Anticipo ${formatUsd(item.depositPaid)} · Total ${formatUsd(item.price)}`
                  : formatUsd(item.price)}
            </Text>
          </View>
          {normalizeUsdPrice(item.price) > 0 && (item.depositPaid != null || !item.courtName?.includes('Urbe')) ? (
            <Text style={styles.depositHint}>
              {BALANCE_PAYMENT_LABEL}:{' '}
              {formatUsd(
                item.balanceDue != null
                  ? item.balanceDue
                  : getBalanceUsd(normalizeUsdPrice(item.price))
              )}
              {item.depositPaid == null && item.status === 'pending'
                ? ` (anticipo ${formatUsd(getDepositUsd(normalizeUsdPrice(item.price)))} en revisión)`
                : ''}
            </Text>
          ) : null}

          {/* REFERENCIA PARA PENDIENTES */}
          {isPending && (item.paymentProof || item.paymentProofUrl || item.paymentRef) && (
            <View style={styles.refRow}>
              <Ionicons
                name={item.paymentProof || item.paymentProofUrl ? 'image-outline' : 'document-text-outline'}
                size={13}
                color="#FBC02D"
              />
              <Text style={styles.refText}>
                {item.paymentProof || item.paymentProofUrl
                  ? 'Comprobante enviado — en revisión'
                  : `Ref: ${item.paymentRef}`}
              </Text>
            </View>
          )}

          {/* AVISO PENDIENTE */}
          {isPending && (
            <View style={styles.pendingNotice}>
              <Ionicons name="hourglass-outline" size={13} color={APP.pending} style={{ marginRight: 6 }} />
              <Text style={styles.pendingNoticeText}>Esperando validación del administrador</Text>
            </View>
          )}

          {/* BOTONES DE ACCIÓN */}
          {(isUpcoming || isPending || isPastUnconfirmed) && (
            <View style={styles.actionButtonsRow}>
              {isUpcoming || isPending ? (
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => handleCancel(item.id)}
                >
                  <Text style={styles.cancelButtonText}>Cancelar</Text>
                </TouchableOpacity>
              ) : null}

              {(isUpcoming || isPastUnconfirmed) && (
                <TouchableOpacity
                  style={[styles.actionButton, isPastUnconfirmed && { flex: 1 }]}
                  onPress={() => handleFinished(item.id)}
                >
                  <Text style={styles.actionButtonText}>
                    {isPastUnconfirmed ? 'Confirmar que jugué' : 'Ya jugué'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="light" />
      <View style={[styles.header, { paddingHorizontal: screenPadding }]}>
        <Text style={styles.title}>Mis Reservas</Text>
      </View>

      {/* TABS */}
      <View style={[styles.tabsContainer, { paddingHorizontal: screenPadding }]}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'upcoming' && styles.activeTab]} 
          onPress={() => setActiveTab('upcoming')}
        >
          <Text style={[styles.tabText, activeTab === 'upcoming' && styles.activeTabText]}>Próximas</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'pending' && styles.activeTab]} 
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.activeTabText]}>Pendientes</Text>
          {pendingCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pendingCount}</Text>
            </View>
          )}
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'history' && styles.activeTab]} 
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>Historial</Text>
        </TouchableOpacity>
      </View>

      {bookingsError && !loading ? (
        <View style={styles.errorBanner}>
          <Ionicons name="cloud-offline-outline" size={22} color="#FF5252" style={{ marginRight: 10 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorTitle}>No se pudieron cargar las reservas</Text>
            <Text style={styles.errorSub}>{bookingsError}</Text>
          </View>
          <TouchableOpacity onPress={() => void refreshBookings('full')} style={styles.retryChip} hitSlop={8}>
            <Text style={styles.retryChipText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#00E676" />
          <Text style={styles.loadingText}>Cargando reservas...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredBookings}
          renderItem={renderBookingItem}
          keyExtractor={item => item.id}
          contentContainerStyle={[styles.listContent, { paddingHorizontal: screenPadding, paddingBottom: listBottomPad }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onPullRefresh}
              tintColor="#00E676"
              colors={['#00E676']}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="calendar-clear-outline" size={64} color="#333" />
              <Text style={styles.emptyText}>
                {bookingsError
                  ? 'Desliza hacia abajo o pulsa Reintentar para volver a cargar.'
                  : activeTab === 'pending'
                    ? 'No tienes reservas pendientes.'
                    : activeTab === 'history'
                      ? 'No tienes historial de reservas.'
                      : 'No tienes reservas próximas.'}
              </Text>
              {!bookingsError && activeTab !== 'history' ? (
                <Text style={styles.emptySubtext}>
                  {activeTab === 'pending'
                    ? 'Cuando envíes un pago aparecerá aquí.'
                    : 'Reserva una cancha desde Inicio.'}
                </Text>
              ) : null}
              {!bookingsError && activeTab === 'upcoming' ? (
                <TouchableOpacity
                  style={styles.emptyCta}
                  onPress={() => router.push('/(tabs)/home')}
                  activeOpacity={0.85}
                >
                  <Text style={styles.emptyCtaText}>Ir a Inicio</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: APP.bg },
  header: { marginBottom: 20 },
  title: { fontSize: 28, fontWeight: 'bold', color: 'white' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#666', fontSize: 16 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#2A1515',
    borderWidth: 1,
    borderColor: '#FF525240',
  },
  errorTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  errorSub: { color: '#AAA', fontSize: 12, marginTop: 4 },
  retryChip: {
    backgroundColor: '#00E676',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryChipText: { color: '#000', fontSize: 12, fontWeight: '700' },
  
  tabsContainer: { flexDirection: 'row', marginBottom: 20, flexWrap: 'wrap', gap: 8 },
  tab: { marginRight: 12, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  activeTab: { borderBottomWidth: 2, borderBottomColor: '#00E676' },
  tabText: { color: '#666', fontSize: 15, fontWeight: '600' },
  activeTabText: { color: '#00E676' },
  badge: { backgroundColor: '#FBC02D', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1, minWidth: 18, alignItems: 'center' },
  badgeText: { color: '#000', fontSize: 11, fontWeight: 'bold' },
  
  listContent: {},
  card: { flexDirection: 'row', backgroundColor: '#1C1C1E', borderRadius: 16, marginBottom: 16, padding: 12, borderWidth: 1, borderColor: '#2A2A2C' },
  cardPending: { borderColor: '#FBC02D40' },
  cardImage: { borderRadius: 12, marginRight: 15, backgroundColor: '#333', resizeMode: 'cover' },
  cardContent: { flex: 1, justifyContent: 'center' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  courtInfo: { flex: 1, marginRight: 8 },
  courtName: { color: 'white', fontSize: 15, fontWeight: 'bold' },
  courtNumber: { color: '#00E676', fontSize: 12, fontWeight: '600', marginTop: 2 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1, gap: 4 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  infoText: { color: '#AAA', fontSize: 12, marginLeft: 6 },
  priceText: { color: APP.accent, fontSize: 12, marginLeft: 6, fontWeight: 'bold' },
  freePriceText: { color: '#00E676', fontSize: 12, marginLeft: 6, fontWeight: 'bold' },
  
  refRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 5 },
  refText: { color: '#FBC02D', fontSize: 11, fontWeight: '500' },
  depositHint: { color: '#666', fontSize: 11, marginLeft: 22, marginTop: 2, marginBottom: 4 },
  
  pendingNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251,192,45,0.07)',
    borderRadius: 6,
    padding: 6,
    marginTop: 6,
  },
  pendingNoticeText: { color: APP.pending, fontSize: 11, flex: 1 },
  pastNotice: {
    backgroundColor: 'rgba(136,136,136,0.12)',
    borderRadius: 6,
    padding: 8,
    marginBottom: 8,
  },
  pastNoticeText: { color: '#AAA', fontSize: 11, lineHeight: 15 },

  actionButtonsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 8 },
  actionButton: { flex: 1, backgroundColor: '#333', paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  actionButtonText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
  cancelButton: { flex: 1, backgroundColor: 'rgba(255, 82, 82, 0.1)', borderWidth: 1, borderColor: '#FF5252', paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  cancelButtonText: { color: '#FF5252', fontSize: 12, fontWeight: 'bold' },
  
  emptyState: { alignItems: 'center', marginTop: 50, paddingHorizontal: 24 },
  emptyText: { color: '#666', marginTop: 16, fontSize: 14, textAlign: 'center' },
  emptySubtext: { color: '#555', marginTop: 8, fontSize: 13, textAlign: 'center' },
  emptyCta: {
    marginTop: 20,
    backgroundColor: APP.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyCtaText: { color: '#000', fontSize: 14, fontWeight: '700' },
});