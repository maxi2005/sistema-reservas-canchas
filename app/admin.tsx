import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  Alert, ActivityIndicator, Modal, TextInput,
  ScrollView, RefreshControl, Linking, Image,
  KeyboardAvoidingView, Platform, Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import {
  getAllPendingBookings,
  getAllBookingsAdmin,
  approveBooking,
  markBookingCompletedByAdmin,
  markBookingCheckedInByAdmin,
  rejectBooking,
  createCourtSlotBlock,
  deleteCourtSlotBlock,
  getAllCourtSlotBlocks,
  deleteAllBookingsAdmin,
  type CourtSlotBlock,
} from './config/firebase';
import { useAuth } from './context/AuthContext';
import { isAdminUser } from './config/adminAccounts';
import { scheduleBookingReminder } from './lib/bookingReminders';
import { useBcvRate } from './context/BcvRateContext';
import { BcvRateBanner } from './components/BcvRateBanner';
import { computeAdminStats } from './lib/adminStats';
import { formatBs, formatUsd } from './lib/bcvRate';
import { isPendingApprovalExpired } from './lib/bookingTime';
import { getDepositUsd, BOOKING_MAX_ADVANCE_DAYS } from './lib/bookingPolicy';
import { generateBookingDays, getTimeSlotsForCourt, isUrbeCourt } from './lib/courtTimeSlots';
import { useResponsive, gridItemWidth } from '@/hooks/useResponsive';

const COLORS = {
  bg: '#0A0A0A',
  card: '#141414',
  card2: '#1C1C1E',
  border: '#252525',
  accent: '#00E676',
  yellow: '#FBC02D',
  red: '#FF5252',
  blue: '#448AFF',
  textMain: '#FFFFFF',
  textSub: '#888888',
};

const COURTS = ['Todas', 'La Cantera Soccer', 'La Caimanera', 'Padel Urbe'];
const ADMIN_COURTS = ['La Cantera Soccer', 'La Caimanera', 'Padel Urbe'];

function useKeyboardBottomInset(active: boolean) {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (!active) {
      setInset(0);
      return;
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setInset(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setInset(0));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [active]);

  return inset;
}

function getBookingContactPhone(item: any): string {
  const studentPhone = item.studentData?.telefono;
  return String(studentPhone || item.userPhone || item.paymentPhone || '').replace(/\D/g, '');
}

function isCarnetBooking(item: any): boolean {
  const student = item.studentData;
  if (!student) return false;
  return Boolean(student.carnetPhoto || (student.companionCarnets?.length ?? 0) > 0);
}

function buildAdminWhatsAppMessage(item: any): string {
  const name = item.studentData?.nombre || item.userName || 'usuario';
  const court = item.courtName || 'la cancha';
  const date = item.date || '';
  if (item.status === 'pending') {
    if (isCarnetBooking(item)) {
      return `Hola ${name}, escribo desde SportBook sobre tu solicitud en *${court}* para el *${date}*. Estamos revisando los carnets enviados.`;
    }
    return `Hola ${name}, escribo desde SportBook sobre tu reserva en *${court}* para el *${date}*. ¿Podemos confirmar los datos del pago?`;
  }
  if (item.status === 'upcoming') {
    return `Hola ${name}, te escribo desde SportBook sobre tu reserva confirmada en *${court}* para el *${date}*.`;
  }
  if (item.status === 'completed') {
    return `Hola ${name}, gracias por jugar en *${court}*. ¿Cómo estuvo tu experiencia en SportBook?`;
  }
  return `Hola ${name}, te escribo desde SportBook sobre tu reserva en *${court}* (${date}).`;
}

function openWhatsAppContact(item: any) {
  const phone = getBookingContactPhone(item);
  if (phone.length < 10) {
    Alert.alert('Sin teléfono', 'Esta reserva no tiene un número de contacto registrado.');
    return;
  }
  const msg = encodeURIComponent(buildAdminWhatsAppMessage(item));
  Linking.openURL(`https://wa.me/58${phone.slice(-10)}?text=${msg}`);
}

const STATUS_MAP: Record<string, { label: string; color: string; icon: any }> = {
  pending:   { label: 'Pendiente',   color: COLORS.yellow, icon: 'time-outline' },
  upcoming:  { label: 'Confirmada',  color: COLORS.accent,  icon: 'checkmark-circle-outline' },
  completed: { label: 'Completada',  color: COLORS.textSub, icon: 'checkmark-done-outline' },
  cancelled: { label: 'Cancelada',   color: COLORS.red,     icon: 'close-circle-outline' },
};

type TabType = 'pending' | 'all' | 'blocks';
type StageFilter = 'all' | 'pendingCheckIn' | 'onCourt' | 'finished';

