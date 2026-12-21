import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { BalanceCard } from '../components/BalanceCard';
import { TransactionItem } from '../components/TransactionItem';
import { FilterPeriod, TabName, Transaction } from '../types/expense';

interface Props {
  filter: FilterPeriod;
  onFilterChange: (f: FilterPeriod) => void;
  onNavigate: (tab: TabName) => void;
  onSyncPress: () => void;
  userEmail: string | null;
  isSyncing: boolean;
  totalIncome: number;
  totalExpense: number;
  totalBalance: number;
  transactions: Transaction[];
}

export function HomeScreen({
  filter,
  onFilterChange,
  onNavigate,
  onSyncPress,
  userEmail,
  isSyncing,
  totalIncome,
  totalExpense,
  totalBalance,
  transactions,
}: Props) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => onNavigate('Profile')}>
          <Icon name="menu" size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.brandRow}>
          <Icon name="chart-line-variant" size={22} color="#6C3BFF" />
          <Text style={styles.brandTitle}>ExpenseTracker</Text>
        </View>
        <TouchableOpacity style={styles.profileBadge} onPress={() => onNavigate('Profile')}>
          <Icon name="account" size={22} color="#6C3BFF" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.syncBadge} onPress={onSyncPress}>
        <View style={[styles.dot, { backgroundColor: userEmail ? '#10B981' : '#F59E0B' }]} />
        <Text style={styles.syncText}>
          {isSyncing
            ? 'Syncing with Google Drive...'
            : userEmail
            ? `Drive Active • ${userEmail}`
            : 'Local Only • Tap to Sign in'}
        </Text>
      </TouchableOpacity>

      <BalanceCard
        filter={filter}
        balance={totalBalance}
        income={totalIncome}
        expense={totalExpense}
      />

      <View style={styles.filterContainer}>
        {(['Daily', 'Monthly', 'Yearly'] as const).map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.filterBtn, filter === item && styles.filterBtnActive]}
            onPress={() => onFilterChange(item)}
          >
            <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Transactions</Text>
        <TouchableOpacity onPress={() => onNavigate('Analytics')}>
          <Text style={styles.seeAll}>Analytics</Text>
        </TouchableOpacity>
      </View>

      {transactions.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No transactions for {filter} view.</Text>
        </View>
      ) : (
        transactions.map((item) => <TransactionItem key={item._id} item={item} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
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
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  syncText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  filterContainer: { flexDirection: 'row', backgroundColor: '#EFEFF5', borderRadius: 14, padding: 4, marginBottom: 20 },
  filterBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 11 },
  filterBtnActive: { backgroundColor: '#FFF', elevation: 2 },
  filterText: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  filterTextActive: { color: '#6C3BFF' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#1F2937' },
  seeAll: { fontSize: 13, color: '#6C3BFF', fontWeight: '600' },
  empty: { backgroundColor: '#FFF', padding: 20, borderRadius: 16, alignItems: 'center' },
  emptyText: { color: '#6B7280', fontSize: 14 },
});