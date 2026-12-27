import AsyncStorage from '@react-native-async-storage/async-storage';
import { DebtRecord } from '../types/expense';

const DEBTS_STORAGE_KEY = '@expensetracker_debts';

export async function loadLocalDebts(): Promise<DebtRecord[]> {
  const raw = await AsyncStorage.getItem(DEBTS_STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function saveLocalDebts(debts: DebtRecord[]): Promise<void> {
  await AsyncStorage.setItem(DEBTS_STORAGE_KEY, JSON.stringify(debts));
}