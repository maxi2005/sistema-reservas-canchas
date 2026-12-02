import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, Alert, Modal, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Calendar, LocaleConfig } from 'react-native-calendars'; 
import { useBookings } from './context/BookingContext';
import { useBcvRate } from './context/BcvRateContext';
import { useResponsive, gridItemWidth } from '@/hooks/useResponsive';
import {
  BALANCE_PAYMENT_SHORT,
  BOOKING_DEPOSIT_PERCENT,
  BOOKING_MAX_ADVANCE_DAYS,
} from './lib/bookingPolicy';
import {
  generateBookingDays,
  getTimeSlotsForCourt,
  isUrbeCourt,
  STANDARD_TIME_SLOT_HOURS,
  URBE_TIME_SLOT_HOURS,
  formatBookingDateWithSlots,
  getBookingDurationLabel,
  getHoursPerSlot,
  buildForwardSlotRange,
} from './lib/courtTimeSlots';
import { isMultiSportVenue, SPORT_OPTIONS } from './lib/bookingVenue';

LocaleConfig.locales['es'] = {
  monthNames: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
  monthNamesShort: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  dayNames: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  dayNamesShort: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
  today: 'Hoy'
};
LocaleConfig.defaultLocale = 'es';

const COURTS_DATA: Record<string, any> = {
  'La Cantera Soccer': {
    location: 'Milagro Norte',
    description: 'Cancha de grama artificial de última generación. Fútbol y pádel.',
    price: 35,
    image: require('../assets/images/LaCantera.jpg')
  },
  'La Caimanera': {
    location: 'Av. Goajira, antiguas canchas Pandock',
    description: 'Espacio ideal para fútbol 5 y torneos.',
    price: 30,
    image: require('../assets/images/LaCaimanera.jpg') 
  },
  'Padel Urbe': {
    location: 'Universidad URBE',
    description: 'Canchas universitarias de alto rendimiento.',
    price: 0,
    isFree: true,
    image: require('../assets/images/PadelUrbe.jpg') 
  }
};

const DEFAULT_IMAGE = require('../assets/images/LaCantera.jpg');
const PADEL_COURTS = ['Cancha 1', 'Cancha 2'] as const;

const COLORS = {
  bg: '#121212',
  card: '#1C1C1E',
  border: '#2A2A2C',
  accent: '#00E676', 
  textMain: 'white',
  textSub: '#888',
};

