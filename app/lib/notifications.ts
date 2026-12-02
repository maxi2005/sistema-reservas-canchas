import { isRunningInExpoGo } from 'expo';

/** Push y notificaciones locales completas solo en APK/build nativo, no en Expo Go (SDK 53+). */
export const notificationsSupported = !isRunningInExpoGo();

type NotificationsModule = typeof import('expo-notifications');

let notificationsPromise: Promise<NotificationsModule | null> | null = null;
let handlerConfigured = false;

async function getNotifications(): Promise<NotificationsModule | null> {
  if (!notificationsSupported) return null;
  if (!notificationsPromise) {
    notificationsPromise = import('expo-notifications').then((Notifications) => {
      if (!handlerConfigured) {
        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true,
          }),
        });
        handlerConfigured = true;
      }
      return Notifications;
    });
  }
  return notificationsPromise;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  const Notifications = await getNotifications();
  if (!Notifications) return false;

  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleLocalNotification(input: {
  identifier: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  trigger: import('expo-notifications').NotificationTriggerInput | null;
}): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  await Notifications.scheduleNotificationAsync({
    identifier: input.identifier,
    content: {
      title: input.title,
      body: input.body,
      data: input.data,
    },
    trigger: input.trigger,
  });
}

export async function cancelLocalNotification(identifier: string): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    // ignorar
  }
}

export async function getSchedulableDateTrigger(date: Date) {
  const Notifications = await getNotifications();
  if (!Notifications) return null;
  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
  } as import('expo-notifications').NotificationTriggerInput;
}