// ─── TARJETA DE RESERVA ────────────────────────────────────────────────────
function BookingCard({
  item,
  onApprove,
  onCheckIn,
  onFinalize,
  onReject,
  showActions,
}: {
  item: any;
  onApprove: (id: string) => void;
  onCheckIn: (id: string) => void;
  onFinalize: (id: string) => void;
  onReject: (id: string) => void;
  showActions: boolean;
}) {
  const { formatPriceDual, formatUsd } = useBcvRate();
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const s = STATUS_MAP[item.status] || STATUS_MAP.pending;
  const student = item.studentData;
  const carnetBooking = isCarnetBooking(item);
  const displayName = student?.nombre || item.userName || item.userId?.slice(0, 8) || '—';
  const displayEmail = student?.email || item.userEmail || '—';
  const displayPhone = student?.telefono || item.userPhone || item.paymentPhone;
  const fullPrice = typeof item.price === 'number' ? item.price : Number(item.price) || 0;
  const depositPaid =
    typeof item.depositPaid === 'number' ? item.depositPaid : getDepositUsd(fullPrice);
  const montoLabel =
    fullPrice > 0 && (item.depositPaid != null || item.status === 'pending')
      ? `Anticipo ${formatUsd(depositPaid)} · Total ${formatUsd(fullPrice)}`
      : formatPriceDual(item.price);
  const isPending = item.status === 'pending';
  const isUpcoming = item.status === 'upcoming';
  const checkInDone = Boolean(item.checkInConfirmed || item.checkInAt);
  const contactPhone = getBookingContactPhone(item);
  const carnetPhotos: { uri: string; label: string }[] = [];
  if (student?.carnetPhoto) {
    carnetPhotos.push({ uri: student.carnetPhoto, label: 'Carnet titular' });
  }
  (student?.companionCarnets ?? []).forEach((uri: string, index: number) => {
    if (uri) carnetPhotos.push({ uri, label: `Carnet acompañante ${index + 1}` });
  });

  return (
    <View style={[styles.card, isPending && styles.cardPending]}>
      {/* HEADER */}
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardCourt}>
            {item.courtName || '—'}
            {item.sportType ? ` · ${item.sportType}` : ''}
            {item.courtNumber ? ` · ${item.courtNumber}` : ''}
          </Text>
          <Text style={styles.cardDate}>{item.date || '—'}</Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: `${s.color}18`, borderColor: `${s.color}50` }]}>
          <Ionicons name={s.icon} size={12} color={s.color} />
          <Text style={[styles.statusPillText, { color: s.color }]}>{s.label}</Text>
        </View>
      </View>

      {/* INFO GRID */}
      <View style={styles.infoGrid}>
        <InfoCell icon="person-outline" label="Usuario" value={displayName} />
        <InfoCell icon="mail-outline" label="Email" value={displayEmail} />
        {student?.cedula ? (
          <InfoCell icon="card-outline" label="Cédula" value={student.cedula} />
        ) : null}
        {displayPhone ? (
          <InfoCell icon="call-outline" label="Teléfono" value={displayPhone} valueColor={COLORS.accent} />
        ) : null}
        <InfoCell
          icon="pricetag-outline"
          label="Monto"
          value={montoLabel}
          valueColor={COLORS.accent}
        />
        {carnetBooking ? (
          <InfoCell
            icon="school-outline"
            label="Validación"
            value="Carnets universitarios"
            valueColor={COLORS.yellow}
          />
        ) : (
          <InfoCell
            icon="phone-portrait-outline"
            label="Método"
            value="Pago Móvil"
            valueColor={COLORS.yellow}
          />
        )}
        {carnetPhotos.length > 0 ? (
          <View style={styles.proofSection}>
            <Text style={styles.proofSectionLabel}>Carnets universitarios ({carnetPhotos.length})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {carnetPhotos.map((photo) => (
                <TouchableOpacity
                  key={`${photo.label}-${photo.uri.slice(0, 24)}`}
                  activeOpacity={0.9}
                  onPress={() => setPreviewImage(photo.uri)}
                  style={styles.carnetThumbWrap}
                >
                  <Image source={{ uri: photo.uri }} style={styles.proofThumb} resizeMode="cover" />
                  <Text style={styles.carnetThumbLabel}>{photo.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.proofTapHint}>Toca una foto para ampliar</Text>
          </View>
        ) : null}
        {(item.paymentProofUrl || item.paymentProof) ? (
          <View style={styles.proofSection}>
            <Text style={styles.proofSectionLabel}>Comprobante de pago</Text>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setPreviewImage(item.paymentProofUrl || item.paymentProof)}
            >
              <Image
                source={{ uri: item.paymentProofUrl || item.paymentProof }}
                style={styles.proofThumb}
                resizeMode="cover"
              />
              <Text style={styles.proofTapHint}>Toca para ampliar</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {!(item.paymentProof || item.paymentProofUrl) && item.paymentRef && (
          <InfoCell icon="document-text-outline" label="Referencia" value={item.paymentRef} />
        )}
        {!(item.paymentProof || item.paymentProofUrl) && item.paymentBank && (
          <InfoCell icon="business-outline" label="Banco" value={item.paymentBank.replace('Banco ', '')} />
        )}
        {!(item.paymentProof || item.paymentProofUrl) && item.paymentPhone && (
          <InfoCell icon="call-outline" label="Teléfono pago" value={item.paymentPhone} />
        )}
        {!(item.paymentProof || item.paymentProofUrl) && item.paymentDate && (
          <InfoCell icon="calendar-outline" label="Fecha pago" value={item.paymentDate} />
        )}
        {item.adminNote && !isPending && (
          <InfoCell
            icon="information-circle-outline"
            label="Nota admin"
            value={item.adminNote}
            valueColor={item.status === 'upcoming' ? COLORS.accent : COLORS.red}
          />
        )}
        {isUpcoming && (
          <InfoCell
            icon={checkInDone ? 'walk-outline' : 'walk'}
            label="Llegada"
            value={checkInDone ? 'En cancha (confirmado)' : 'Pendiente de confirmar'}
            valueColor={checkInDone ? COLORS.accent : COLORS.yellow}
          />
        )}
      </View>

      {/* ID */}
      <Text style={styles.bookingId}>ID: {item.id?.slice(0, 16).toUpperCase()}</Text>

      {contactPhone.length >= 10 ? (
        <TouchableOpacity style={styles.waContactRow} onPress={() => openWhatsAppContact(item)}>
          <Ionicons name="logo-whatsapp" size={18} color="#25D366" />
          <Text style={styles.waContactText}>Contactar por WhatsApp</Text>
        </TouchableOpacity>
      ) : null}

      <Modal visible={Boolean(previewImage)} transparent animationType="fade">
        <View style={styles.proofModalOverlay}>
          <TouchableOpacity
            style={styles.proofModalClose}
            onPress={() => setPreviewImage(null)}
          >
            <Ionicons name="close" size={28} color="white" />
          </TouchableOpacity>
          {previewImage ? (
            <Image
              source={{ uri: previewImage }}
              style={styles.proofModalImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>

      {/* ACCIONES */}
      {showActions && isPending && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.rejectBtn]}
            onPress={() => onReject(item.id)}
          >
            <Ionicons name="close" size={16} color={COLORS.red} />
            <Text style={[styles.actionBtnText, { color: COLORS.red }]}>Rechazar</Text>
          </TouchableOpacity>

          {(item.paymentPhone || item.userPhone) && (
            <TouchableOpacity style={[styles.actionBtn, styles.waBtn]} onPress={() => openWhatsAppContact(item)}>
              <Ionicons name="logo-whatsapp" size={16} color="#25D366" />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.actionBtn, styles.approveBtn]}
            onPress={() => onApprove(item.id)}
          >
            <Ionicons name="checkmark" size={16} color="#000" />
            <Text style={[styles.actionBtnText, { color: '#000' }]}>Aprobar</Text>
          </TouchableOpacity>
        </View>
      )}

      {!showActions && isUpcoming && !checkInDone && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.checkInBtn]}
            onPress={() => onCheckIn(item.id)}
          >
            <Ionicons name="walk-outline" size={16} color="#000" />
            <Text style={[styles.actionBtnText, { color: '#000' }]}>Confirmar llegada</Text>
          </TouchableOpacity>
        </View>
      )}

      {!showActions && isUpcoming && checkInDone && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.finalizeBtn]}
            onPress={() => onFinalize(item.id)}
          >
            <Ionicons name="flag-outline" size={16} color="#000" />
            <Text style={[styles.actionBtnText, { color: '#000' }]}>Finalizar partido</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

