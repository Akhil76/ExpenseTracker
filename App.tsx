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
import { HomeScreen } from './src/screens/HomeScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { FilterPeriod, TabName, Transaction } from './src/types/expense';
import { filterTransactionsByPeriod } from './src/utils/dateFilter';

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

export default function App() {
  const [activeTab, setActiveTab] = useState<TabName>('Home');
  const [filter, setFilter] = useState<FilterPeriod>('Monthly');

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('Expense User');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    configureGoogleDrive();
    (async () => {
      const local = await loadLocalTransactions();
      if (local.length > 0) {
        setTransactions(local);
      } else {
        setTransactions(SEED_TRANSACTIONS);
        await saveLocalTransactions(SEED_TRANSACTIONS);
      }
    })();
  }, []);

  const handleGoogleLogin = async () => {
    try {
      setIsSyncing(true);
      const { email, name, accessToken: token } = await signInAndGetToken();
      setUserEmail(email);
      setUserName(name);
      setAccessToken(token);

      const driveData = await initOrLoadDriveDB(token);
      if (driveData.length > 0) {
        setTransactions(driveData);
      } else {
        await syncToDrive(token, transactions);
      }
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
      const latest = await initOrLoadDriveDB(accessToken);
      setTransactions(latest);
      Alert.alert('Synced', 'Latest backup loaded from Google Drive.');
    } catch (err: any) {
      Alert.alert('Sync Error', err?.message || 'Drive sync failed');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveTransaction = async (newItem: Omit<Transaction, '_id'>) => {
    const newTx: Transaction = { ...newItem, _id: Date.now().toString() };
    const updated = [newTx, ...transactions];

    setTransactions(updated);
    setActiveTab('Home');
    await saveLocalTransactions(updated);

    if (accessToken) {
      try {
        setIsSaving(true);
        setIsSyncing(true);
        await syncToDrive(accessToken, updated);
      } catch {
        Alert.alert('Saved Locally', 'Drive sync failed; your data is safe on this device.');
      } finally {
        setIsSaving(false);
        setIsSyncing(false);
      }
    }
  };

  const filtered = useMemo(() => filterTransactionsByPeriod(transactions, filter), [transactions, filter]);
  const totalIncome = useMemo(
    () => filtered.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
    [filtered]
  );
  const totalExpense = useMemo(
    () => filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    [filtered]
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
        {activeTab === 'Profile' && (
          <ProfileScreen
            userName={userName}
            userEmail={userEmail}
            totalEntries={transactions.length}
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