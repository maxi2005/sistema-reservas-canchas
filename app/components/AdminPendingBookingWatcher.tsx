import { useEffect, useRef } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { isAdminUser } from '../config/adminAccounts';
import { db } from '../config/firebase';
import {
  handlePendingBookingAdded,
  handlePendingBookingRemoved,
  processPendingBookingsSnapshot,
} from '../lib/adminPendingNotifications';

/**
 * En el teléfono del admin: notificación local cuando hay una reserva nueva en estado pending.
 * Requiere que el admin tenga la app abierta o en segundo plano (listener Firestore).
 */
export function AdminPendingBookingWatcher() {
  const { user, userProfile, loading } = useAuth();
  const firstSnapshotDone = useRef(false);

  useEffect(() => {
    firstSnapshotDone.current = false;

    if (loading) return;
    if (!user?.emailVerified) return;
    if (!isAdminUser(user, userProfile)) return;

    const q = query(collection(db, 'bookings'), where('status', '==', 'pending'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        void (async () => {
          if (!firstSnapshotDone.current) {
            firstSnapshotDone.current = true;
            await processPendingBookingsSnapshot(
              snapshot.docs.map((d) => ({
                id: d.id,
                data: d.data() as Record<string, unknown>,
              }))
            );
            return;
          }

          for (const change of snapshot.docChanges()) {
            if (change.type === 'added') {
              await handlePendingBookingAdded(
                change.doc.id,
                change.doc.data() as Record<string, unknown>
              );
            } else if (change.type === 'removed') {
              await handlePendingBookingRemoved(change.doc.id);
            }
          }
        })();
      },
      (error) => {
        console.warn('[AdminPendingBookingWatcher]', error);
      }
    );

    return () => unsubscribe();
  }, [loading, user, user?.emailVerified, userProfile?.role, userProfile]);

  return null;
}
