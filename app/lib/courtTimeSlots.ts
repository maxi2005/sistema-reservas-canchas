/** Días disponibles para reservar (misma lógica que modal de reserva). */
export type BookingDayItem = {
  id: string;
  dayName: string;
  dayNumber: number;
  month: string;
  fullDateString: string;
};

function formatSlotRange(startH: number, endH: number): string {
  const toClock = (h: number, withMeridian: boolean) => {
    const mm = Math.round((h % 1) * 60);
    const hh24 = Math.floor(h + 1e-9);
    const isPm = hh24 >= 12;
    let h12 = hh24 % 12;
    if (h12 === 0) h12 = 12;
    const clock = `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    if (!withMeridian) return clock;
    return `${clock} ${isPm ? 'PM' : 'AM'}`;
  };
  return `${toClock(startH, false)} - ${toClock(endH, true)}`;
}

function buildUrbeTimeSlots(): { slots: string[]; hoursMap: Record<string, number> } {
  const slots: string[] = [];
  const hoursMap: Record<string, number> = {};
  for (let s = 8; s <= 19; s++) {
    const label = formatSlotRange(s, s + 1);
    slots.push(label);
    hoursMap[label] = s;
  }
  return { slots, hoursMap };
}

export const STANDARD_TIME_SLOTS = [
  '07:00 - 08:30 AM',
  '08:30 - 10:00 AM',
  '10:00 - 11:30 AM',
  '04:00 - 05:30 PM',
  '05:30 - 07:00 PM',
  '07:00 - 08:30 PM',
  '08:30 - 10:00 PM',
  '10:00 - 11:30 PM',
];

export const STANDARD_TIME_SLOT_HOURS: Record<string, number> = {
  '07:00 - 08:30 AM': 7.0,
  '08:30 - 10:00 AM': 8.5,
  '10:00 - 11:30 AM': 10.0,
  '04:00 - 05:30 PM': 16.0,
  '05:30 - 07:00 PM': 17.5,
  '07:00 - 08:30 PM': 19.0,
  '08:30 - 10:00 PM': 20.5,
  '10:00 - 11:30 PM': 22.0,
};

const urbeBuilt = buildUrbeTimeSlots();
export const URBE_TIME_SLOTS = urbeBuilt.slots;
export const URBE_TIME_SLOT_HOURS = urbeBuilt.hoursMap;

export function isUrbeCourt(courtName: string): boolean {
  return courtName.includes('Urbe');
}

export function getTimeSlotsForCourt(courtName: string): string[] {
  return isUrbeCourt(courtName) ? URBE_TIME_SLOTS : STANDARD_TIME_SLOTS;
}

export function getHoursPerSlot(courtName: string): number {
  return isUrbeCourt(courtName) ? 1 : 1.5;
}

export function getBookingDurationLabel(courtName: string, slotCount: number): string {
  const total = getHoursPerSlot(courtName) * Math.max(1, slotCount);
  return `${total} Horas`;
}

/** Parsea "Lun 20 | 04:00 - 05:30 PM, 05:30 - 07:00 PM" → slots individuales. */
export function extractTimeSlotsFromDateField(dateField: string): {
  datePrefix: string;
  slots: string[];
} | null {
  const parts = String(dateField).split(' | ');
  if (parts.length < 2) return null;
  const datePrefix = parts[0].trim();
  const slotsPart = parts.slice(1).join(' | ').trim();
  const slots = slotsPart
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (slots.length === 0) return null;
  return { datePrefix, slots };
}

export function formatBookingDateWithSlots(datePrefix: string, slots: string[]): string {
  if (slots.length === 0) return datePrefix;
  return `${datePrefix} | ${slots.join(', ')}`;
}

export function areSlotsConsecutive(slots: string[], orderedSlots: string[]): boolean {
  if (slots.length === 0) return false;
  const indices = slots
    .map((slot) => orderedSlots.indexOf(slot))
    .filter((index) => index >= 0);
  if (indices.length !== slots.length) return false;
  indices.sort((a, b) => a - b);
  for (let i = 1; i < indices.length; i++) {
    if (indices[i] !== indices[i - 1] + 1) return false;
  }
  return true;
}

export function buildForwardSlotRange(
  anchorIndex: number,
  targetIndex: number,
  orderedSlots: string[]
): string[] {
  if (anchorIndex < 0 || targetIndex < anchorIndex) return [];
  return orderedSlots.slice(anchorIndex, targetIndex + 1);
}

export function generateBookingDays(numDays: number, isUrbe: boolean = false): BookingDayItem[] {
  const days: BookingDayItem[] = [];
  const date = new Date();
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  let i = 0;
  let added = 0;
  while (added < numDays) {
    const currentDate = new Date(date.getTime());
    currentDate.setDate(date.getDate() + i);
    i++;

    const dayOfWeek = currentDate.getDay();
    if (isUrbe && (dayOfWeek === 0 || dayOfWeek === 6)) {
      continue;
    }

    const year = currentDate.getFullYear();
    const month = String(currentDate.getMonth() + 1).padStart(2, '0');
    const day = String(currentDate.getDate()).padStart(2, '0');
    const localDateString = `${year}-${month}-${day}`;

    let dayNameDisplay = dayNames[currentDate.getDay()];
    if (i === 1) dayNameDisplay = 'Hoy';
    else if (i === 2) dayNameDisplay = 'Mañ';

    days.push({
      id: localDateString,
      dayName: dayNameDisplay,
      dayNumber: currentDate.getDate(),
      month: monthNames[currentDate.getMonth()],
      fullDateString: `${dayNames[currentDate.getDay()]} ${currentDate.getDate()}`,
    });
    added++;
  }
  return days;
}
