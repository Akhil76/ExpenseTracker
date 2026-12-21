import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { TabName, Transaction } from '../types/expense';

interface Props {
  isConnected: boolean;
  isSaving: boolean;
  onNavigate: (tab: TabName) => void;
  onSave: (tx: Omit<Transaction, '_id'>) => Promise<void>;
}

const CATEGORIES = ['Grocery', 'Bills', 'Transport', 'Salary', 'Freelance', 'Health'];

export function AddTransactionScreen({ isConnected, isSaving, onNavigate, onSave }: Props) {
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Grocery');
  const [frequency, setFrequency] = useState<'One-time' | 'Daily' | 'Monthly'>('One-time');

  const handleSubmit = async () => {
    const parsed = parseFloat(amount);
    if (!title.trim() || Number.isNaN(parsed) || parsed <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid name and amount.');
      return;
    }

    await onSave({
      title: title.trim(),
      amount: parsed,
      type: txType,
      category,
      date: new Date().toISOString().slice(0, 10),
      frequency,
    });

    setTitle('');
    setAmount('');
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('Home')}>
          <Icon name="close" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.title}>Add Transaction</Text>
        <View style={styles.pill}>
          <Icon name="cloud-check-outline" size={14} color="#059669" />
          <Text style={styles.pillText}>{isConnected ? 'Drive' : 'Local'}</Text>
        </View>
      </View>

      <View style={styles.toggle}>
        <TouchableOpacity
          style={[styles.typeBtn, txType === 'expense' && styles.expenseActive]}
          onPress={() => setTxType('expense')}
        >
          <Text style={[styles.typeText, txType === 'expense' && styles.white]}>Expense</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.typeBtn, txType === 'income' && styles.incomeActive]}
          onPress={() => setTxType('income')}
        >
          <Text style={[styles.typeText, txType === 'income' && styles.white]}>Income</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.amountBox}>
        <Text style={styles.currency}>৳</Text>
        <TextInput
          style={styles.amountInput}
          placeholder="0.00"
          placeholderTextColor="#9CA3AF"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />
      </View>

      <Text style={styles.label}>Transaction Name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Grocery, Rickshaw, Salary"
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>Category</Text>
      <View style={styles.chipRow}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.chip, category === cat && styles.chipActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.chipText, category === cat && styles.white]}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Frequency</Text>
      <View style={styles.freqRow}>
        {(['One-time', 'Daily', 'Monthly'] as const).map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.freqBtn, frequency === item && styles.freqActive]}
            onPress={() => setFrequency(item)}
          >
            <Text style={[styles.freqText, frequency === item && styles.freqActiveText]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSubmit} disabled={isSaving}>
        {isSaving ? (
          <ActivityIndicator color="#FFF" />
        ) : (
          <>
            <Icon name="cloud-upload-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
            <Text style={styles.saveText}>
              {isConnected ? 'Save & Sync to Google Drive' : 'Save Locally'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F9F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pillText: { fontSize: 12, color: '#059669', fontWeight: '600' },
  toggle: { flexDirection: 'row', gap: 12, marginVertical: 14 },
  typeBtn: { flex: 1, paddingVertical: 12, borderRadius: 14, backgroundColor: '#EFEFF5', alignItems: 'center' },
  expenseActive: { backgroundColor: '#EF4444' },
  incomeActive: { backgroundColor: '#10B981' },
  typeText: { fontWeight: '700', color: '#4B5563' },
  white: { color: '#FFF' },
  amountBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 20 },
  currency: { fontSize: 36, fontWeight: '800', color: '#6C3BFF', marginRight: 6 },
  amountInput: { fontSize: 42, fontWeight: '800', color: '#1F2937', minWidth: 120 },
  label: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 8, marginTop: 8 },
  input: {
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
  freqRow: { flexDirection: 'row', backgroundColor: '#EFEFF5', borderRadius: 14, padding: 4, marginBottom: 20 },
  freqBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 11 },
  freqActive: { backgroundColor: '#FFF', elevation: 2 },
  freqText: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  freqActiveText: { color: '#6C3BFF' },
  saveBtn: {
    flexDirection: 'row',
    backgroundColor: '#6C3BFF',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  saveText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});