export default function ModalScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { getBookedSlotsForCourt, getBlockedSlotsForCourt } = useBookings();
  const { formatPriceDual } = useBcvRate();
  const {
    width,
    headerPaddingTop,
    footerPaddingBottom,
    heroImageHeight,
    isSmall,
    isCompact,
    footerStacked,
    moderate,
    screenPadding,
  } = useResponsive();
  const scrollFooterPad = footerStacked ? moderate(200) : moderate(140);
  const slotGap = moderate(10);
  const timeSlotWidth = gridItemWidth(width, 2, screenPadding, slotGap);
  const dayCardSize = moderate(isSmall ? 54 : 60);
  const dayCardHeight = moderate(isSmall ? 68 : 75);
  
  const name = Array.isArray(params.name) ? params.name[0] : params.name || 'La Cantera Soccer';
  const courtData = COURTS_DATA[name];
  
  const courtInfo = {
    name: name,
    location: courtData?.location || 'Ubicación no disponible',
    price: courtData?.price || 0,
    description: courtData?.description || 'Sin descripción disponible',
    image: courtData?.image || DEFAULT_IMAGE,
    isFree: courtData?.isFree || false
  };

  const isUrbe = isUrbeCourt(courtInfo.name);
  const isMultiSport = isMultiSportVenue(courtInfo.name);
  const needsSubSelection = isUrbe || isMultiSport;
  const subOptions = isUrbe ? [...PADEL_COURTS] : isMultiSport ? [...SPORT_OPTIONS] : [];
  const subSelectionTitle = isUrbe ? '¿Qué cancha quieres?' : '¿Qué quieres jugar?';
  const subSelectionHint = (selected: string | null) => {
    if (!selected) {
      return isUrbe
        ? 'Selecciona una cancha para ver los horarios libres.'
        : 'Selecciona fútbol o pádel para ver los horarios libres.';
    }
    return isUrbe
      ? `Horarios disponibles para ${selected}.`
      : `Horarios disponibles para ${selected}.`;
  };
  
  const [DAYS] = useState(() => generateBookingDays(BOOKING_MAX_ADVANCE_DAYS, isUrbe));
  const [selectedDateItem, setSelectedDateItem] = useState(DAYS[0]); 
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [selectedSubOption, setSelectedSubOption] = useState<string | null>(null);
  const [isCalendarVisible, setCalendarVisible] = useState(false);

  // Estado para horarios ocupados
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<Record<string, string>>({});
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Cargar slots cuando cambia fecha, pista (Urbe) o deporte (Cantera/Caimanera)
  useEffect(() => {
    loadBookedSlots();
  }, [selectedDateItem, selectedSubOption]);

  const loadBookedSlots = async () => {
    setLoadingSlots(true);
    setSelectedSlots([]);
    if (needsSubSelection && !selectedSubOption) {
      setBookedSlots([]);
      setBlockedSlots({});
      setLoadingSlots(false);
      return;
    }
    try {
      const filters = isUrbe
        ? { courtNumber: selectedSubOption ?? undefined }
        : isMultiSport
          ? { sportType: selectedSubOption ?? undefined }
          : undefined;
      const [slots, blocked] = await Promise.all([
        getBookedSlotsForCourt(courtInfo.name, selectedDateItem.fullDateString, filters),
        getBlockedSlotsForCourt(courtInfo.name, selectedDateItem.fullDateString, filters),
      ]);
      setBookedSlots(slots);
      setBlockedSlots(blocked);
    } catch {
      setBookedSlots([]);
      setBlockedSlots({});
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleSubOptionSelect = (option: string) => {
    setSelectedSubOption((prev) => (prev === option ? null : option));
    setSelectedSlots([]);
  };

  const handleCalendarDayPress = (day: any) => {
    const dateObj = new Date(day.year, day.month - 1, day.day); 
    
    if (isUrbe && (dateObj.getDay() === 0 || dateObj.getDay() === 6)) {
      Alert.alert("Día no disponible", "Los fines de semana la universidad (Padel Urbe) se encuentra cerrada.");
      return;
    }

    const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    const newSelection = {
      id: day.dateString,
      dayName: dayNames[dateObj.getDay()],
      dayNumber: day.day,
      month: monthNames[day.month - 1],
      fullDateString: `${dayNames[dateObj.getDay()]} ${day.day}`
    };

    setSelectedDateItem(newSelection);
    setCalendarVisible(false);
  };

  const isSlotUnavailable = (time: string) =>
    Boolean(blockedSlots[time]) || bookedSlots.includes(time);

  const handleSlotPress = (time: string) => {
    const blockReason = blockedSlots[time];
    if (blockReason) {
      Alert.alert('Horario no disponible', blockReason);
      return;
    }
    if (bookedSlots.includes(time)) {
      Alert.alert('Horario ocupado', 'Este horario ya fue reservado. Por favor elige otro.');
      return;
    }

    const slotIndex = availableTimeSlots.indexOf(time);
    if (slotIndex < 0) return;

    const alreadySelectedIndex = selectedSlots.indexOf(time);
    if (alreadySelectedIndex >= 0) {
      if (selectedSlots.length === 1) {
        setSelectedSlots([]);
      } else {
        setSelectedSlots(selectedSlots.slice(0, alreadySelectedIndex));
      }
      return;
    }

    if (selectedSlots.length === 0) {
      setSelectedSlots([time]);
      return;
    }

    const firstIndex = availableTimeSlots.indexOf(selectedSlots[0]);
    const lastIndex = availableTimeSlots.indexOf(selectedSlots[selectedSlots.length - 1]);

    if (slotIndex < firstIndex) {
      setSelectedSlots([time]);
      return;
    }

    if (slotIndex <= lastIndex) {
      setSelectedSlots(buildForwardSlotRange(firstIndex, slotIndex, availableTimeSlots));
      return;
    }

    const candidateRange = buildForwardSlotRange(firstIndex, slotIndex, availableTimeSlots);
    const blockedInRange = candidateRange.some((slot) => isSlotUnavailable(slot));
    if (blockedInRange) {
      Alert.alert(
        'No se puede extender',
        'Hay un horario ocupado o bloqueado en medio. Elige otro inicio o menos bloques seguidos.'
      );
      setSelectedSlots([time]);
      return;
    }

    setSelectedSlots(candidateRange);
  };

  const selectedSlotCount = selectedSlots.length;
  const totalPrice = courtInfo.price * Math.max(selectedSlotCount, 1);
  const totalHours = getHoursPerSlot(courtInfo.name) * Math.max(selectedSlotCount, 1);
  const horarioParam = selectedSlotCount
    ? formatBookingDateWithSlots(selectedDateItem.fullDateString, selectedSlots)
    : '';

  const handleBooking = () => {
    if (needsSubSelection && !selectedSubOption) {
      Alert.alert(
        isUrbe ? 'Selecciona cancha' : 'Selecciona deporte',
        isUrbe ? 'Elige Cancha 1 o Cancha 2 para continuar.' : 'Elige Fútbol o Pádel para continuar.'
      );
      return;
    }

    if (selectedSlotCount === 0) {
      Alert.alert("Selecciona un horario", "Por favor elige al menos un bloque horario.");
      return;
    }

    if (courtInfo.isFree) {
      router.push({
        pathname: "/student-data" as any,
        params: { 
          canchaNombre: courtInfo.name,
          horario: horarioParam,
          courtNumber: isUrbe ? selectedSubOption || '' : '',
          sportType: isMultiSport ? selectedSubOption || '' : '',
          image: courtInfo.image 
        }
      });
    } else {
      router.push({
        pathname: "/(tabs)/payment",
        params: { 
          canchaNombre: courtInfo.name,
          precio: totalPrice,
          horario: horarioParam,
          sportType: isMultiSport ? selectedSubOption || '' : '',
          image: courtInfo.image 
        }
      });
    }
  };

  const todayDate = new Date();
  const todayString = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;

  const getAvailableTimeSlots = () => {
    const isToday = selectedDateItem.id === todayString;
    const now = new Date();
    const currentHours = now.getHours() + now.getMinutes() / 60;

    const slots = getTimeSlotsForCourt(courtInfo.name);
    const hoursMap = isUrbe ? URBE_TIME_SLOT_HOURS : STANDARD_TIME_SLOT_HOURS;

    return slots.filter((slot) => {
      if (isToday) {
        const slotStartHours = hoursMap[slot] ?? 0;
        return slotStartHours > currentHours;
      }
      return true;
    });
  };

  const availableTimeSlots = getAvailableTimeSlots();

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <StatusBar style="light" />
      
      <View style={[styles.imageContainer, { height: heroImageHeight }]}>
        <Image source={courtInfo.image} style={styles.headerImage} />
        <View style={styles.overlay} />
        <TouchableOpacity
          style={[styles.backButton, { top: headerPaddingTop, left: screenPadding }]}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.contentContainer} showsVerticalScrollIndicator={false}>
        
        <View style={[styles.infoSection, { paddingHorizontal: screenPadding }]}>
          <Text style={[styles.courtTitle, isCompact && { fontSize: moderate(20) }]}>{courtInfo.name}</Text>
          <View style={styles.locationRow}>
            <Ionicons name="location-sharp" size={16} color={COLORS.textSub} />
            <Text style={styles.locationText}> {courtInfo.location}</Text>
          </View>
          <Text style={styles.description}>{courtInfo.description}</Text>
        </View>

        <Text style={[styles.sectionTitle, { paddingHorizontal: screenPadding }]}>¿Cuándo quieres jugar?</Text>
        <View style={[styles.selectorRow, { paddingLeft: screenPadding }]}>
          
          <TouchableOpacity 
            style={styles.calendarButton} 
            onPress={() => setCalendarVisible(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="calendar-outline" size={24} color={COLORS.accent} />
            <Text style={styles.calendarButtonText}>Mes</Text>
          </TouchableOpacity>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.daysScroll}>
            {DAYS.map((item) => {
              const isSelected = selectedDateItem.id === item.id;
              return (
                <TouchableOpacity 
                  key={item.id} 
                  style={[
                    styles.dayCard,
                    { width: dayCardSize, height: dayCardHeight },
                    isSelected && styles.dayCardSelected,
                  ]}
                  onPress={() => setSelectedDateItem(item)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.dayName, isSelected && styles.textSelected]}>
                    {item.dayName}
                  </Text>
                  <Text style={[styles.dayNumber, isSelected && styles.textSelected]}>
                    {item.dayNumber}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {needsSubSelection ? (
          <>
            <Text style={[styles.sectionTitle, { paddingHorizontal: screenPadding }]}>
              {subSelectionTitle}
            </Text>
            <View style={[styles.padelCourtRow, { paddingHorizontal: screenPadding }]}>
              {subOptions.map((option) => {
                const isOptionSelected = selectedSubOption === option;
                const iconName = isUrbe
                  ? 'tennisball-outline'
                  : option === 'Fútbol'
                    ? 'football-outline'
                    : 'tennisball-outline';
                return (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.padelCourtOption,
                      isOptionSelected && styles.padelCourtOptionSelected,
                    ]}
                    onPress={() => handleSubOptionSelect(option)}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={isOptionSelected ? 'checkmark-circle' : iconName}
                      size={20}
                      color={isOptionSelected ? COLORS.accent : COLORS.textSub}
                    />
                    <Text
                      style={[
                        styles.padelCourtOptionText,
                        isOptionSelected && styles.padelCourtOptionTextSelected,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={[styles.multiSlotHint, { paddingHorizontal: screenPadding, marginTop: 0 }]}>
              {subSelectionHint(selectedSubOption)}
            </Text>
          </>
        ) : null}

        <View style={styles.slotsTitleRow}>
          <Text style={[styles.sectionTitle, { paddingHorizontal: screenPadding, flex: 1 }]}>
            {isUrbe ? 'Horarios (1 h)' : 'Horarios (90 min)'}
          </Text>
          {loadingSlots && <ActivityIndicator size="small" color={COLORS.accent} style={{ marginRight: 20, marginTop: 15 }} />}
        </View>

        {/* Leyenda */}
        <View style={[styles.legendRow, { paddingHorizontal: screenPadding }, isCompact && styles.legendRowCompact]}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.card, borderColor: COLORS.border }]} />
            <Text style={styles.legendText}>Disponible</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.accent }]} />
            <Text style={styles.legendText}>Seleccionado</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#FF525220', borderColor: '#FF5252' }]} />
            <Text style={styles.legendText}>Ocupado</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#FF980020', borderColor: '#FF9800' }]} />
            <Text style={styles.legendText}>No disponible</Text>
          </View>
        </View>
        <Text style={[styles.multiSlotHint, { paddingHorizontal: screenPadding }]}>
          Toca un horario para elegirlo. Vuelve a tocarlo para quitarlo. Luego puedes agregar bloques siguientes para jugar más tiempo.
        </Text>

        <View style={[styles.grid, { paddingHorizontal: screenPadding }]}>
          {needsSubSelection && !selectedSubOption ? (
            <View style={styles.padelCourtPrompt}>
              <Ionicons
                name={isUrbe ? 'tennisball-outline' : 'football-outline'}
                size={40}
                color={COLORS.textSub}
                style={{ marginBottom: 10 }}
              />
              <Text style={styles.padelCourtPromptText}>
                {isUrbe
                  ? 'Elige Cancha 1 o Cancha 2 arriba para ver los horarios disponibles.'
                  : 'Elige Fútbol o Pádel arriba para ver los horarios disponibles.'}
              </Text>
            </View>
          ) : availableTimeSlots.length > 0 ? (
            availableTimeSlots.map((time) => {
              const blockReason = blockedSlots[time];
              const isBlocked = Boolean(blockReason);
              const isBooked = !isBlocked && bookedSlots.includes(time);
              const isUnavailable = isBlocked || isBooked;
              const isSelected = selectedSlots.includes(time);
              const isRangeStart = selectedSlots[0] === time;
              return (
                <TouchableOpacity 
                  key={time} 
                  style={[
                    styles.timeSlot,
                    { width: timeSlotWidth },
                    isSelected && styles.selectedTimeSlot,
                    isSelected && !isRangeStart && selectedSlots.length > 1 && styles.selectedTimeSlotExtended,
                    isBooked && styles.bookedTimeSlot,
                    isBlocked && styles.blockedTimeSlot,
                  ]}
                  onPress={() => handleSlotPress(time)}
                  activeOpacity={isUnavailable ? 1 : 0.8}
                >
                  {isBlocked && (
                    <Ionicons name="construct-outline" size={12} color="#FF9800" style={{ marginBottom: 4 }} />
                  )}
                  {isBooked && (
                    <Ionicons name="lock-closed" size={12} color="#FF5252" style={{ marginBottom: 4 }} />
                  )}
                  <Text style={[
                    styles.timeText, 
                    isSelected && styles.selectedTimeText,
                    isBooked && styles.bookedTimeText,
                    isBlocked && styles.blockedTimeText,
                  ]}>
                    {time}
                  </Text>
                  {isBlocked ? (
                    <Text style={styles.blockedLabel} numberOfLines={2}>{blockReason}</Text>
                  ) : null}
                  {isBooked ? <Text style={styles.bookedLabel}>Ocupado</Text> : null}
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={{ width: '100%', paddingVertical: 20, alignItems: 'center' }}>
              <Ionicons name="time-outline" size={40} color={COLORS.textSub} style={{ marginBottom: 10 }} />
              <Text style={{ color: COLORS.textSub, fontSize: 16 }}>
                Ya no hay horarios disponibles para hoy.
              </Text>
            </View>
          )}
        </View>
        
        <View style={{ height: scrollFooterPad }} />
      </ScrollView>

      <View
        style={[
          styles.footer,
          footerStacked && styles.footerStacked,
          {
            paddingBottom: Math.max(footerPaddingBottom, 12),
            paddingHorizontal: screenPadding,
          },
        ]}
      >
        <View style={[styles.footerPriceBlock, !footerStacked && styles.footerPriceBlockRow]}>
          <Text style={styles.priceLabel}>
            {courtInfo.isFree ? 'Reserva' : selectedSlotCount > 1 ? 'Precio total' : 'Precio por turno'}
          </Text>
          <Text
            style={[styles.priceValue, isCompact && { fontSize: moderate(17) }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {courtInfo.isFree ? 'GRATIS' : formatPriceDual(selectedSlotCount ? totalPrice : courtInfo.price)}
          </Text>
          {needsSubSelection && selectedSubOption ? (
            <Text style={styles.priceBsHint} numberOfLines={1}>
              {selectedSubOption}
            </Text>
          ) : null}
          {selectedSlotCount > 0 ? (
            <Text style={styles.priceBsHint} numberOfLines={2}>
              {selectedSlotCount} bloque{selectedSlotCount > 1 ? 's' : ''} · {totalHours} h total
            </Text>
          ) : null}
          {!courtInfo.isFree ? (
            <>
              <Text style={styles.priceBsHint} numberOfLines={2}>
                Anticipo {Math.round(BOOKING_DEPOSIT_PERCENT * 100)}% al reservar · {BALANCE_PAYMENT_SHORT}
              </Text>
              <Text style={styles.priceBsHint}>Hasta {BOOKING_MAX_ADVANCE_DAYS} días de anticipación</Text>
            </>
          ) : (
            <Text style={styles.priceBsHint}>Gratis · solo días de semana (lun–vie)</Text>
          )}
        </View>
        <TouchableOpacity 
          style={[
            styles.bookButton,
            footerStacked && styles.bookButtonFull,
            selectedSlotCount === 0 && styles.bookButtonDisabled,
            needsSubSelection && !selectedSubOption && styles.bookButtonDisabled,
          ]} 
          onPress={handleBooking}
          activeOpacity={selectedSlotCount > 0 && (!needsSubSelection || selectedSubOption) ? 0.8 : 1}
        >
          <Text
            style={[styles.bookButtonText, isCompact && !footerStacked && { fontSize: moderate(14) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            {selectedSlotCount > 0
              ? footerStacked
                ? 'Reservar ahora'
                : isCompact
                  ? 'Reservar'
                  : 'Reservar ahora'
              : 'Elige un horario'}
          </Text>
        </TouchableOpacity>
      </View>

      <Modal visible={isCalendarVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Seleccionar fecha</Text>
              <TouchableOpacity onPress={() => setCalendarVisible(false)}>
                <Ionicons name="close" size={28} color={COLORS.textMain} />
              </TouchableOpacity>
            </View>
            
            <Calendar
              minDate={todayString}
              onDayPress={handleCalendarDayPress}
              markedDates={{
                [selectedDateItem.id]: { selected: true, selectedColor: COLORS.accent, selectedTextColor: 'black' }
              }}
              theme={{
                backgroundColor: COLORS.bg,
                calendarBackground: COLORS.bg,
                textSectionTitleColor: COLORS.textSub,
                selectedDayBackgroundColor: COLORS.accent,
                selectedDayTextColor: '#000000',
                todayTextColor: COLORS.accent,
                dayTextColor: COLORS.textMain,
                textDisabledColor: '#333333',
                monthTextColor: COLORS.textMain,
                arrowColor: COLORS.accent,
                textDayFontWeight: '500',
                textMonthFontWeight: 'bold',
                textDayHeaderFontWeight: '600',
                textDayFontSize: 16,
                textMonthFontSize: 18,
              }}
            />
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  imageContainer: { width: '100%', position: 'relative' },
  headerImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  backButton: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.5)', padding: 8, borderRadius: 20 },
  
  contentContainer: { flex: 1, marginTop: -20, backgroundColor: COLORS.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 25 },
  infoSection: { marginBottom: 15 },
  courtTitle: { color: COLORS.textMain, fontSize: 24, fontWeight: 'bold', flexShrink: 1 },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#333', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  ratingText: { color: COLORS.textMain, fontWeight: 'bold' },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5, marginBottom: 10 },
  locationText: { color: COLORS.textSub, fontSize: 14 },
  description: { color: '#666', fontSize: 14, lineHeight: 20 },
  
  slotsTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: COLORS.textMain, fontSize: 18, fontWeight: 'bold', marginTop: 15, marginBottom: 15 },

  legendRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 15, gap: 12 },
  legendRowCompact: { gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: '#333' },
  legendText: { color: COLORS.textSub, fontSize: 12 },
  multiSlotHint: { color: COLORS.textSub, fontSize: 12, lineHeight: 18, marginBottom: 12, marginTop: -4 },
  padelCourtRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  padelCourtOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  padelCourtOptionSelected: {
    borderColor: COLORS.accent,
    backgroundColor: 'rgba(0,230,118,0.1)',
  },
  padelCourtOptionText: { color: COLORS.textSub, fontSize: 14, fontWeight: '600' },
  padelCourtOptionTextSelected: { color: COLORS.accent },
  padelCourtPrompt: { width: '100%', paddingVertical: 24, alignItems: 'center' },
  padelCourtPromptText: { color: COLORS.textSub, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  
  selectorRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  calendarButton: { backgroundColor: COLORS.card, width: 65, height: 75, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, marginRight: 15 },
  calendarButtonText: { color: COLORS.accent, fontSize: 12, fontWeight: '600', marginTop: 4 },
  daysScroll: { paddingRight: 40 }, 
  dayCard: { backgroundColor: COLORS.card, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, marginRight: 10 },
  dayCardSelected: { backgroundColor: COLORS.accent, borderColor: COLORS.accent, shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  dayName: { color: COLORS.textSub, fontSize: 12, fontWeight: '500', marginBottom: 4 },
  dayNumber: { color: COLORS.textMain, fontSize: 20, fontWeight: 'bold' },
  textSelected: { color: 'black' },
  
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  timeSlot: { paddingVertical: 14, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  selectedTimeSlot: { borderColor: COLORS.accent, backgroundColor: 'rgba(0,230,118,0.1)' },
  selectedTimeSlotExtended: { borderColor: COLORS.accent, backgroundColor: 'rgba(0,230,118,0.06)' },
  bookedTimeSlot: { borderColor: '#FF5252', backgroundColor: 'rgba(255,82,82,0.08)', opacity: 0.7 },
  blockedTimeSlot: { borderColor: '#FF9800', backgroundColor: 'rgba(255,152,0,0.1)', opacity: 0.85 },
  timeText: { color: COLORS.textSub, fontSize: 13, fontWeight: '500' },
  selectedTimeText: { color: COLORS.accent, fontWeight: 'bold' },
  bookedTimeText: { color: '#FF5252' },
  blockedTimeText: { color: '#FF9800' },
  bookedLabel: { color: '#FF5252', fontSize: 10, marginTop: 4, fontWeight: '600' },
  blockedLabel: { color: '#FF9800', fontSize: 10, marginTop: 4, fontWeight: '600', textAlign: 'center', paddingHorizontal: 4 },
  
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.bg,
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#222',
    gap: 12,
  },
  footerStacked: { flexDirection: 'column', alignItems: 'stretch' },
  footerPriceBlock: { marginBottom: 0 },
  footerPriceBlockRow: { flex: 1, flexShrink: 1, minWidth: 0, paddingRight: 4 },
  priceLabel: { color: COLORS.textSub, fontSize: 12 },
  priceValue: { color: COLORS.textMain, fontSize: 20, fontWeight: 'bold' },
  priceBsHint: { color: COLORS.textSub, fontSize: 11, marginTop: 4, flexShrink: 1 },
  bookButton: {
    backgroundColor: COLORS.accent,
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexShrink: 0,
    minWidth: 120,
    maxWidth: '42%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookButtonFull: { width: '100%', maxWidth: '100%', minWidth: 0 },
  bookButtonDisabled: { backgroundColor: '#333', opacity: 0.7 },
  bookButtonText: { color: 'black', fontSize: 16, fontWeight: 'bold' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: COLORS.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, paddingBottom: 40, borderWidth: 1, borderColor: COLORS.border },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: COLORS.textMain, fontSize: 20, fontWeight: 'bold' },
});