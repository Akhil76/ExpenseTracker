import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StatusBar, StyleSheet, View } from 'react-native';
import {
  configureGoogleDrive,
  initOrLoadDriveDB,
  loadLocalTransactions,
  saveLocalTransactions,
  signInAndGetToken,
  syncToDrive,
} from './googleDriveDB';
import { BottomNavBar } from './src/components/BottomNavBar';
import { AddTransactionScreen } from './src/screens/AddTransactionScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { DebtsScreen } from './src/screens/DebtsScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { DebtPayment, DebtRecord, FilterPeriod, TabName, Transaction } from './src/types/expense';
import { filterTransactionsByPeriod } from './src/utils/dateFilter';
import { loadLocalDebts, saveLocalDebts } from './src/utils/debtStorage';

const SEED_TRANSACTIONS: Transaction[] = [
  {
    _id: '1',
    title: 'Salary',
    amount: 25000,
    type: 'income',
    category: 'Salary',
    date: new Date().toISOString().slice(0, 10),
    frequency: 'Monthly',
  },
  {
    _id: '2',
    title: 'Supermarket Shopping',
    amount: 1200,
    type: 'expense',
    category: 'Grocery',
    date: new Date().toISOString().slice(0, 10),
    frequency: 'One-time',
  },
];

