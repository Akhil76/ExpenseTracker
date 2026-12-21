import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { Transaction } from '../types/expense';

export function TransactionItem({ item }: { item: Transaction }) {
  const isIncome = item.type === 'income';
  return (
    <View style={styles.card}>
      <View style={styles.left}>
        <View style={[styles.iconBox, { backgroundColor: isIncome ? '#E6F9F0' : '#FEECEF' }]}>
          <Icon
            name={isIncome ? 'arrow-up' : 'arrow-down'}
            size={20}
            color={isIncome ? '#10B981' : '#EF4444'}
          />
        </View>
        <View>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.meta}>
            {item.category} • {item.date}
          </Text>
        </View>
      </View>
      <Text style={[styles.amount, { color: isIncome ? '#10B981' : '#1F2937' }]}>
        {isIncome ? '+' : '-'}৳{item.amount.toLocaleString()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    elevation: 1,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  meta: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700' },
});