import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  createBooking,
  getUserBookings,
  updateBookingStatus as updateBookingStatusDB,
  deleteBooking as deleteBookingDB,
  checkCourtAvailability,
  getBookedSlots,
  getOccupiedPadelCourtLabelsAtDate,
} from '../config/firebase';
import { withRetryResult } from '../lib/withRetry';
import { canCancelBooking, shouldAutoCompleteBooking } from '../lib/bookingTime';
import { cancelBookingReminder, scheduleBookingReminder } from '../lib/bookingReminders';

interface Booking {
  id: string;
  courtName: string;
  courtNumber?: string;
  sportType?: string;
  date: string;
  time?: string;
  timeSlots?: string[];
  price: number;
  /** Anticipo pagado al reservar (50% en canchas de pago). */
  depositPaid?: number;
  balanceDue?: number;
  depositPercent?: number;
  status: 'upcoming' | 'completed' | 'cancelled' | 'pending';
  image?: any;
  paymentRef?: string;
  paymentBank?: string;
  paymentPhone?: string;
  paymentDate?: string;
  /** Foto del comprobante (data URI base64 en Firestore). */
  paymentProof?: string;
  /** Reservas antiguas con comprobante en Storage (solo lectura). */
  paymentProofUrl?: string;
  paidWithWallet?: boolean;
  studentData?: {
    nombre: string;
    cedula: string;
    carrera: string;
    semestre: string;
    email?: string;
    telefono?: string;
    carnetPhoto?: string;
    companionCarnets?: string[];
  };
  userId?: string;
  createdAt?: any;
  updatedAt?: any;
}

interface BookingContextType {
  bookings: Booking[];
  loading: boolean;
  /** Mensaje si falló la última carga desde Firestore (red, permisos, etc.). */
  bookingsError: string | null;
  addBooking: (booking: Omit<Booking, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<{ success: boolean; error?: string; id?: string }>;
  removeBooking: (id: string) => Promise<{ success: boolean; error?: string }>;
  cancelBookingWithRefund: (id: string) => Promise<{ success: boolean; error?: string }>;
  updateBookingStatus: (id: string, status: Booking['status']) => Promise<{ success: boolean; error?: string }>;
  /** `soft`: sin pantalla de carga completa (pull-to-refresh, cambio de pestaña). `full`: carga inicial / reintentar. */
  refreshBookings: (mode?: 'full' | 'soft') => Promise<void>;
  getBookedSlotsForCourt: (
    courtName: string,
    dateStr: string,
    filters?: { courtNumber?: string; sportType?: string }
  ) => Promise<string[]>;
  /** Horarios bloqueados por admin con motivo (ej. mantenimiento). */
  getBlockedSlotsForCourt: (
    courtName: string,
    dateStr: string,
    filters?: { courtNumber?: string; sportType?: string }
  ) => Promise<Record<string, string>>;
  /** Padel Urbe: etiquetas "Cancha 1" / "Cancha 2" ya reservadas en ese horario completo. */
  getOccupiedPadelCourtLabelsAtDate: (
    courtName: string,
    fullDateSlot: string
  ) => Promise<{ labels: string[]; blockReasons: Record<string, string> }>;
}

const BookingContext = createContext<BookingContextType | undefined>(undefined);

export const BookingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const { user, userProfile } = useAuth();