function mergePayments(
  existing: DebtPayment[] = [],
  incoming: DebtPayment[] = []
): DebtPayment[] {
  const map = new Map<string, DebtPayment>();
  for (const p of [...existing, ...incoming]) {
    if (p?.id) {
      map.set(p.id, p);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function mergeDebtRecords(localDebts: DebtRecord[], remoteDebts: DebtRecord[]): DebtRecord[] {
  const map = new Map<string, DebtRecord>();

  for (const item of [...localDebts, ...remoteDebts]) {
    const normalizedPayments = mergePayments([], item.payments ?? []);
    const prev = map.get(item.id);

    if (!prev) {
      map.set(item.id, {
        ...item,
        payments: normalizedPayments,
        additions: [],
      });
      continue;
    }

    const mergedPayments = mergePayments(prev.payments ?? [], normalizedPayments);
    const paymentsSum = mergedPayments.reduce((sum, p) => sum + p.amount, 0);
    const principal = item.principalAmount ?? prev.principalAmount ?? 0;
    const maxPaid = Math.min(
      principal,
      Math.max(prev.paidAmount ?? 0, item.paidAmount ?? 0, paymentsSum)
    );

    map.set(item.id, {
      ...prev,
      ...item,
      phone: item.phone ?? prev.phone,
      note: item.note ?? prev.note,
      principalAmount: principal,
      payments: mergedPayments,
      additions: [],
      paidAmount: maxPaid,
      settled: maxPaid >= principal,
    });
  }

  return Array.from(map.values());
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabName>('Home');
  const [filter, setFilter] = useState<FilterPeriod>('Monthly');

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('Expense User');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);

  useEffect(() => {
    configureGoogleDrive();
    (async () => {
      const [localTx, localDebts] = await Promise.all([
        loadLocalTransactions(),
        loadLocalDebts(),
      ]);

      if (localTx.length > 0) {
        setTransactions(localTx);
      } else {
        setTransactions(SEED_TRANSACTIONS);
        await saveLocalTransactions(SEED_TRANSACTIONS);
      }

      const normalizedDebts = localDebts.map((d) => ({
        ...d,
        payments: mergePayments([], d.payments ?? []),
        additions: [],
      }));
      setDebts(normalizedDebts);
    })();
  }, []);

  const syncBothToDrive = async (
    token: string,
    nextTransactions: Transaction[],
    nextDebts: DebtRecord[]
  ) => {
    try {
      setIsSyncing(true);
      await (syncToDrive as any)(token, nextTransactions, nextDebts);
    } catch {
      Alert.alert('Saved Locally', 'Drive sync failed; your data is safe on this device.');
    } finally {
      setIsSyncing(false);
    }
  };

  const applyDriveBundle = async (
    token: string,
    currentTx: Transaction[],
    currentDebts: DebtRecord[]
  ) => {
    const rawResult: any = await initOrLoadDriveDB(token);

    if (Array.isArray(rawResult)) {
      if (rawResult.length > 0) {
        setTransactions(rawResult);
        await saveLocalTransactions(rawResult);
      } else if (currentTx.length > 0 || currentDebts.length > 0) {
        await (syncToDrive as any)(token, currentTx, currentDebts);
      }
      return;
    }

    const driveTx: Transaction[] = rawResult?.transactions ?? [];
    const driveDebts: DebtRecord[] = rawResult?.debts ?? [];

    if (driveTx.length > 0 || driveDebts.length > 0) {
      const mergedDebts = mergeDebtRecords(currentDebts, driveDebts);
      const nextTx = driveTx.length > 0 ? driveTx : currentTx;

      setTransactions(nextTx);
      setDebts(mergedDebts);
      await Promise.all([
        saveLocalTransactions(nextTx),
        saveLocalDebts(mergedDebts),
      ]);
    } else if (currentTx.length > 0 || currentDebts.length > 0) {
      await (syncToDrive as any)(token, currentTx, currentDebts);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setIsSyncing(true);
      const { email, name, accessToken: token } = await signInAndGetToken();
      setUserEmail(email);
      setUserName(name);
      setAccessToken(token);

      await applyDriveBundle(token, transactions, debts);
      Alert.alert('Connected', `Google Drive DB active for ${email}`);
    } catch (err: any) {
      Alert.alert('Google Sign-In Failed', err?.message || 'Could not connect to Google Drive');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleManualSync = async () => {
    if (!accessToken) {
      await handleGoogleLogin();
      return;
    }
    try {
      setIsSyncing(true);
      await applyDriveBundle(accessToken, transactions, debts);
      Alert.alert('Synced', 'Latest backup loaded from Google Drive.');
    } catch (err: any) {
      Alert.alert('Sync Error', err?.message || 'Drive sync failed');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveTransaction = async (newItem: Omit<Transaction, '_id'>) => {
    const newTx: Transaction = { ...newItem, _id: Date.now().toString() };
    const updatedTx = [newTx, ...transactions];

    setTransactions(updatedTx);
    setActiveTab('Home');
    await saveLocalTransactions(updatedTx);

    if (accessToken) {
      setIsSaving(true);
      await syncBothToDrive(accessToken, updatedTx, debts);
      setIsSaving(false);
    }
  };

  const handleAddDebt = async (
    record: Omit<
      DebtRecord,
      'id' | 'paidAmount' | 'payments' | 'additions' | 'settled' | 'createdAt'
    >
  ) => {
    const newDebt: DebtRecord = {
      ...record,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paidAmount: 0,
      payments: [],
      additions: [],
      settled: false,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const updatedDebts = [newDebt, ...debts];

    setDebts(updatedDebts);
    await saveLocalDebts(updatedDebts);

    if (accessToken) {
      await syncBothToDrive(accessToken, transactions, updatedDebts);
    }
  };

  // প্রথম বাকির সাথে না মিশিয়ে আলাদা DebtRecord হিসেবে নতুন বাকি যোগ
  const handleAddMoreDebt = async (debtId: string, extraAmount: number, note?: string) => {
    const sourceRecord = debts.find((item) => item.id === debtId);
    if (!sourceRecord) return;

    const newDebt: DebtRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      personName: sourceRecord.personName,
      phone: sourceRecord.phone,
      direction: sourceRecord.direction,
      principalAmount: extraAmount,
      paidAmount: 0,
      payments: [],
      additions: [],
      note: note?.trim() || 'নতুন বাকি যোগ',
      createdAt: new Date().toISOString().slice(0, 10),
      dueDate: sourceRecord.dueDate,
      settled: false,
    };

    const updatedDebts = [newDebt, ...debts];

    setDebts(updatedDebts);
    await saveLocalDebts(updatedDebts);

    if (accessToken) {
      await syncBothToDrive(accessToken, transactions, updatedDebts);
    }
  };

  const handleAddPayment = async (debtId: string, paymentAmount: number, note?: string) => {
    const today = new Date().toISOString().slice(0, 10);

    const updatedDebts = debts.map((item) => {
      if (item.id !== debtId) return item;

      const newPayment: DebtPayment = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        amount: paymentAmount,
        date: today,
        note,
      };

      const nextPayments = mergePayments([newPayment], item.payments ?? []);
      const nextPaid = Math.min(
        item.principalAmount,
        nextPayments.reduce((sum, p) => sum + p.amount, 0)
      );

      return {
        ...item,
        paidAmount: nextPaid,
        payments: nextPayments,
        settled: nextPaid >= item.principalAmount,
      };
    });

    setDebts(updatedDebts);
    await saveLocalDebts(updatedDebts);

    if (accessToken) {
      await syncBothToDrive(accessToken, transactions, updatedDebts);
    }
  };

  const handleDeletePayment = async (debtId: string, paymentId: string) => {
    const updatedDebts = debts.map((item) => {
      if (item.id !== debtId) return item;

      const remainingPayments = (item.payments ?? []).filter((p) => p.id !== paymentId);
      const nextPaid = Math.min(
        item.principalAmount,
        remainingPayments.reduce((sum, p) => sum + p.amount, 0)
      );

      return {
        ...item,
        paidAmount: nextPaid,
        payments: remainingPayments,
        settled: nextPaid >= item.principalAmount,
      };
    });

    setDebts(updatedDebts);
    await saveLocalDebts(updatedDebts);

    if (accessToken) {
      await syncBothToDrive(accessToken, transactions, updatedDebts);
    }
  };

  const handleDeleteDebt = async (debtId: string) => {
    const updatedDebts = debts.filter((item) => item.id !== debtId);

    setDebts(updatedDebts);
    await saveLocalDebts(updatedDebts);

    if (accessToken) {
      await syncBothToDrive(accessToken, transactions, updatedDebts);
    }
  };

  const filtered = useMemo(
    () => filterTransactionsByPeriod(transactions, filter),
    [transactions, filter]
  );

  const debtCashflow = useMemo(() => {
    let extraIncome = 0;
    let extraExpense = 0;

    const isInFilter = (dateStr: string) =>
      filterTransactionsByPeriod(
        [
          {
            _id: 'check',
            title: 'check',
            amount: 1,
            type: 'income',
            category: 'Debt',
            date: dateStr,
          },
        ],
        filter
      ).length > 0;

    for (const d of debts) {
      const payments = d.payments ?? [];
      const paymentsSum = payments.reduce((sum, p) => sum + p.amount, 0);

      for (const p of payments) {
        if (!isInFilter(p.date)) continue;
        if (d.direction === 'receivable') {
          extraIncome += p.amount; // বকেয়া টাকা পেলাম -> Main Income
        } else {
          extraExpense += p.amount; // বকেয়া টাকা দিলাম -> Main Expense
        }
      }

      const fallbackPaid = Math.max((d.paidAmount ?? 0) - paymentsSum, 0);
      if (fallbackPaid > 0 && isInFilter(d.createdAt)) {
        if (d.direction === 'receivable') {
          extraIncome += fallbackPaid;
        } else {
          extraExpense += fallbackPaid;
        }
      }
    }

    return { extraIncome, extraExpense };
  }, [debts, filter]);

  const totalIncome = useMemo(
    () =>
      filtered.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0) +
      debtCashflow.extraIncome,
    [filtered, debtCashflow.extraIncome]
  );

  const totalExpense = useMemo(
    () =>
      filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0) +
      debtCashflow.extraExpense,
    [filtered, debtCashflow.extraExpense]
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.body}>
        {activeTab === 'Home' && (
          <HomeScreen
            filter={filter}
            onFilterChange={setFilter}
            onNavigate={setActiveTab}
            onSyncPress={handleManualSync}
            userEmail={userEmail}
            isSyncing={isSyncing}
            totalIncome={totalIncome}
            totalExpense={totalExpense}
            totalBalance={totalIncome - totalExpense}
            transactions={filtered}
          />
        )}
        {activeTab === 'Analytics' && (
          <AnalyticsScreen
            filter={filter}
            totalExpense={totalExpense}
            transactions={filtered}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'Add' && (
          <AddTransactionScreen
            isConnected={Boolean(accessToken)}
            isSaving={isSaving}
            onNavigate={setActiveTab}
            onSave={handleSaveTransaction}
          />
        )}
        {activeTab === 'Debts' && (
          <DebtsScreen
            debts={debts}
            onNavigate={setActiveTab}
            onAddDebt={handleAddDebt}
            onAddPayment={handleAddPayment}
            onAddMoreDebt={handleAddMoreDebt}
            onDeleteDebt={handleDeleteDebt}
            onDeletePayment={handleDeletePayment}
          />
        )}
        {activeTab === 'Profile' && (
          <ProfileScreen
            userName={userName}
            userEmail={userEmail}
            totalEntries={transactions.length + debts.length}
            isConnected={Boolean(accessToken)}
            onNavigate={setActiveTab}
            onGoogleLogin={handleGoogleLogin}
          />
        )}
      </View>

      <BottomNavBar
        activeTab={activeTab}
        isConnected={Boolean(accessToken)}
        onSelectTab={setActiveTab}
        onSyncPress={handleManualSync}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FD', paddingTop: 36 },
  body: { flex: 1 },
});