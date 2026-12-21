import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { FilterPeriod } from '../types/expense';

interface Props {
  filter: FilterPeriod;
  balance: number;
  income: number;
  expense: number;
}

export function BalanceCard({ filter, balance, income, expense }: Props) {
  return (
    <LinearGradient colors={['#7B3FE4', '#5A21D6']} style={styles.card}>
      <Text style={styles.label}>Total Balance ({filter})</Text>
      <Text style={styles.amount}>৳{balance.toLocaleString()}</Text>

      <View style={styles.row}>
        <View style={styles.subBox}>
          <View style={styles.circle}>
            <Icon name="arrow-up" size={14} color="#10B981" />
          </View>
          <View>
            <Text style={styles.subLabel}>Income</Text>
            <Text style={styles.subAmount}>+৳{income.toLocaleString()}</Text>
          </View>
        </View>

        <View style={styles.subBox}>
          <View style={styles.circle}>
            <Icon name="arrow-down" size={14} color="#EF4444" />
          </View>
          <View>
            <Text style={styles.subLabel}>Expenses</Text>
            <Text style={styles.subAmount}>-৳{expense.toLocaleString()}</Text>
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 22, marginBottom: 20, elevation: 8 },
  label: { color: '#E0D4FF', fontSize: 14, fontWeight: '500' },
  amount: { color: '#FFF', fontSize: 34, fontWeight: '800', marginVertical: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  subBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subLabel: { color: '#E0D4FF', fontSize: 12 },
  subAmount: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});