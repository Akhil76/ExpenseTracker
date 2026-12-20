import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  Transaction,
  configureGoogleDrive,
  signInAndGetToken,
  initOrLoadDriveDB,
  syncToDrive,
  saveLocalTransactions,
  loadLocalTransactions,
} from './googleDriveDB';

const { width } = Dimensions.get('window');

type TabName = 'Home' | 'Analytics' | 'Add' | 'Profile';
type FilterPeriod = 'Daily' | 'Monthly' | 'Yearly';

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
  {
    _id: '3',
    title: 'Electricity Bill',
    amount: 1450,
    type: 'expense',
    category: 'Bills',
    date: new Date().toISOString().slice(0, 10),
    frequency: 'Monthly',
  },
];

function parseTxDate(dateStr: string): Date {
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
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

  // Add Transaction Form State
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [category, setCategory] = useState<string>('Grocery');
  const [frequency, setFrequency] = useState<'One-time' | 'Daily' | 'Monthly'>('One-time');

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

  // Google Sign-In + Auto Drive DB Init/Restore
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

  // Manual Sync Button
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

  // Filter by Daily / Monthly / Yearly
  const filteredTransactions = useMemo(() => {
    const now = new Date();
    return transactions.filter((tx) => {
      const d = parseTxDate(tx.date);
      if (filter === 'Daily') {
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate()
        );
      }
      if (filter === 'Monthly') {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }
      return d.getFullYear() === now.getFullYear();
    });
  }, [transactions, filter]);

  const totalIncome = useMemo(
    () => filteredTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions]
  );

  const totalExpense = useMemo(
    () => filteredTransactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions]
  );

  const totalBalance = totalIncome - totalExpense;

  // Category Breakdown for Analytics
  const categoryBreakdown = useMemo(() => {
    const expenses = filteredTransactions.filter((t) => t.type === 'expense');
    const total = expenses.reduce((sum, t) => sum + t.amount, 0) || 1;
    const map: Record<string, number> = {};
    for (const item of expenses) {
      map[item.category] = (map[item.category] || 0) + item.amount;
    }
    const palette = ['#6C3BFF', '#F97316', '#10B981', '#EF4444', '#64748B'];
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([name, val], idx) => ({
        name,
        amount: val,
        percent: `${Math.round((val / total) * 100)}%`,
        color: palette[idx % palette.length],
      }));
  }, [filteredTransactions]);

  // Save Transaction (Local + Drive)
  const handleSaveTransaction = async () => {
    const numericAmount = parseFloat(amount);
    if (!title.trim() || Number.isNaN(numericAmount) || numericAmount <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid name and amount.');
      return;
    }

    const newTx: Transaction = {
      _id: Date.now().toString(),
      title: title.trim(),
      amount: numericAmount,
      type: txType,
      category,
      date: new Date().toISOString().slice(0, 10),
      frequency,
    };

    const updated = [newTx, ...transactions];
    setTransactions(updated);
    setTitle('');
    setAmount('');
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

  const renderHome = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => setActiveTab('Profile')}>
          <Icon name="menu" size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.brandRow}>
          <Icon name="chart-line-variant" size={22} color="#6C3BFF" />
          <Text style={styles.brandTitle}>ExpenseTracker</Text>
        </View>
        <TouchableOpacity style={styles.profileBadge} onPress={() => setActiveTab('Profile')}>
          <Icon name="account" size={22} color="#6C3BFF" />
        </TouchableOpacity>
      </View>

      {/* Drive Sync Status */}
      <TouchableOpacity style={styles.syncBadge} onPress={handleManualSync}>
        <View
          style={[
            styles.syncDot,
            { backgroundColor: accessToken ? '#10B981' : '#F59E0B' },
          ]}
        />
        <Text style={styles.syncText}>
          {isSyncing
            ? 'Syncing with Google Drive...'
            : accessToken
            ? `Drive Active • ${userEmail}`
            : 'Local Only • Tap to Sign in with Google'}
        </Text>
      </TouchableOpacity>

      {/* Balance Card */}
      <LinearGradient colors={['#7B3FE4', '#5A21D6']} style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Total Balance ({filter})</Text>
        <Text style={styles.balanceAmount}>৳{totalBalance.toLocaleString()}</Text>

        <View style={styles.balanceRow}>
          <View style={styles.balanceSubBox}>
            <View style={styles.arrowCircle}>
              <Icon name="arrow-up" size={14} color="#10B981" />
            </View>
            <View>
              <Text style={styles.subLabel}>Income</Text>
              <Text style={styles.subAmount}>+৳{totalIncome.toLocaleString()}</Text>
            </View>
          </View>

          <View style={styles.balanceSubBox}>
            <View style={styles.arrowCircle}>
              <Icon name="arrow-down" size={14} color="#EF4444" />
            </View>
            <View>
              <Text style={styles.subLabel}>Expenses</Text>
              <Text style={styles.subAmount}>-৳{totalExpense.toLocaleString()}</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      {/* Period Filter */}
      <View style={styles.filterContainer}>
        {(['Daily', 'Monthly', 'Yearly'] as const).map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.filterBtn, filter === item && styles.filterBtnActive]}
            onPress={() => setFilter(item)}
          >
            <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Recent Transactions */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Transactions</Text>
        <TouchableOpacity onPress={() => setActiveTab('Analytics')}>
          <Text style={styles.seeAllText}>Analytics</Text>
        </TouchableOpacity>
      </View>

      {filteredTransactions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No transactions for {filter} view.</Text>
        </View>
      ) : (
        filteredTransactions.map((item) => (
          <View key={item._id} style={styles.txCard}>
            <View style={styles.txLeft}>
              <View
                style={[
                  styles.txIconBox,
                  { backgroundColor: item.type === 'income' ? '#E6F9F0' : '#FEECEF' },
                ]}
              >
                <Icon
                  name={item.type === 'income' ? 'arrow-up' : 'arrow-down'}
                  size={20}
                  color={item.type === 'income' ? '#10B981' : '#EF4444'}
                />
              </View>
              <View>
                <Text style={styles.txTitle}>{item.title}</Text>
                <Text style={styles.txDate}>
                  {item.category} • {item.date}
                </Text>
              </View>
            </View>
            <Text
              style={[
                styles.txAmount,
                { color: item.type === 'income' ? '#10B981' : '#1F2937' },
              ]}
            >
              {item.type === 'income' ? '+' : '-'}৳{item.amount.toLocaleString()}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );

  const renderAnalytics = () => {
    const budget = 30000;
    const ratio = Math.min(totalExpense / budget, 1);

    return (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setActiveTab('Home')}>
            <Icon name="arrow-left" size={24} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Analytics</Text>
          <View style={styles.monthBadge}>
            <Text style={styles.monthBadgeText}>{filter}</Text>
          </View>
        </View>

        <LinearGradient colors={['#7B3FE4', '#5A21D6']} style={styles.analyticsCard}>
          <Text style={styles.balanceLabel}>{filter} Spending</Text>
          <Text style={styles.balanceAmount}>৳{totalExpense.toLocaleString()}</Text>
          <View style={styles.progressBg}>
            <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]} />
          </View>
          <Text style={styles.progressText}>
            {Math.round(ratio * 100)}% of ৳{budget.toLocaleString()} reference budget
          </Text>
        </LinearGradient>

        <View style={styles.chartCard}>
          <Text style={styles.sectionTitle}>Weekly Spending Pattern</Text>
          <View style={styles.barChartRow}>
            {[
              { day: 'Mon', h: 45 },
              { day: 'Tue', h: 68 },
              { day: 'Wed', h: 42 },
              { day: 'Thu', h: 100, active: true },
              { day: 'Fri', h: 74 },
              { day: 'Sat', h: 86 },
              { day: 'Sun', h: 55 },
            ].map((bar) => (
              <View key={bar.day} style={styles.barCol}>
                <View
                  style={[
                    styles.bar,
                    { height: bar.h, backgroundColor: bar.active ? '#6C3BFF' : '#E5E7EB' },
                  ]}
                />
                <Text style={[styles.barLabel, bar.active && { color: '#6C3BFF', fontWeight: '700' }]}>
                  {bar.day}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.sectionTitle}>Category Breakdown</Text>
          {categoryBreakdown.length === 0 ? (
            <Text style={styles.emptyText}>No expense categories yet.</Text>
          ) : (
            categoryBreakdown.map((cat) => (
              <View key={cat.name} style={styles.catRow}>
                <View style={styles.catLeft}>
                  <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                  <Text style={styles.catName}>{cat.name}</Text>
                </View>
                <Text style={styles.catAmount}>
                  ৳{cat.amount.toLocaleString()} ({cat.percent})
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    );
  };

  const renderAddScreen = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => setActiveTab('Home')}>
          <Icon name="close" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Transaction</Text>
        <View style={styles.onlinePill}>
          <Icon name="cloud-check-outline" size={14} color="#059669" />
          <Text style={styles.onlinePillText}>{accessToken ? 'Drive' : 'Local'}</Text>
        </View>
      </View>

      <View style={styles.typeToggle}>
        <TouchableOpacity
          style={[styles.typeBtn, txType === 'expense' && styles.typeBtnExpense]}
          onPress={() => setTxType('expense')}
        >
          <Text style={[styles.typeText, txType === 'expense' && { color: '#FFF' }]}>Expense</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.typeBtn, txType === 'income' && styles.typeBtnIncome]}
          onPress={() => setTxType('income')}
        >
          <Text style={[styles.typeText, txType === 'income' && { color: '#FFF' }]}>Income</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.amountInputBox}>
        <Text style={styles.currencySymbol}>৳</Text>
        <TextInput
          style={styles.amountInput}
          placeholder="0.00"
          placeholderTextColor="#9CA3AF"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />
      </View>

      <Text style={styles.inputLabel}>Transaction Name</Text>
      <TextInput
        style={styles.textInput}
        placeholder="e.g., Grocery, Rickshaw, Salary"
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.inputLabel}>Category</Text>
      <View style={styles.chipRow}>
        {['Grocery', 'Bills', 'Transport', 'Salary', 'Freelance', 'Health'].map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.chip, category === cat && styles.chipActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.inputLabel}>Frequency</Text>
      <View style={styles.filterContainer}>
        {(['One-time', 'Daily', 'Monthly'] as const).map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.filterBtn, frequency === item && styles.filterBtnActive]}
            onPress={() => setFrequency(item)}
          >
            <Text style={[styles.filterText, frequency === item && styles.filterTextActive]}>
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSaveTransaction} disabled={isSaving}>
        {isSaving ? (
          <ActivityIndicator color="#FFF" />
        ) : (
          <>
            <Icon name="cloud-upload-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
            <Text style={styles.saveBtnText}>
              {accessToken ? 'Save & Sync to Google Drive' : 'Save Locally'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );

  const renderProfile = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => setActiveTab('Home')}>
          <Icon name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Account & Drive DB</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.sectionTitle}>{userName}</Text>
        <Text style={styles.txDate}>{userEmail || 'Not signed in with Google'}</Text>
        <Text style={[styles.txDate, { marginTop: 8 }]}>
          Total stored entries: {transactions.length}
        </Text>

        <TouchableOpacity style={[styles.saveBtn, { marginTop: 18 }]} onPress={handleGoogleLogin}>
          <Icon name="google" size={18} color="#FFF" style={{ marginRight: 8 }} />
          <Text style={styles.saveBtnText}>
            {accessToken ? 'Reconnect Google Drive' : 'Continue with Google'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={{ flex: 1 }}>
        {activeTab === 'Home' && renderHome()}
        {activeTab === 'Analytics' && renderAnalytics()}
        {activeTab === 'Add' && renderAddScreen()}
        {activeTab === 'Profile' && renderProfile()}
      </View>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab('Home')}>
          <Icon name="home-variant" size={26} color={activeTab === 'Home' ? '#6C3BFF' : '#9CA3AF'} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab('Analytics')}>
          <Icon name="chart-bar" size={26} color={activeTab === 'Analytics' ? '#6C3BFF' : '#9CA3AF'} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.fab} onPress={() => setActiveTab('Add')}>
          <Icon name="plus" size={30} color="#FFF" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.navItem} onPress={handleManualSync}>
          <Icon name="database-sync" size={24} color={accessToken ? '#10B981' : '#9CA3AF'} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab('Profile')}>
          <Icon
            name="account-outline"
            size={26}
            color={activeTab === 'Profile' ? '#6C3BFF' : '#9CA3AF'}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FD', paddingTop: 36 },
  scrollContent: { padding: 20, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  iconBtn: { padding: 8, backgroundColor: '#FFF', borderRadius: 12, elevation: 2 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandTitle: { fontSize: 18, fontWeight: '800', color: '#1F2937' },
  profileBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 16,
  },
  syncDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  syncText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  balanceCard: { borderRadius: 24, padding: 22, marginBottom: 20, elevation: 8 },
  balanceLabel: { color: '#E0D4FF', fontSize: 14, fontWeight: '500' },
  balanceAmount: { color: '#FFF', fontSize: 34, fontWeight: '800', marginVertical: 8 },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  balanceSubBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  arrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subLabel: { color: '#E0D4FF', fontSize: 12 },
  subAmount: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  filterContainer: { flexDirection: 'row', backgroundColor: '#EFEFF5', borderRadius: 14, padding: 4, marginBottom: 20 },
  filterBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 11 },
  filterBtnActive: { backgroundColor: '#FFF', elevation: 2 },
  filterText: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  filterTextActive: { color: '#6C3BFF' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#1F2937' },
  seeAllText: { fontSize: 13, color: '#6C3BFF', fontWeight: '600' },
  emptyCard: { backgroundColor: '#FFF', padding: 20, borderRadius: 16, alignItems: 'center' },
  emptyText: { color: '#6B7280', fontSize: 14 },
  txCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    elevation: 1,
  },
  txLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  txIconBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  txDate: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  txAmount: { fontSize: 15, fontWeight: '700' },
  monthBadge: { backgroundColor: '#EDE9FE', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 },
  monthBadgeText: { color: '#6C3BFF', fontWeight: '700', fontSize: 12 },
  analyticsCard: { borderRadius: 22, padding: 20, marginBottom: 20 },
  progressBg: { height: 8, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 4, marginTop: 12 },
  progressFill: { height: 8, backgroundColor: '#FFF', borderRadius: 4 },
  progressText: { color: '#E0D4FF', fontSize: 12, marginTop: 6 },
  chartCard: { backgroundColor: '#FFF', borderRadius: 20, padding: 18, marginBottom: 18, elevation: 1 },
  barChartRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 130, marginTop: 16 },
  barCol: { alignItems: 'center', gap: 6 },
  bar: { width: 18, borderRadius: 8 },
  barLabel: { fontSize: 12, color: '#9CA3AF' },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
  catLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  catName: { fontSize: 14, color: '#374151', fontWeight: '500' },
  catAmount: { fontSize: 14, fontWeight: '700', color: '#1F2937' },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F9F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  onlinePillText: { fontSize: 12, color: '#059669', fontWeight: '600' },
  typeToggle: { flexDirection: 'row', gap: 12, marginVertical: 14 },
  typeBtn: { flex: 1, paddingVertical: 12, borderRadius: 14, backgroundColor: '#EFEFF5', alignItems: 'center' },
  typeBtnExpense: { backgroundColor: '#EF4444' },
  typeBtnIncome: { backgroundColor: '#10B981' },
  typeText: { fontWeight: '700', color: '#4B5563' },
  amountInputBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 20 },
  currencySymbol: { fontSize: 36, fontWeight: '800', color: '#6C3BFF', marginRight: 6 },
  amountInput: { fontSize: 42, fontWeight: '800', color: '#1F2937', minWidth: 120 },
  inputLabel: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 8, marginTop: 8 },
  textInput: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    fontSize: 15,
    color: '#1F2937',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#EFEFF5' },
  chipActive: { backgroundColor: '#6C3BFF' },
  chipText: { fontSize: 13, color: '#4B5563', fontWeight: '600' },
  chipTextActive: { color: '#FFF' },
  saveBtn: {
    flexDirection: 'row',
    backgroundColor: '#6C3BFF',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#FFF',
    height: 68,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 15,
    position: 'absolute',
    bottom: 0,
    width,
  },
  navItem: { padding: 10 },
  fab: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#6C3BFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
    elevation: 8,
  },
});