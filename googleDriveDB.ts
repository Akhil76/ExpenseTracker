import { GoogleSignin } from '@react-native-google-signin/google-signin';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKUP_FILE_NAME = 'expense_tracker_backup.json';
const LOCAL_STORAGE_KEY = '@expensetracker_transactions';

export interface Transaction {
  _id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  frequency?: 'Daily' | 'Monthly' | 'One-time';
}

// ১. Google Sign-In কনফিগারেশন (অ্যাপ চালুর সময় একবার কল হবে)
export const configureGoogleDrive = () => {
  GoogleSignin.configure({
    scopes: ['https://www.googleapis.com/auth/drive.appdata'],
    // Google Cloud Console থেকে পাওয়া Web Client ID এখানে বসান (Android/iOS উভয়ের জন্য জরুরি)
    webClientId: 'YOUR_WEB_CLIENT_ID.apps.googleusercontent.com',
    offlineAccess: false,
  });
};

// ২. লগইন করা ও Access Token নেওয়া
export const signInAndGetToken = async (): Promise<{ email: string; name: string; accessToken: string }> => {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const signInResult = await GoogleSignin.signIn();
  const tokens = await GoogleSignin.getTokens();

  const user = (signInResult as any)?.data?.user || (signInResult as any)?.user;
  return {
    email: user?.email || 'User',
    name: user?.name || 'Expense User',
    accessToken: tokens.accessToken,
  };
};

// ৩. Drive-এর appDataFolder-এ ব্যাকআপ ফাইল খোঁজা
export const findDriveBackupId = async (accessToken: string): Promise<string | null> => {
  const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) throw new Error('Drive search failed');
  const data = await res.json();
  return data.files?.[0]?.id ?? null;
};

// ৪. Drive-এ JSON ডেটা সেভ বা আপডেট করা (Multipart Upload)
export const syncToDrive = async (accessToken: string, transactions: Transaction[]): Promise<string> => {
  const fileId = await findDriveBackupId(accessToken);
  const boundary = 'expensetracker_boundary_2026';

  const metadata = fileId
    ? { name: BACKUP_FILE_NAME }
    : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'] };

  const payload = {
    updatedAt: new Date().toISOString(),
    transactions,
  };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const url = fileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const res = await fetch(url, {
    method: fileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) throw new Error('Drive upload failed');
  const saved = await res.json();
  return saved.id;
};

// ৫. Drive থেকে ডেটা ডাউনলোড করা (না থাকলে নতুন ফাইল তৈরি করবে)
export const initOrLoadDriveDB = async (accessToken: string): Promise<Transaction[]> => {
  const fileId = await findDriveBackupId(accessToken);

  if (!fileId) {
    // নতুন ইউজার: লোকাল ডেটা নিয়ে Drive-এ প্রথমবার DB তৈরি করা
    const localData = await loadLocalTransactions();
    await syncToDrive(accessToken, localData);
    return localData;
  }

  // পুরনো ইউজার: Drive থেকে ডেটা নামিয়ে লোকাল স্টোরেজে রাখা
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Drive download failed');

  const data = await res.json();
  const transactions: Transaction[] = data.transactions || [];
  await saveLocalTransactions(transactions);
  return transactions;
};

// ৬. লোকাল স্টোরেজ (AsyncStorage) হেল্পার
export const saveLocalTransactions = async (transactions: Transaction[]) => {
  await AsyncStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(transactions));
};

export const loadLocalTransactions = async (): Promise<Transaction[]> => {
  const raw = await AsyncStorage.getItem(LOCAL_STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
};