function InfoCell({ icon, label, value, valueColor }: any) {
  return (
    <View style={styles.infoCell}>
      <Ionicons name={icon} size={13} color={COLORS.textSub} style={{ marginRight: 5 }} />
      <Text style={styles.infoCellLabel}>{label}: </Text>
      <Text style={[styles.infoCellValue, valueColor ? { color: valueColor } : {}]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

// ─── STAT CARD ─────────────────────────────────────────────────────────────
function StatCard({ label, value, subValue, color, icon, width }: any) {
  return (
    <View style={[styles.statCard, { borderColor: `${color}40`, width }]}>
      <View style={[styles.statIcon, { backgroundColor: `${color}18` }]}>
        <Ionicons name={icon} size={15} color={color} />
      </View>
      <Text
        style={[styles.statValue, { color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
      >
        {String(value)}
      </Text>
      {subValue ? (
        <Text style={styles.statSubValue} numberOfLines={2}>
          {subValue}
        </Text>
      ) : null}
      <Text style={styles.statLabel} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

// ─── BLOQUEO DE HORARIOS ───────────────────────────────────────────────────
function CourtBlocksPanel({
  blocks,
  userId,
  screenPadding,
  onReload,
  scrollRef,
  scrollContentRef,
}: {
  blocks: CourtSlotBlock[];
  userId: string;
  screenPadding: number;
  onReload: () => void;
  scrollRef?: React.RefObject<ScrollView | null>;
  scrollContentRef?: React.RefObject<View | null>;
}) {
  const [courtName, setCourtName] = useState(ADMIN_COURTS[0]);
  const isUrbe = isUrbeCourt(courtName);
  const [days, setDays] = useState(() => generateBookingDays(BOOKING_MAX_ADVANCE_DAYS, isUrbe));
  const [selectedDay, setSelectedDay] = useState(days[0]);
  const timeSlots = getTimeSlotsForCourt(courtName);
  const [timeSlot, setTimeSlot] = useState(timeSlots[0] || '');
  const [courtScope, setCourtScope] = useState<'all' | 'Cancha 1' | 'Cancha 2'>('all');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const reasonAnchorRef = useRef<View>(null);

  const scrollToReasonInput = () => {
    if (!scrollRef?.current || !scrollContentRef?.current || !reasonAnchorRef.current) return;
    setTimeout(() => {
      reasonAnchorRef.current?.measureLayout(
        scrollContentRef.current as unknown as number,
        (_x, y) => {
          scrollRef.current?.scrollTo({ y: Math.max(0, y - 56), animated: true });
        },
        () => {}
      );
    }, 280);
  };

  useEffect(() => {
    const nextDays = generateBookingDays(BOOKING_MAX_ADVANCE_DAYS, isUrbe);
    setDays(nextDays);
    setSelectedDay(nextDays[0]);
    setCourtScope('all');
  }, [courtName, isUrbe]);

  useEffect(() => {
    if (!timeSlots.includes(timeSlot)) {
      setTimeSlot(timeSlots[0] || '');
    }
  }, [courtName, timeSlots, timeSlot]);

  const handleCreate = async () => {
    if (!reason.trim()) {
      Alert.alert('Motivo requerido', 'Indica por qué no está disponible este horario (ej. mantenimiento).');
      return;
    }
    setSaving(true);
    try {
      const result = await createCourtSlotBlock({
        courtName,
        datePrefix: selectedDay.fullDateString,
        timeSlot,
        reason: reason.trim(),
        courtNumber: isUrbe && courtScope !== 'all' ? courtScope : undefined,
        createdBy: userId,
      });
      if (result.success) {
        setReason('');
        Alert.alert('Horario bloqueado', 'Los usuarios verán este horario como no disponible con tu mensaje.');
        onReload();
      } else {
        Alert.alert('Error', result.error || 'No se pudo bloquear el horario.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (block: CourtSlotBlock) => {
    Alert.alert(
      'Quitar bloqueo',
      `¿Habilitar de nuevo ${block.timeSlot} en ${block.courtName}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const result = await deleteCourtSlotBlock(block.id);
            if (result.success) onReload();
            else Alert.alert('Error', result.error || 'No se pudo eliminar.');
          },
        },
      ]
    );
  };

  const activeBlocks = blocks.filter((b) => ADMIN_COURTS.includes(b.courtName));

  return (
    <View style={{ paddingHorizontal: screenPadding, paddingBottom: 32 }}>
      <Text style={styles.blocksTitle}>Bloquear horario</Text>
      <Text style={styles.blocksSub}>
        Usa esto cuando una cancha no pueda reservarse (mantenimiento, evento, lluvia, etc.). El motivo se muestra a los usuarios.
      </Text>

      <Text style={styles.blocksLabel}>Cancha</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.blocksChipRow}>
        {ADMIN_COURTS.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.filterChip, courtName === c && styles.filterChipActive]}
            onPress={() => setCourtName(c)}
          >
            <Text style={[styles.filterChipText, courtName === c && styles.filterChipTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.blocksLabel}>Día</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.blocksChipRow}>
        {days.map((d) => (
          <TouchableOpacity
            key={d.id}
            style={[styles.dayChip, selectedDay.id === d.id && styles.dayChipActive]}
            onPress={() => setSelectedDay(d)}
          >
            <Text style={[styles.dayChipDay, selectedDay.id === d.id && styles.dayChipTextActive]}>{d.dayName}</Text>
            <Text style={[styles.dayChipNum, selectedDay.id === d.id && styles.dayChipTextActive]}>{d.dayNumber}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.blocksLabel}>Horario</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.blocksChipRow}>
        {timeSlots.map((slot) => (
          <TouchableOpacity
            key={slot}
            style={[styles.timeChip, timeSlot === slot && styles.timeChipActive]}
            onPress={() => setTimeSlot(slot)}
          >
            <Text style={[styles.timeChipText, timeSlot === slot && styles.timeChipTextActive]} numberOfLines={1}>
              {slot}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {isUrbe ? (
        <>
          <Text style={styles.blocksLabel}>Alcance (Padel Urbe)</Text>
          <View style={styles.scopeRow}>
            {(['all', 'Cancha 1', 'Cancha 2'] as const).map((scope) => (
              <TouchableOpacity
                key={scope}
                style={[styles.scopeChip, courtScope === scope && styles.scopeChipActive]}
                onPress={() => setCourtScope(scope)}
              >
                <Text style={[styles.scopeChipText, courtScope === scope && styles.scopeChipTextActive]}>
                  {scope === 'all' ? 'Toda la sede' : scope}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : null}

      <View ref={reasonAnchorRef}>
        <Text style={styles.blocksLabel}>Motivo *</Text>
        <TextInput
          style={styles.blocksReasonInput}
          value={reason}
          onChangeText={setReason}
          placeholder="Ej: Cancha en mantenimiento de grama"
          placeholderTextColor="#555"
          multiline
          onFocus={scrollToReasonInput}
        />
      </View>

      <TouchableOpacity
        style={[styles.blocksSubmitBtn, saving && { opacity: 0.6 }]}
        onPress={handleCreate}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#000" />
        ) : (
          <>
            <Ionicons name="ban-outline" size={18} color="#000" style={{ marginRight: 8 }} />
            <Text style={styles.blocksSubmitText}>Bloquear horario</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={[styles.blocksTitle, { marginTop: 28 }]}>Bloqueos activos ({activeBlocks.length})</Text>
      {activeBlocks.length === 0 ? (
        <Text style={styles.blocksEmpty}>No hay horarios bloqueados.</Text>
      ) : (
        activeBlocks.map((block) => (
          <View key={block.id} style={styles.blockCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.blockCardCourt}>{block.courtName}</Text>
              <Text style={styles.blockCardMeta}>
                {block.datePrefix} · {block.timeSlot}
                {block.courtNumber ? ` · ${block.courtNumber}` : ''}
              </Text>
              <Text style={styles.blockCardReason}>{block.reason}</Text>
            </View>
            <TouchableOpacity style={styles.blockDeleteBtn} onPress={() => handleDelete(block)}>
              <Ionicons name="trash-outline" size={20} color={COLORS.red} />
            </TouchableOpacity>
          </View>
        ))
      )}
    </View>
  );
}

// ─── PANTALLA PRINCIPAL ────────────────────────────────────────────────────
export default function AdminScreen() {
  const router = useRouter();
  const { user, userProfile, loading: authLoading, signOut } = useAuth();
  const { rate: bcvRate } = useBcvRate();
  const { width, screenPadding, isSmall, moderate } = useResponsive();
  const statsColumns = isSmall ? 2 : width < 420 ? 3 : 4;
  const statsGap = moderate(8);
  const statCardWidth = gridItemWidth(width, statsColumns, screenPadding, statsGap);
  const firestoreAdminRole = userProfile?.role === 'admin';

  const [activeTab, setActiveTab] = useState<TabType>('pending');
  const [pendingBookings, setPendingBookings] = useState<any[]>([]);
  const [allBookings, setAllBookings] = useState<any[]>([]);
  const [courtFilter, setCourtFilter] = useState('Todas');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal de rechazo
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<{ id: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const rejectKeyboardInset = useKeyboardBottomInset(rejectModal);
  const blocksKeyboardInset = useKeyboardBottomInset(activeTab === 'blocks');
  const [courtBlocks, setCourtBlocks] = useState<CourtSlotBlock[]>([]);
  const blocksScrollRef = useRef<ScrollView>(null);
  const blocksContentRef = useRef<View>(null);
  const rejectScrollRef = useRef<ScrollView>(null);
  const rejectScrollContentRef = useRef<View>(null);
  const rejectInputRef = useRef<View>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!isAdminUser(user, userProfile)) {
      Alert.alert('Acceso denegado', 'Esta cuenta no es de administrador.');
      router.replace('/(tabs)/home');
    }
  }, [authLoading, user?.uid, userProfile?.role, router]);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, aRes, bRes] = await Promise.all([
        getAllPendingBookings(),
        getAllBookingsAdmin(),
        getAllCourtSlotBlocks(),
      ]);
      if (pRes.success) setPendingBookings(pRes.data);
      if (aRes.success) setAllBookings(aRes.data);
      if (bRes.success) setCourtBlocks(bRes.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const stats = computeAdminStats(allBookings, bcvRate);
  const stageStats = useMemo(() => {
    const now = new Date();
    const isSameDay = (value: any) => {
      const ms =
        typeof value?.toMillis === 'function'
          ? value.toMillis()
          : typeof value?.seconds === 'number'
            ? value.seconds * 1000
            : value instanceof Date
              ? value.getTime()
              : 0;
      if (!ms) return false;
      const d = new Date(ms);
      return (
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    };

    let pendingCheckIn = 0;
    let onCourt = 0;
    let finalizedToday = 0;

    for (const b of allBookings) {
      const checkInDone = Boolean(b.checkInConfirmed || b.checkInAt);
      if (b.status === 'upcoming' && !checkInDone) pendingCheckIn += 1;
      if (b.status === 'upcoming' && checkInDone) onCourt += 1;

      if (b.status === 'completed' || b.status === 'cancelled') {
        if (isSameDay(b.completedAt) || isSameDay(b.rejectedAt) || isSameDay(b.updatedAt)) {
          finalizedToday += 1;
        }
      }
    }

    return { pendingCheckIn, onCourt, finalizedToday };
  }, [allBookings]);

  const actionablePending = useMemo(
    () => pendingBookings.filter((b) => !isPendingApprovalExpired(b)),
    [pendingBookings]
  );

  // Aprobar
  const handleApprove = async (id: string) => {
    const booking = [...pendingBookings, ...allBookings].find((b) => b.id === id);
    const carnetReview = booking ? isCarnetBooking(booking) : false;

    Alert.alert(
      '✅ Aprobar Reserva',
      carnetReview
        ? '¿Confirmas que los carnets universitarios son válidos?'
        : '¿Confirmas que el pago fue recibido correctamente?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, Aprobar',
          onPress: async () => {
            setProcessing(true);
            const res = await approveBooking(
              id,
              carnetReview
                ? 'Carnets verificados por administrador'
                : 'Pago verificado por administrador'
            );
            setProcessing(false);
            if (res.success) {
              if (res.booking) {
                try {
                  await scheduleBookingReminder({ ...res.booking, id });
                } catch {
                  // recordatorio opcional
                }
              }
              Alert.alert(
                '¡Aprobada!',
                'La reserva fue confirmada. El usuario recibirá un correo si EmailJS está configurado.'
              );
              await loadData();
            } else {
              Alert.alert('Error', res.error || 'No se pudo aprobar.');
            }
          },
        },
      ]
    );
  };

  // Abrir modal de rechazo
  const openRejectModal = (id: string) => {
    setRejectTarget({ id });
    setRejectReason('');
    setRejectModal(true);
  };

  const scrollRejectInputIntoView = () => {
    if (!rejectScrollRef.current || !rejectScrollContentRef.current || !rejectInputRef.current) return;
    setTimeout(() => {
      rejectInputRef.current?.measureLayout(
        rejectScrollContentRef.current as unknown as number,
        (_x, y) => {
          rejectScrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
        },
        () => {
          rejectScrollRef.current?.scrollToEnd({ animated: true });
        }
      );
    }, 280);
  };

  // Confirmar rechazo
  const handleRejectConfirm = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      Alert.alert('Motivo requerido', 'Por favor escribe el motivo del rechazo.');
      return;
    }
    setProcessing(true);
    const res = await rejectBooking(rejectTarget.id, rejectReason.trim());
    setProcessing(false);
    if (res.success) {
      setRejectModal(false);
      Alert.alert(
        'Rechazada',
        'Reserva rechazada. El usuario recibirá un correo si EmailJS está configurado.'
      );
      await loadData();
    } else {
      Alert.alert('Error', res.error || 'No se pudo rechazar.');
    }
  };

  const handleClearAllBookings = async () => {
    const total = allBookings.length;
    if (total === 0) {
      Alert.alert('Sin reservas', 'No hay reservas que eliminar.');
      return;
    }
    Alert.alert(
      'Eliminar todas las reservas',
      `Se borrarán ${total} reserva(s) y sus comprobantes de pago. Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar todo',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              '¿Estás seguro?',
              'El panel quedará vacío. Los horarios bloqueados no se borran.',
              [
                { text: 'No', style: 'cancel' },
                {
                  text: 'Sí, borrar',
                  style: 'destructive',
                  onPress: async () => {
                    setProcessing(true);
                    const res = await deleteAllBookingsAdmin();
                    setProcessing(false);
                    if (res.success) {
                      Alert.alert(
                        'Listo',
                        `Se eliminaron ${res.deleted ?? 0} reserva(s). El administrador quedó limpio.`
                      );
                      await loadData();
                    } else {
                      Alert.alert('Error', res.error || 'No se pudieron eliminar las reservas.');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleCheckIn = async (id: string) => {
    Alert.alert(
      'Confirmar llegada',
      '¿Confirmas que los jugadores ya están en la cancha y comenzó su hora?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, confirmar',
          onPress: async () => {
            setProcessing(true);
            const res = await markBookingCheckedInByAdmin(id);
            setProcessing(false);
            if (res.success) {
              Alert.alert('Listo', 'Llegada confirmada. La reserva quedó marcada como en cancha.');
              await loadData();
            } else {
              Alert.alert('Error', res.error || 'No se pudo confirmar la llegada.');
            }
          },
        },
      ]
    );
  };

  const handleFinalize = async (id: string) => {
    Alert.alert(
      'Finalizar partido',
      '¿Confirmas que el partido terminó y deseas cerrarlo como completado?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, finalizar',
          onPress: async () => {
            setProcessing(true);
            const res = await markBookingCompletedByAdmin(id);
            setProcessing(false);
            if (res.success) {
              Alert.alert('Completado', 'La reserva quedó marcada como completada.');
              await loadData();
            } else {
              Alert.alert('Error', res.error || 'No se pudo finalizar la reserva.');
            }
          },
        },
      ]
    );
  };

  // Filtrado de "todas"
  const filteredAllByCourt = courtFilter === 'Todas'
    ? allBookings
    : allBookings.filter(b => b.courtName === courtFilter);

  const filteredAll = filteredAllByCourt.filter((b) => {
    const onCourt = b.status === 'upcoming' && Boolean(b.checkInConfirmed || b.checkInAt);
    const pendingCheckIn = b.status === 'upcoming' && !onCourt;
    const finished = b.status === 'completed' || b.status === 'cancelled';

    if (stageFilter === 'pendingCheckIn') return pendingCheckIn;
    if (stageFilter === 'onCourt') return onCourt;
    if (stageFilter === 'finished') return finished;
    return true;
  });

  const listData = activeTab === 'pending' ? actionablePending : filteredAll;

  const listHeader = (
    <>
      {!firestoreAdminRole && isAdminUser(user, userProfile) ? (
        <View style={styles.roleWarning}>
          <Ionicons name="warning-outline" size={18} color={COLORS.yellow} />
          <Text style={styles.roleWarningText}>
            Para aprobar o rechazar reservas, en Firebase Console abre Firestore → users → tu UID y
            añade el campo role con valor admin (string).
          </Text>
        </View>
      ) : null}

      <BcvRateBanner />

      <Text style={[styles.statsSectionTitle, { marginHorizontal: screenPadding }]}>Resumen</Text>
      <View style={[styles.statsGrid, { gap: statsGap, paddingHorizontal: screenPadding }]}>
        <StatCard width={statCardWidth} label="Pendientes" value={stats.pending} color={COLORS.yellow} icon="time-outline" />
        <StatCard width={statCardWidth} label="Confirmadas" value={stats.confirmed} color={COLORS.accent} icon="checkmark-circle-outline" />
        <StatCard width={statCardWidth} label="Completadas" value={stats.completed} color={COLORS.blue} icon="trophy-outline" />
        <StatCard width={statCardWidth} label="Canceladas" value={stats.cancelled} color={COLORS.red} icon="close-circle-outline" />
        <StatCard
          width={statCardWidth}
          label="Ingresos mes"
          value={formatUsd(stats.monthRevenueUsd)}
          subValue={formatBs(stats.monthRevenueBs)}
          color={COLORS.accent}
          icon="wallet-outline"
        />
        <StatCard
          width={statCardWidth}
          label="Ingresos hoy"
          value={formatUsd(stats.todayRevenueUsd)}
          subValue={formatBs(stats.todayRevenueBs)}
          color={COLORS.blue}
          icon="today-outline"
        />
        <StatCard
          width={statCardWidth}
          label="Por validar"
          value={formatUsd(stats.pendingRevenueUsd)}
          subValue={formatBs(stats.pendingRevenueBs)}
          color={COLORS.yellow}
          icon="hourglass-outline"
        />
        <StatCard
          width={statCardWidth}
          label="Reservas mes"
          value={stats.monthBookings}
          subValue={`${stats.todayBookings} hoy`}
          color="#AAAAAA"
          icon="calendar-outline"
        />
        <StatCard
          width={statCardWidth}
          label="Pend. llegada"
          value={stageStats.pendingCheckIn}
          color={COLORS.yellow}
          icon="walk-outline"
        />
        <StatCard
          width={statCardWidth}
          label="En cancha"
          value={stageStats.onCourt}
          color={COLORS.accent}
          icon="football-outline"
        />
        <StatCard
          width={statCardWidth}
          label="Finalizadas hoy"
          value={stageStats.finalizedToday}
          color={COLORS.blue}
          icon="flag-outline"
        />
      </View>

      {stats.courtBreakdown.length > 0 ? (
        <View style={styles.courtStatsBox}>
          <Text style={styles.courtStatsTitle}>Por cancha (confirmadas + completadas)</Text>
          {stats.courtBreakdown.slice(0, 4).map((row) => (
            <View key={row.court} style={styles.courtStatsRow}>
              <Text style={styles.courtStatsName} numberOfLines={1}>
                {row.court}
              </Text>
              <Text style={styles.courtStatsMeta} numberOfLines={2}>
                {row.count} res.{'\n'}
                {formatUsd(row.revenueUsd)} · {formatBs(row.revenueUsd * bcvRate)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.tabsBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'pending' && styles.tabItemActive]}
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
            Pendientes
          </Text>
          {stats.pending > 0 ? (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{stats.pending}</Text>
            </View>
          ) : null}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'all' && styles.tabItemActive]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
            Todas las Reservas
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'blocks' && styles.tabItemActive]}
          onPress={() => setActiveTab('blocks')}
        >
          <Text style={[styles.tabText, activeTab === 'blocks' && styles.tabTextActive]}>
            Horarios
          </Text>
          {courtBlocks.length > 0 ? (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{courtBlocks.length}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      {activeTab === 'all' ? (
        <>
          <View style={styles.filterWrap}>
            {COURTS.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.filterChip, courtFilter === c && styles.filterChipActive]}
                onPress={() => setCourtFilter(c)}
              >
                <Text style={[styles.filterChipText, courtFilter === c && styles.filterChipTextActive]}>
                  {c}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.stageFilterWrap}>
            <TouchableOpacity
              style={[styles.stageChip, stageFilter === 'all' && styles.stageChipActive]}
              onPress={() => setStageFilter('all')}
            >
              <Text style={[styles.stageChipText, stageFilter === 'all' && styles.stageChipTextActive]}>
                Todas
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.stageChip, stageFilter === 'pendingCheckIn' && styles.stageChipActive]}
              onPress={() => setStageFilter('pendingCheckIn')}
            >
              <Text
                style={[
                  styles.stageChipText,
                  stageFilter === 'pendingCheckIn' && styles.stageChipTextActive,
                ]}
              >
                Pendiente llegada
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.stageChip, stageFilter === 'onCourt' && styles.stageChipActive]}
              onPress={() => setStageFilter('onCourt')}
            >
              <Text style={[styles.stageChipText, stageFilter === 'onCourt' && styles.stageChipTextActive]}>
                En cancha
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.stageChip, stageFilter === 'finished' && styles.stageChipActive]}
              onPress={() => setStageFilter('finished')}
            >
              <Text style={[styles.stageChipText, stageFilter === 'finished' && styles.stageChipTextActive]}>
                Finalizadas
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.clearAllBtn}
            onPress={handleClearAllBookings}
            disabled={processing || allBookings.length === 0}
            activeOpacity={0.85}
          >
            <Ionicons name="trash-outline" size={18} color={COLORS.red} />
            <Text style={styles.clearAllBtnText}>
              Vaciar todas las reservas ({allBookings.length})
            </Text>
          </TouchableOpacity>
        </>
      ) : null}
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={{ minWidth: 82 }} />
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Validación de reservas</Text>
          <Text style={styles.headerSub}>SportBook · pagos pendientes</Text>
        </View>
        <TouchableOpacity onPress={handleSignOut} style={styles.exitBtn} accessibilityLabel="Cerrar sesión">
          <Ionicons name="log-out-outline" size={18} color="#FF8A80" />
          <Text style={styles.exitBtnText}>Salir</Text>
        </TouchableOpacity>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.loadingText}>Cargando reservas...</Text>
        </View>
      ) : activeTab === 'blocks' ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            ref={blocksScrollRef}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: 32 + blocksKeyboardInset },
            ]}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.accent} />
            }
          >
            <View ref={blocksContentRef}>
              {listHeader}
              {user ? (
                <CourtBlocksPanel
                  blocks={courtBlocks}
                  userId={user.uid}
                  screenPadding={screenPadding}
                  onReload={loadData}
                  scrollRef={blocksScrollRef}
                  scrollContentRef={blocksContentRef}
                />
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <FlatList
          data={listData}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.accent} />
          }
          ListHeaderComponent={listHeader}
          renderItem={({ item }) => (
            <BookingCard
              item={item}
              showActions={activeTab === 'pending'}
              onApprove={handleApprove}
              onCheckIn={handleCheckIn}
              onFinalize={handleFinalize}
              onReject={openRejectModal}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyList}>
              <Ionicons name="checkmark-done-circle-outline" size={56} color="#333" />
              <Text style={styles.emptyText}>
                {activeTab === 'pending'
                  ? 'Sin reservas pendientes por validar. Las que ya pasaron de fecha no se muestran aquí.'
                  : 'No se encontraron reservas.'}
              </Text>
            </View>
          }
        />
      )}

      {/* ─── OVERLAY de procesamiento ─── */}
      {processing && (
        <View style={styles.processingOverlay}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      )}

      {/* ─── MODAL DE RECHAZO ─── */}
      <Modal visible={rejectModal} transparent animationType="slide" onRequestClose={() => setRejectModal(false)}>
        <View style={styles.rejectModalRoot}>
          <TouchableOpacity
            style={styles.rejectModalBackdrop}
            activeOpacity={1}
            onPress={() => {
              Keyboard.dismiss();
              setRejectModal(false);
            }}
          />
          <View
            style={[
              styles.modalBox,
              styles.rejectModalBox,
              { marginBottom: rejectKeyboardInset },
              rejectKeyboardInset > 0 && styles.rejectModalBoxKeyboardOpen,
            ]}
          >
            <ScrollView
              ref={rejectScrollRef}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.rejectModalScrollContent}
            >
              <View ref={rejectScrollContentRef}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Rechazar Reserva</Text>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setRejectModal(false);
                  }}
                >
                  <Ionicons name="close" size={24} color="white" />
                </TouchableOpacity>
              </View>

              {rejectTarget && (() => {
                const booking = [...pendingBookings, ...allBookings].find((b) => b.id === rejectTarget.id);
                if (!booking?.courtName) return null;
                return (
                  <View style={styles.rejectInfo}>
                    <Text style={styles.rejectInfoText}>
                      🏟️ <Text style={{ color: 'white', fontWeight: '600' }}>{booking.courtName}</Text>
                    </Text>
                  </View>
                );
              })()}

              <View ref={rejectInputRef}>
                <Text style={styles.rejectLabel}>Motivo del rechazo *</Text>
                <TextInput
                  style={styles.rejectInput}
                  value={rejectReason}
                  onChangeText={setRejectReason}
                  placeholder="Ej: Comprobante ilegible, referencia duplicada..."
                  placeholderTextColor="#555"
                  multiline
                  numberOfLines={3}
                  onFocus={scrollRejectInputIntoView}
                />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                {[
                  'Comprobante ilegible',
                  'Referencia duplicada',
                  'Monto incorrecto',
                  'Pago no recibido',
                ].map(r => (
                  <TouchableOpacity
                    key={r}
                    style={styles.quickReason}
                    onPress={() => setRejectReason(r)}
                  >
                    <Text style={styles.quickReasonText}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <TouchableOpacity
                style={[styles.confirmRejectBtn, processing && { opacity: 0.5 }]}
                onPress={handleRejectConfirm}
                disabled={processing}
              >
                <Ionicons name="close-circle-outline" size={18} color="white" style={{ marginRight: 6 }} />
                <Text style={styles.confirmRejectText}>
                  {processing ? 'Procesando...' : 'Confirmar Rechazo'}
                </Text>
              </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── ESTILOS ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: COLORS.bg },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  exitBtn: {
    minWidth: 82,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#533',
    borderRadius: 10,
    backgroundColor: '#2A1A1A',
  },
  exitBtnText: { color: '#FF8A80', fontSize: 13, fontWeight: '600' },
  headerCenter: { flex: 1, minWidth: 0, paddingHorizontal: 6 },
  headerTitle: { color: COLORS.textMain, fontSize: 18, fontWeight: 'bold' },
  headerSub: { color: COLORS.textSub, fontSize: 11, marginTop: 2 },
  adminBadge: {
    backgroundColor: `${COLORS.yellow}18`,
    borderWidth: 1,
    borderColor: `${COLORS.yellow}40`,
    padding: 8,
    borderRadius: 12,
  },
  roleWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: `${COLORS.yellow}14`,
    borderWidth: 1,
    borderColor: `${COLORS.yellow}40`,
  },
  roleWarningText: { flex: 1, color: COLORS.textMain, fontSize: 12, lineHeight: 17 },

  statsSectionTitle: {
    color: COLORS.textSub,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  statCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    minHeight: 88,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  statValue: { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  statSubValue: {
    color: COLORS.textSub,
    fontSize: 9,
    marginTop: 1,
    textAlign: 'center',
    lineHeight: 12,
  },
  statLabel: {
    color: COLORS.textSub,
    fontSize: 9,
    marginTop: 2,
    textAlign: 'center',
    lineHeight: 11,
  },
  courtStatsBox: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  courtStatsTitle: {
    color: COLORS.textSub,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  courtStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  courtStatsName: { color: COLORS.textMain, fontSize: 13, fontWeight: '600', flex: 1, marginRight: 8 },
  courtStatsMeta: {
    color: COLORS.accent,
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'right',
    maxWidth: '52%',
    lineHeight: 16,
  },
  filterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 12,
    marginTop: 4,
  },
  emptyList: { alignItems: 'center', paddingVertical: 28 },

  // Tabs
  tabsBar: {
    flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingHorizontal: 20,
  },
  tabItem: { paddingVertical: 12, marginRight: 24, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabItemActive: { borderBottomWidth: 2, borderBottomColor: COLORS.accent },
  tabText: { color: COLORS.textSub, fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: COLORS.accent },
  tabBadge: {
    backgroundColor: COLORS.yellow, borderRadius: 10,
    paddingHorizontal: 6, paddingVertical: 1, minWidth: 18, alignItems: 'center',
  },
  tabBadgeText: { color: '#000', fontSize: 11, fontWeight: 'bold' },

  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    marginBottom: 8,
  },
  filterChipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  filterChipText: { color: COLORS.textSub, fontSize: 13, fontWeight: '600' },
  filterChipTextActive: { color: '#000' },
  stageFilterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 12,
    marginTop: -4,
  },
  stageChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    marginBottom: 8,
  },
  stageChipActive: { backgroundColor: '#7CFF6B', borderColor: '#7CFF6B' },
  stageChipText: { color: COLORS.textSub, fontSize: 12, fontWeight: '600' },
  stageChipTextActive: { color: '#000' },

  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    marginBottom: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: `${COLORS.red}55`,
    backgroundColor: `${COLORS.red}12`,
  },
  clearAllBtnText: {
    color: COLORS.red,
    fontSize: 13,
    fontWeight: '700',
  },

  // Lista
  listContent: { padding: 16, paddingBottom: 80 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 60 },
  loadingText: { color: COLORS.textSub, marginTop: 12 },
  emptyText: { color: COLORS.textSub, marginTop: 16, fontSize: 14, textAlign: 'center', paddingHorizontal: 30 },

  // Tarjeta
  card: {
    backgroundColor: COLORS.card2, borderRadius: 18, marginBottom: 14,
    padding: 16, borderWidth: 1, borderColor: COLORS.border,
  },
  cardPending: { borderColor: `${COLORS.yellow}40`, borderLeftWidth: 3, borderLeftColor: COLORS.yellow },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  cardCourt: { color: COLORS.textMain, fontSize: 16, fontWeight: 'bold' },
  cardDate: { color: COLORS.textSub, fontSize: 12, marginTop: 3 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1,
  },
  statusPillText: { fontSize: 11, fontWeight: '700' },

  // Info grid
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  infoCell: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bg,
    paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, borderWidth: 1,
    borderColor: COLORS.border, maxWidth: '98%',
  },
  infoCellLabel: { color: COLORS.textSub, fontSize: 12 },
  infoCellValue: { color: COLORS.textMain, fontSize: 12, fontWeight: '600', flexShrink: 1 },

  bookingId: { color: '#666', fontSize: 10, marginTop: 4, marginBottom: 8 },

  proofSection: { width: '100%', marginBottom: 10 },
  proofSectionLabel: { color: COLORS.textSub, fontSize: 12, marginBottom: 8 },
  proofThumb: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  proofTapHint: { color: COLORS.accent, fontSize: 11, marginTop: 6, textAlign: 'center' },
  carnetThumbWrap: { marginRight: 10, maxWidth: 120 },
  carnetThumbLabel: { color: COLORS.textSub, fontSize: 10, marginTop: 4, textAlign: 'center' },
  proofModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  proofModalClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 2,
    padding: 8,
  },
  proofModalImage: { width: '100%', height: '85%' },

  // Acciones
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  actionBtn: {
    flex: 1, flexDirection: 'row', justifyContent: 'center',
    alignItems: 'center', paddingVertical: 11, borderRadius: 12, gap: 5,
  },
  approveBtn: { backgroundColor: COLORS.accent },
  checkInBtn: { backgroundColor: '#7CFF6B' },
  finalizeBtn: { backgroundColor: '#5CD6FF' },
  rejectBtn: { backgroundColor: `${COLORS.red}15`, borderWidth: 1, borderColor: `${COLORS.red}50` },
  waBtn: { flex: 0, width: 44, backgroundColor: '#25D36618', borderWidth: 1, borderColor: '#25D36640', borderRadius: 12 },
  actionBtnText: { fontSize: 13, fontWeight: 'bold' },

  // Overlay
  processingOverlay: {
    ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center', alignItems: 'center',
  },

  // Modal rechazo
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  rejectModalRoot: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  rejectModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  rejectModalBox: {
    width: '100%',
    maxHeight: '88%',
  },
  rejectModalBoxKeyboardOpen: {
    maxHeight: '62%',
  },
  rejectModalScrollContent: {
    paddingBottom: 8,
  },
  modalBox: {
    backgroundColor: COLORS.card2, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, paddingBottom: 40, borderWidth: 1, borderColor: COLORS.border,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  modalTitle: { color: COLORS.textMain, fontSize: 18, fontWeight: 'bold' },
  rejectInfo: { backgroundColor: COLORS.bg, borderRadius: 12, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: COLORS.border },
  rejectInfoText: { color: COLORS.textSub, fontSize: 14, marginBottom: 8 },
  refundNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  refundNoticeText: { color: COLORS.yellow, fontSize: 12, flex: 1, lineHeight: 18 },
  rejectLabel: { color: COLORS.textSub, fontSize: 12, marginBottom: 8 },
  rejectInput: {
    backgroundColor: COLORS.bg, borderRadius: 12, padding: 14, borderWidth: 1,
    borderColor: COLORS.border, color: COLORS.textMain, fontSize: 14,
    minHeight: 90, textAlignVertical: 'top', marginBottom: 12,
  },
  quickReason: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, marginRight: 8,
  },
  quickReasonText: { color: COLORS.textSub, fontSize: 12 },
  confirmRejectBtn: {
    backgroundColor: COLORS.red, flexDirection: 'row', justifyContent: 'center',
    alignItems: 'center', paddingVertical: 15, borderRadius: 14, marginTop: 8,
  },
  confirmRejectText: { color: 'white', fontSize: 15, fontWeight: 'bold' },

  waContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#25D36614',
    borderWidth: 1,
    borderColor: '#25D36640',
  },
  waContactText: { color: '#25D366', fontSize: 13, fontWeight: '700' },

  blocksTitle: { color: COLORS.textMain, fontSize: 17, fontWeight: 'bold', marginBottom: 6 },
  blocksSub: { color: COLORS.textSub, fontSize: 13, lineHeight: 19, marginBottom: 16 },
  blocksLabel: { color: COLORS.textSub, fontSize: 12, fontWeight: '600', marginBottom: 8, marginTop: 4 },
  blocksChipRow: { marginBottom: 12 },
  blocksReasonInput: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.textMain,
    padding: 14,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  blocksSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF9800',
    paddingVertical: 14,
    borderRadius: 12,
  },
  blocksSubmitText: { color: '#000', fontSize: 15, fontWeight: 'bold' },
  blocksEmpty: { color: COLORS.textSub, fontSize: 14, marginTop: 8 },
  blockCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FF980040',
    padding: 14,
    marginTop: 10,
    gap: 10,
  },
  blockCardCourt: { color: COLORS.textMain, fontSize: 14, fontWeight: '700' },
  blockCardMeta: { color: COLORS.textSub, fontSize: 12, marginTop: 4 },
  blockCardReason: { color: '#FF9800', fontSize: 13, marginTop: 6, fontWeight: '600' },
  blockDeleteBtn: { padding: 6 },
  dayChip: {
    width: 56,
    height: 64,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  dayChipActive: { backgroundColor: '#FF9800', borderColor: '#FF9800' },
  dayChipDay: { color: COLORS.textSub, fontSize: 11 },
  dayChipNum: { color: COLORS.textMain, fontSize: 18, fontWeight: 'bold' },
  dayChipTextActive: { color: '#000' },
  timeChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    maxWidth: 180,
  },
  timeChipActive: { backgroundColor: '#FF9800', borderColor: '#FF9800' },
  timeChipText: { color: COLORS.textSub, fontSize: 12 },
  timeChipTextActive: { color: '#000', fontWeight: '700' },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  scopeChipActive: { backgroundColor: '#FF980018', borderColor: '#FF9800' },
  scopeChipText: { color: COLORS.textSub, fontSize: 12 },
  scopeChipTextActive: { color: '#FF9800', fontWeight: '700' },
});