  const loadBookings = useCallback(async (options?: { mode?: 'full' | 'soft' }) => {
    const soft = options?.mode === 'soft';

    if (!user) {
      setBookings([]);
      setBookingsError(null);
      setLoading(false);
      return;
    }

    if (!soft) {
      setLoading(true);
      setBookingsError(null);
    }
    try {
      const result = await withRetryResult(() => getUserBookings(user.uid), {
        attempts: 3,
        baseDelayMs: 400,
      });
      if (result.success) {
        let list: Booking[] = result.data || [];
        const toComplete = list.filter((b) => shouldAutoCompleteBooking(b));
        if (toComplete.length > 0) {
          await Promise.all(
            toComplete.map(async (b) => {
              const updated = await updateBookingStatusDB(b.id, 'completed');
              if (updated.success) {
                await cancelBookingReminder(b.id);
                list = list.map((row) =>
                  row.id === b.id ? { ...row, status: 'completed' as const } : row
                );
              }
            })
          );
        }
        setBookings(list);
        setBookingsError(null);

        for (const b of list) {
          if (b.status === 'upcoming') {
            void scheduleBookingReminder(b);
          }
        }
      } else {
        setBookings([]);
        setBookingsError(
          result.error ||
            'No se pudieron cargar las reservas. Comprueba tu conexión e inténtalo de nuevo.'
        );
      }
    } catch (error: any) {
      console.error('Error loading bookings:', error);
      setBookings([]);
      setBookingsError(error?.message || 'Error al cargar las reservas.');
    } finally {
      if (!soft) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadBookings({ mode: 'full' });
  }, [loadBookings]);

  const refreshBookings = useCallback(async (mode: 'full' | 'soft' = 'soft') => {
    await loadBookings({ mode });
  }, [loadBookings]);

  const addBooking = async (bookingData: Omit<Booking, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
    if (!user) {
      return { success: false, error: 'Usuario no autenticado' };
    }

    try {
      // 1. Verificamos la disponibilidad global en Firebase
      const check = await checkCourtAvailability(
        bookingData.courtName,
        bookingData.date,
        bookingData.courtNumber,
        bookingData.sportType
      );
      
      if (!check.success) {
        return {
          success: false,
          error:
            check.error ||
            'No se pudo comprobar disponibilidad. Revisa tu conexión o inténtalo en unos segundos.',
        };
      }
      
      if (!check.isAvailable) {
        const blockMsg = (check as { blockReason?: string }).blockReason;
        return {
          success: false,
          error: blockMsg
            ? `Este horario no está disponible: ${blockMsg}`
            : '¡Lo sentimos! Esta cancha ya fue reservada por otra persona en este horario.',
        };
      }

      // 2. Si está disponible, creamos la reserva
      const result = await createBooking({
        ...bookingData,
        userId: user.uid,
        userName: userProfile?.name || '',
        userEmail: user.email || '',
        userPhone: userProfile?.phone || '',
      });

      if (result.success) {
        const newBooking: Booking = {
          ...bookingData,
          id: result.id!,
          userId: user.uid,
          createdAt: new Date(),
          updatedAt: new Date()
        };

        setBookings((prev) => [...prev, newBooking]);
        setBookingsError(null);
      }

      return result;
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  };

  const removeBooking = async (id: string) => {
    try {
      const result = await deleteBookingDB(id);
      
      if (result.success) {
        setBookings(prev => prev.filter(booking => booking.id !== id));
      }
      
      return result;
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  };

  const cancelBookingWithRefund = async (id: string) => {
    try {
      const booking = bookings.find(b => b.id === id);
      if (!booking) return { success: false, error: 'Reserva no encontrada' };

      const cancelCheck = canCancelBooking(booking);
      if (!cancelCheck.allowed) {
        return { success: false, error: cancelCheck.reason || 'No se puede cancelar esta reserva.' };
      }

      const result = await updateBookingStatusDB(id, 'cancelled');
      if (!result.success) return result;

      await cancelBookingReminder(id);

      setBookings(prev =>
        prev.map(b => b.id === id ? { ...b, status: 'cancelled' } : b)
      );

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  };

  const updateBookingStatus = async (id: string, status: Booking['status']) => {
    try {
      const result = await updateBookingStatusDB(id, status);
      
      if (result.success) {
        setBookings(prev => 
          prev.map(booking => 
            booking.id === id ? { ...booking, status, updatedAt: new Date() } : booking
          )
        );
      }
      
      return result;
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  };

  const getBookedSlotsForCourt = async (
    courtName: string,
    dateStr: string,
    filters?: { courtNumber?: string; sportType?: string }
  ): Promise<string[]> => {
    const result = await getBookedSlots(courtName, dateStr, filters);
    return result.slots;
  };

  const getBlockedSlotsForCourt = async (
    courtName: string,
    dateStr: string,
    filters?: { courtNumber?: string; sportType?: string }
  ): Promise<Record<string, string>> => {
    const result = await getBookedSlots(courtName, dateStr, filters);
    return result.blockedSlots || {};
  };

  const getOccupiedPadelCourtLabelsAtDateFn = useCallback(async (courtName: string, fullDateSlot: string) => {
    const result = await getOccupiedPadelCourtLabelsAtDate(courtName, fullDateSlot);
    return {
      labels: result.success ? result.occupiedLabels : [],
      blockReasons: result.success ? result.blockReasons : {},
    };
  }, []);

  return (
    <BookingContext.Provider value={{
      bookings,
      loading,
      bookingsError,
      addBooking,
      removeBooking,
      cancelBookingWithRefund,
      updateBookingStatus,
      refreshBookings,
      getBookedSlotsForCourt,
      getBlockedSlotsForCourt,
      getOccupiedPadelCourtLabelsAtDate: getOccupiedPadelCourtLabelsAtDateFn,
    }}>
      {children}
    </BookingContext.Provider>
  );
};

export const useBookings = () => {
  const context = useContext(BookingContext);
  if (context === undefined) {
    throw new Error('useBookings must be used within a BookingProvider');
  }
  return context;
};
