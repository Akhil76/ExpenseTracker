import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { FilterPeriod, TabName, Transaction } from '../types/expense';

interface Props {
  filter: FilterPeriod;
  totalExpense: number;
  transactions: Transaction[];
  onNavigate: (tab: TabName) => void;
}

const WEEKLY_BARS = [
  { day: 'Mon', h: 45 },
  { day: 'Tue', h: 68 },
  { day: 'Wed', h: 42 },
  { day: 'Thu', h: 100, active: true },
  { day: 'Fri', h: 74 },
  { day: 'Sat', h: 86 },
  { day: 'Sun', h: 55 },
];

export function AnalyticsScreen({ filter, totalExpense, transactions, onNavigate }: Props) {
  const budget = 30000;
  const ratio = Math.min(totalExpense / budget, 1);

  const breakdown = useMemo(() => {
    const expenses = transactions.filter((t) => t.type === 'expense');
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
  }, [transactions]);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('Home')}>
          <Icon name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.title}>Analytics</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{filter}</Text>
        </View>
      </View>

      <LinearGradient colors={['#7B3FE4', '#5A21D6']} style={styles.card}>
        <Text style={styles.label}>{filter} Spending</Text>
        <Text style={styles.amount}>৳{totalExpense.toLocaleString()}</Text>
        <View style={styles.progressBg}>
          <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]} />
        </View>
        <Text style={styles.progressText}>
          {Math.round(ratio * 100)}% of ৳{budget.toLocaleString()} reference budget
        </Text>
      </LinearGradient>

      <View style={styles.box}>
        <Text style={styles.sectionTitle}>Weekly Spending Pattern</Text>
        <View style={styles.barRow}>
          {WEEKLY_BARS.map((bar) => (
            <View key={bar.day} style={styles.barCol}>
              <View
                style={[styles.bar, { height: bar.h, backgroundColor: bar.active ? '#6C3BFF' : '#E5E7EB' }]}
              />
              <Text style={[styles.barLabel, bar.active && styles.barActive]}>{bar.day}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.box}>
        <Text style={styles.sectionTitle}>Category Breakdown</Text>
        {breakdown.length === 0 ? (
          <Text style={styles.muted}>No expense categories yet.</Text>
        ) : (
          breakdown.map((cat) => (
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
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  badge: { backgroundColor: '#EDE9FE', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 },
  badgeText: { color: '#6C3BFF', fontWeight: '700', fontSize: 12 },
  card: { borderRadius: 22, padding: 20, marginBottom: 20 },
  label: { color: '#E0D4FF', fontSize: 14 },
  amount: { color: '#FFF', fontSize: 34, fontWeight: '800', marginVertical: 8 },
  progressBg: { height: 8, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 4, marginTop: 12 },
  progressFill: { height: 8, backgroundColor: '#FFF', borderRadius: 4 },
  progressText: { color: '#E0D4FF', fontSize: 12, marginTop: 6 },
  box: { backgroundColor: '#FFF', borderRadius: 20, padding: 18, marginBottom: 18, elevation: 1 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#1F2937' },
  muted: { color: '#6B7280', marginTop: 10 },
  barRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 130, marginTop: 16 },
  barCol: { alignItems: 'center', gap: 6 },
  bar: { width: 18, borderRadius: 8 },
  barLabel: { fontSize: 12, color: '#9CA3AF' },
  barActive: { color: '#6C3BFF', fontWeight: '700' },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
  catLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  catName: { fontSize: 14, color: '#374151', fontWeight: '500' },
  catAmount: { fontSize: 14, fontWeight: '700', color: '#1F2937' },
});