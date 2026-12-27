import { Alert, Linking, Platform, Share } from 'react-native';
import { DebtDirection, DebtRecord } from '../types/expense';

export interface ReminderSummary {
  personName: string;
  phone?: string;
  direction: DebtDirection;
  totalPrincipal: number;
  totalPaid: number;
  totalRemaining: number;
  lastDate?: string;
}

export function buildDebtReminderMessage(summary: ReminderSummary): string {
  const {
    personName,
    direction,
    totalPrincipal,
    totalPaid,
    totalRemaining,
    lastDate,
  } = summary;

  const headline =
    direction === 'receivable'
      ? `আসসালামু আলাইকুম ${personName}, আপনার বাকির হিসাবের সংক্ষিপ্ত বিবরণ:`
      : `আসসালামু আলাইকুম ${personName}, আমার কাছে থাকা হিসাবের সংক্ষিপ্ত বিবরণ:`;

  const lines = [
    headline,
    `• মোট: ৳${totalPrincipal.toLocaleString()}`,
    `• জমা/পরিশোধ: ৳${totalPaid.toLocaleString()}`,
    `• বাকি: ৳${totalRemaining.toLocaleString()}`,
  ];

  if (lastDate) {
    lines.push(`• সর্বশেষ লেনদেন: ${lastDate}`);
  }

  return lines.join('\n');
}

function normalizePhoneForWhatsApp(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  // বাংলাদেশি ১১ সংখ্যার নম্বর হলে 88 প্রিফিক্স যোগ করুন
  if (digits.length === 11 && digits.startsWith('01')) {
    return `88${digits}`;
  }
  return digits;
}

export async function sendWhatsAppReminder(summary: ReminderSummary): Promise<void> {
  const message = buildDebtReminderMessage(summary);
  const encoded = encodeURIComponent(message);
  const normalizedPhone = normalizePhoneForWhatsApp(summary.phone);

  const whatsappUrl = normalizedPhone
    ? `whatsapp://send?phone=${normalizedPhone}&text=${encoded}`
    : `whatsapp://send?text=${encoded}`;

  const canOpen = await Linking.canOpenURL(whatsappUrl);
  if (canOpen) {
    await Linking.openURL(whatsappUrl);
    return;
  }

  // WhatsApp না থাকলে সাধারণ Share Sheet দিয়ে পাঠানো যাবে
  await Share.share({ message });
}

export async function sendSmsReminder(summary: ReminderSummary): Promise<void> {
  const message = buildDebtReminderMessage(summary);
  const encoded = encodeURIComponent(message);
  const phonePart = summary.phone ? summary.phone.trim() : '';

  const smsUrl =
    Platform.OS === 'ios'
      ? `sms:${phonePart}&body=${encoded}`
      : `sms:${phonePart}?body=${encoded}`;

  try {
    await Linking.openURL(smsUrl);
  } catch {
    Alert.alert('SMS খোলা যায়নি', 'ডিভাইসে SMS অ্যাপ সাপোর্ট করছে না।');
  }
}

export function getLastActivityDate(records: DebtRecord[]): string | undefined {
  let latest: string | undefined;
  for (const rec of records) {
    if (!latest || rec.createdAt > latest) latest = rec.createdAt;
    for (const p of rec.payments ?? []) {
      if (!latest || p.date > latest) latest = p.date;
    }
  }
  return latest;
}