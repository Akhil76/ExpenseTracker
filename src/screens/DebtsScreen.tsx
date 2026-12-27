import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { DebtDirection, DebtRecord, LedgerTransactionItem, TabName } from '../types/expense';
import {
  getLastActivityDate,
  sendSmsReminder,
  sendWhatsAppReminder,
} from '../utils/debtReminder';

interface Props {
  debts: DebtRecord[];
  onNavigate: (tab: TabName) => void;
  onAddDebt: (
    record: Omit<DebtRecord, 'id' | 'paidAmount' | 'payments' | 'additions' | 'settled' | 'createdAt'>
  ) => Promise<void>;
  onAddPayment: (debtId: string, paymentAmount: number, note?: string) => Promise<void>;
  onAddMoreDebt?: (debtId: string, extraAmount: number, note?: string) => Promise<void>;
  onDeleteDebt: (debtId: string) => Promise<void>;
  onDeletePayment?: (debtId: string, paymentId: string) => Promise<void>;
}

interface TimelineRow extends LedgerTransactionItem {
  runningRemaining: number;
  isFallback?: boolean;
}

const normalizePartyKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

function buildPersonEntries(records: DebtRecord[]): TimelineRow[] {
  const raw: TimelineRow[] = [];

  for (const rec of records) {
    raw.push({
      id: `open-${rec.id}`,
      debtId: rec.id,
      personName: rec.personName,
      direction: rec.direction,
      kind: 'opening',
      amount: rec.principalAmount,
      date: rec.createdAt,
      note: rec.note,
      runningRemaining: 0,
    });

    for (const add of rec.additions ?? []) {
      raw.push({
        id: add.id || `add-${rec.id}-${add.date}`,
        debtId: rec.id,
        personName: rec.personName,
        direction: rec.direction,
        kind: 'opening',
        amount: add.amount,
        date: add.date,
        note: add.note ? `আরও বাকি: ${add.note}` : 'আরও বাকি যোগ',
        runningRemaining: 0,
      });
    }

    const payments = rec.payments ?? [];
    const paymentsSum = payments.reduce((s, p) => s + p.amount, 0);

    payments.forEach((p, idx) => {
      raw.push({
        id: p.id || `pay-${rec.id}-${idx}`,
        debtId: rec.id,
        personName: rec.personName,
        direction: rec.direction,
        kind: 'payment',
        amount: p.amount,
        date: p.date,
        note: p.note,
        runningRemaining: 0,
      });
    });

    const additionsSum = (rec.additions ?? []).reduce((s, a) => s + a.amount, 0);
    const effectivePrincipal = rec.principalAmount + additionsSum;
    const missingPaid = Math.max(rec.paidAmount - paymentsSum, 0);
    if (missingPaid > 0 && effectivePrincipal >= rec.paidAmount) {
      raw.push({
        id: `paid-fallback-${rec.id}`,
        debtId: rec.id,
        personName: rec.personName,
        direction: rec.direction,
        kind: 'payment',
        amount: missingPaid,
        date: rec.createdAt,
        note: 'আগের জমা রেকর্ড',
        runningRemaining: 0,
        isFallback: true,
      });
    }
  }

  raw.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  const withRunning = raw.map((item) => {
    if (item.kind === 'opening') running += item.amount;
    else running = Math.max(0, running - item.amount);
    return { ...item, runningRemaining: running };
  });

  return withRunning.sort((a, b) => b.date.localeCompare(a.date));
}

export function DebtsScreen({
  debts,
  onNavigate,
  onAddDebt,
  onAddPayment,
  onAddMoreDebt,
  onDeleteDebt,
  onDeletePayment,
}: Props) {
  const [filterTab, setFilterTab] = useState<'all' | DebtDirection>('all');
  const [personName, setPersonName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('receivable');
  const [note, setNote] = useState('');

  const [selectedPersonKey, setSelectedPersonKey] = useState<string | null>(null);
  const [modalActionMode, setModalActionMode] = useState<'payment' | 'extraDebt'>('payment');
  const [ledgerAmount, setLedgerAmount] = useState('');
  const [ledgerNote, setLedgerNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { totalReceivable, totalPayable } = useMemo(() => {
    let rec = 0;
    let pay = 0;
    for (const d of debts) {
      const rem = Math.max(d.principalAmount - d.paidAmount, 0);
      if (d.direction === 'receivable') rec += rem;
      else pay += rem;
    }
    return { totalReceivable: rec, totalPayable: pay };
  }, [debts]);

  const partyList = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        personName: string;
        direction: DebtDirection;
        principal: number;
        paid: number;
        remaining: number;
        txCount: number;
      }
    >();

    for (const d of debts) {
      if (filterTab !== 'all' && d.direction !== filterTab) continue;
      const key = normalizePartyKey(d.personName);
      const rem = Math.max(d.principalAmount - d.paidAmount, 0);
      const payments = d.payments ?? [];
      const additions = d.additions ?? [];
      const paymentsSum = payments.reduce((s, p) => s + p.amount, 0);
      const fallbackCount = Math.max(d.paidAmount - paymentsSum, 0) > 0 ? 1 : 0;
      const count = 1 + additions.length + payments.length + fallbackCount;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          personName: d.personName,
          direction: d.direction,
          principal: d.principalAmount,
          paid: d.paidAmount,
          remaining: rem,
          txCount: count,
        });
      } else {
        existing.principal += d.principalAmount;
        existing.paid += d.paidAmount;
        existing.remaining += rem;
        existing.txCount += count;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.remaining - a.remaining);
  }, [debts, filterTab]);

  const allTransactions = useMemo<TimelineRow[]>(() => {
    const grouped = new Map<string, DebtRecord[]>();
    for (const d of debts) {
      if (filterTab !== 'all' && d.direction !== filterTab) continue;
      const key = normalizePartyKey(d.personName);
      const bucket = grouped.get(key) ?? [];
      bucket.push(d);
      grouped.set(key, bucket);
    }

    const merged: TimelineRow[] = [];
    for (const records of grouped.values()) {
      merged.push(...buildPersonEntries(records));
    }
    return merged.sort((a, b) => b.date.localeCompare(a.date));
  }, [debts, filterTab]);

  const selectedLedger = useMemo(() => {
    if (!selectedPersonKey) return null;
    const personRecords = debts.filter((d) => normalizePartyKey(d.personName) === selectedPersonKey);
    if (personRecords.length === 0) return null;

    const totalPrincipal = personRecords.reduce((s, r) => s + r.principalAmount, 0);
    const totalPaid = personRecords.reduce((s, r) => s + r.paidAmount, 0);
    const totalRemaining = Math.max(totalPrincipal - totalPaid, 0);
    const activeDebtForAction =
      personRecords.find((r) => r.principalAmount - r.paidAmount > 0) ?? personRecords[0];

    const personRows = buildPersonEntries(personRecords);
    const phoneNumber = personRecords.find((r) => r.phone?.trim())?.phone?.trim();

    return {
      personName: personRecords[0].personName,
      phone: phoneNumber,
      direction: personRecords[0].direction,
      totalPrincipal,
      totalPaid,
      totalRemaining,
      records: personRecords,
      activeDebtForAction,
      personRows,
    };
  }, [debts, selectedPersonKey]);

  const handleCreate = async () => {
    const parsed = parseFloat(amount);
    if (!personName.trim() || Number.isNaN(parsed) || parsed <= 0) {
      Alert.alert('Invalid Input', 'নাম এবং সঠিক টাকার পরিমাণ দিন।');
      return;
    }

    try {
      setIsSubmitting(true);
      await onAddDebt({
        personName: personName.trim(),
        phone: phone.trim() || undefined,
        principalAmount: parsed,
        direction,
        note: note.trim() || undefined,
      });
      setPersonName('');
      setPhone('');
      setAmount('');
      setNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleModalSubmit = async () => {
    if (!selectedLedger) return;
    const target = selectedLedger.activeDebtForAction;
    const parsed = parseFloat(ledgerAmount);

    if (Number.isNaN(parsed) || parsed <= 0) {
      Alert.alert('Invalid Amount', 'সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }

    try {
      setIsSubmitting(true);

      if (modalActionMode === 'extraDebt') {
        if (onAddMoreDebt) {
          await onAddMoreDebt(target.id, parsed, ledgerNote.trim() || undefined);
        } else {
          await onAddDebt({
            personName: selectedLedger.personName,
            phone: selectedLedger.phone,
            principalAmount: parsed,
            direction: selectedLedger.direction,
            note: ledgerNote.trim() || 'আরও বাকি যোগ',
          });
        }
      } else {
        const targetRem = Math.max(target.principalAmount - target.paidAmount, 0);
        if (parsed > targetRem) {
          Alert.alert('Too High', `এই খাতায় বাকি আছে মাত্র ৳${targetRem.toLocaleString()}।`);
          return;
        }
        await onAddPayment(target.id, parsed, ledgerNote.trim() || undefined);
      }

      setLedgerAmount('');
      setLedgerNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmDeletePayment = (entry: TimelineRow) => {
    if (!onDeletePayment || entry.kind !== 'payment' || entry.isFallback) return;

    Alert.alert(
      'কিস্তি ডিলিট',
      `${entry.date} তারিখের ৳${entry.amount.toLocaleString()} কিস্তি ডিলিট করবেন?`,
      [
        { text: 'বাতিল', style: 'cancel' },
        {
          text: 'ডিলিট',
          style: 'destructive',
          onPress: () => onDeletePayment(entry.debtId, entry.id),
        },
      ]
    );
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('Home')}>
          <Icon name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.title}>তালিকাতা / বাকির খাতা</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, { backgroundColor: '#E6F9F0' }]}>
          <Text style={styles.summaryLabel}>মোট পাবো (বাকি)</Text>
          <Text style={[styles.summaryAmount, { color: '#059669' }]}>
            ৳{totalReceivable.toLocaleString()}
          </Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: '#FEECEF' }]}>
          <Text style={styles.summaryLabel}>মোট দেবো (বাকি)</Text>
          <Text style={[styles.summaryAmount, { color: '#DC2626' }]}>
            ৳{totalPayable.toLocaleString()}
          </Text>
        </View>
      </View>

      <View style={styles.formCard}>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, direction === 'receivable' && styles.recActive]}
            onPress={() => setDirection('receivable')}
          >
            <Text style={[styles.toggleText, direction === 'receivable' && styles.white]}>
              আমি পাবো
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, direction === 'payable' && styles.payActive]}
            onPress={() => setDirection('payable')}
          >
            <Text style={[styles.toggleText, direction === 'payable' && styles.white]}>
              আমি দেবো
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.input}
          placeholder="নাম (যেমন: করিম / মুদি দোকান)"
          placeholderTextColor="#9CA3AF"
          value={personName}
          onChangeText={setPersonName}
        />
        <TextInput
          style={styles.input}
          placeholder="মোবাইল নম্বর (ঐচ্ছিক, WhatsApp/SMS-এর জন্য)"
          placeholderTextColor="#9CA3AF"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />
        <TextInput
          style={styles.input}
          placeholder="মোট বাকি টাকা (৳)"
          placeholderTextColor="#9CA3AF"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />
        <TextInput
          style={styles.input}
          placeholder="নোট (ঐচ্ছিক)"
          placeholderTextColor="#9CA3AF"
          value={note}
          onChangeText={setNote}
        />

        <TouchableOpacity
          style={[styles.addBtn, isSubmitting && { opacity: 0.7 }]}
          disabled={isSubmitting}
          onPress={handleCreate}
        >
          <Icon name="notebook-plus-outline" size={20} color="#FFF" />
          <Text style={styles.addBtnText}>খাতায় তুলুন</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {(['all', 'receivable', 'payable'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.filterChip, filterTab === tab && styles.filterChipActive]}
            onPress={() => setFilterTab(tab)}
          >
            <Text style={[styles.filterText, filterTab === tab && styles.white]}>
              {tab === 'all' ? 'সব' : tab === 'receivable' ? 'পাবো' : 'দেবো'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>পার্টি খাতা ({partyList.length})</Text>
      {partyList.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.meta}>এখনো কোনো পার্টির হিসাব নেই।</Text>
        </View>
      ) : (
        partyList.map((p) => {
          const isRec = p.direction === 'receivable';
          return (
            <TouchableOpacity
              key={p.key}
              style={styles.partyRow}
              activeOpacity={0.8}
              onPress={() => {
                setSelectedPersonKey(p.key);
                setModalActionMode('payment');
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.personName}>{p.personName}</Text>
                <Text style={styles.meta}>
                  {isRec ? 'পাবো' : 'দেবো'} • {p.txCount}টি লেনদেন • মোট ৳
                  {p.principal.toLocaleString()} • জমা ৳{p.paid.toLocaleString()}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.partyRem, { color: isRec ? '#059669' : '#DC2626' }]}>
                  {p.remaining > 0 ? `বাকি ৳${p.remaining.toLocaleString()}` : 'পরিশোধিত'}
                </Text>
                <Icon name="chevron-right" size={18} color="#9CA3AF" />
              </View>
            </TouchableOpacity>
          );
        })
      )}

      <Text style={styles.sectionTitle}>সব লেনদেন ({allTransactions.length})</Text>
      <View style={styles.allTxContainer}>
        {allTransactions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.meta}>এখনো কোনো লেনদেন নেই।</Text>
          </View>
        ) : (
          allTransactions.map((tx) => {
            const isOpening = tx.kind === 'opening';
            const isRec = tx.direction === 'receivable';

            return (
              <TouchableOpacity
                key={tx.id}
                style={styles.txRow}
                activeOpacity={0.8}
                onPress={() => {
                  setSelectedPersonKey(normalizePartyKey(tx.personName));
                  setModalActionMode('payment');
                }}
              >
                <View style={styles.txLeft}>
                  <View
                    style={[
                      styles.txIcon,
                      { backgroundColor: isOpening ? '#FEECEF' : '#E6F9F0' },
                    ]}
                  >
                    <Icon
                      name={isOpening ? 'arrow-up-bold' : 'arrow-down-bold'}
                      size={18}
                      color={isOpening ? '#DC2626' : '#059669'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.personName}>
                      {tx.personName} • {isOpening ? 'বাকি তোলা' : 'জমা/কিস্তি'}
                    </Text>
                    <Text style={styles.meta}>
                      {tx.date} • {isRec ? 'পাবো' : 'দেবো'}
                      {tx.note ? ` • ${tx.note}` : ''}
                    </Text>
                    <Text style={styles.runningMeta}>
                      বাকি: ৳{tx.runningRemaining.toLocaleString()}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.txAmount,
                    { color: isOpening ? '#DC2626' : '#059669' },
                  ]}
                >
                  {isOpening ? '+' : '-'}৳{tx.amount.toLocaleString()}
                </Text>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <Modal
        visible={Boolean(selectedLedger)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPersonKey(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.ledgerSheet}>
            <View style={styles.ledgerHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.ledgerTitle}>{selectedLedger?.personName}</Text>
                <Text style={styles.meta}>
                  মোট ৳{selectedLedger?.totalPrincipal.toLocaleString()} • জমা ৳
                  {selectedLedger?.totalPaid.toLocaleString()} • বাকি ৳
                  {selectedLedger?.totalRemaining.toLocaleString()}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedPersonKey(null)}>
                <Icon name="close" size={24} color="#1F2937" />
              </TouchableOpacity>
            </View>

            {selectedLedger && (
              <View style={styles.reminderRow}>
                <TouchableOpacity
                  style={[styles.reminderBtn, styles.whatsappBtn]}
                  onPress={() =>
                    sendWhatsAppReminder({
                      personName: selectedLedger.personName,
                      phone: selectedLedger.phone,
                      direction: selectedLedger.direction,
                      totalPrincipal: selectedLedger.totalPrincipal,
                      totalPaid: selectedLedger.totalPaid,
                      totalRemaining: selectedLedger.totalRemaining,
                      lastDate: getLastActivityDate(selectedLedger.records),
                    })
                  }
                >
                  <Icon name="whatsapp" size={18} color="#FFF" />
                  <Text style={styles.reminderText}>WhatsApp</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.reminderBtn, styles.smsBtn]}
                  onPress={() =>
                    sendSmsReminder({
                      personName: selectedLedger.personName,
                      phone: selectedLedger.phone,
                      direction: selectedLedger.direction,
                      totalPrincipal: selectedLedger.totalPrincipal,
                      totalPaid: selectedLedger.totalPaid,
                      totalRemaining: selectedLedger.totalRemaining,
                      lastDate: getLastActivityDate(selectedLedger.records),
                    })
                  }
                >
                  <Icon name="message-text-outline" size={18} color="#FFF" />
                  <Text style={styles.reminderText}>SMS</Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.ledgerSectionLabel}>
              {selectedLedger?.personName}-এর সব লেনদেন ({selectedLedger?.personRows.length ?? 0})
            </Text>

            <ScrollView
              style={styles.ledgerList}
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
              {selectedLedger?.personRows.map((entry) => {
                const isOpen = entry.kind === 'opening';
                const canDeletePayment =
                  Boolean(onDeletePayment) && !isOpen && !entry.isFallback;

                return (
                  <View key={entry.id} style={styles.ledgerRow}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.ledgerKind}>
                        {isOpen ? 'বাকি তোলা' : 'জমা / কিস্তি'}
                      </Text>
                      <Text style={styles.ledgerDate}>তারিখ: {entry.date}</Text>
                      {entry.note ? (
                        <Text style={styles.ledgerNote}>নোট: {entry.note}</Text>
                      ) : null}
                      <Text style={styles.runningMeta}>
                        পরবর্তী বাকি: ৳{entry.runningRemaining.toLocaleString()}
                      </Text>
                    </View>

                    <View style={styles.ledgerRight}>
                      <Text
                        style={[
                          styles.ledgerAmount,
                          { color: isOpen ? '#DC2626' : '#059669' },
                        ]}
                      >
                        {isOpen ? '+' : '-'}৳{entry.amount.toLocaleString()}
                      </Text>
                      {canDeletePayment && (
                        <TouchableOpacity
                          style={styles.deletePaymentBtn}
                          onPress={() => confirmDeletePayment(entry)}
                        >
                          <Icon name="trash-can-outline" size={16} color="#DC2626" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}

              {selectedLedger?.records.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  style={styles.deleteRecordBtn}
                  onPress={() =>
                    Alert.alert(
                      'এন্ট্রি ডিলিট',
                      `${r.createdAt} তারিখের ৳${r.principalAmount.toLocaleString()} এন্ট্রি ডিলিট করবেন?`,
                      [
                        { text: 'বাতিল', style: 'cancel' },
                        {
                          text: 'ডিলিট',
                          style: 'destructive',
                          onPress: () => onDeleteDebt(r.id),
                        },
                      ]
                    )
                  }
                >
                  <Icon name="trash-can-outline" size={16} color="#DC2626" />
                  <Text style={styles.deleteRecordText}>
                    এন্ট্রি ডিলিট ({r.createdAt} • ৳{r.principalAmount.toLocaleString()})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {selectedLedger && (
              <View style={styles.ledgerPayBox}>
                <View style={styles.modalModeRow}>
                  <TouchableOpacity
                    style={[
                      styles.modalModeBtn,
                      modalActionMode === 'payment' && styles.modePayActive,
                    ]}
                    onPress={() => setModalActionMode('payment')}
                  >
                    <Text
                      style={[
                        styles.modalModeText,
                        modalActionMode === 'payment' && styles.white,
                      ]}
                    >
                      জমা / কিস্তি
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.modalModeBtn,
                      modalActionMode === 'extraDebt' && styles.modeExtraActive,
                    ]}
                    onPress={() => setModalActionMode('extraDebt')}
                  >
                    <Text
                      style={[
                        styles.modalModeText,
                        modalActionMode === 'extraDebt' && styles.white,
                      ]}
                    >
                      + বাকি যোগ
                    </Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.payInput}
                  placeholder={
                    modalActionMode === 'extraDebt'
                      ? 'আরও কত টাকা বাকি হলো (৳)'
                      : `কত টাকা দিল (বাকি ৳${selectedLedger.totalRemaining.toLocaleString()})`
                  }
                  placeholderTextColor="#9CA3AF"
                  keyboardType="numeric"
                  value={ledgerAmount}
                  onChangeText={setLedgerAmount}
                />
                <TextInput
                  style={styles.payInput}
                  placeholder={
                    modalActionMode === 'extraDebt'
                      ? 'নোট (ঐচ্ছিক, যেমন: চাল/ডাল)'
                      : 'নোট (ঐচ্ছিক, যেমন: বিকাশ/ক্যাশ)'
                  }
                  placeholderTextColor="#9CA3AF"
                  value={ledgerNote}
                  onChangeText={setLedgerNote}
                />
                <TouchableOpacity
                  style={[
                    styles.addBtn,
                    modalActionMode === 'extraDebt' && { backgroundColor: '#DC2626' },
                    isSubmitting && { opacity: 0.7 },
                  ]}
                  disabled={isSubmitting}
                  onPress={handleModalSubmit}
                >
                  <Text style={styles.addBtnText}>
                    {modalActionMode === 'extraDebt' ? 'বাকি যোগ করুন' : 'জমা সেভ করুন'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  summaryCard: { flex: 1, padding: 14, borderRadius: 16 },
  summaryLabel: { fontSize: 12, color: '#374151', fontWeight: '600' },
  summaryAmount: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  formCard: { backgroundColor: '#FFF', padding: 16, borderRadius: 18, marginBottom: 16, elevation: 1 },
  toggleRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: '#EFEFF5', alignItems: 'center' },
  recActive: { backgroundColor: '#059669' },
  payActive: { backgroundColor: '#DC2626' },
  toggleText: { fontWeight: '700', color: '#374151' },
  white: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    color: '#1F2937',
  },
  addBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#6C3BFF',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#EFEFF5' },
  filterChipActive: { backgroundColor: '#6C3BFF' },
  filterText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1F2937', marginTop: 16, marginBottom: 10 },
  allTxContainer: { gap: 8 },
  partyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    elevation: 1,
    gap: 10,
  },
  partyRem: { fontSize: 14, fontWeight: '800' },
  emptyCard: { backgroundColor: '#FFF', padding: 16, borderRadius: 14, alignItems: 'center' },
  personName: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  runningMeta: { fontSize: 11, color: '#4B5563', fontWeight: '600', marginTop: 2 },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 12,
    borderRadius: 14,
    elevation: 1,
    gap: 10,
  },
  txLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  txIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txAmount: { fontSize: 15, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  ledgerSheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  ledgerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  ledgerTitle: { fontSize: 19, fontWeight: '800', color: '#1F2937' },
  reminderRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    marginBottom: 4,
  },
  reminderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
  whatsappBtn: { backgroundColor: '#16A34A' },
  smsBtn: { backgroundColor: '#2563EB' },
  reminderText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  ledgerSectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#374151',
    marginTop: 10,
  },
  ledgerList: {
    marginTop: 6,
    marginBottom: 12,
    maxHeight: 320,
  },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  ledgerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deletePaymentBtn: {
    padding: 4,
  },
  ledgerKind: { fontSize: 13, fontWeight: '700', color: '#1F2937' },
  ledgerDate: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  ledgerNote: { fontSize: 12, color: '#4B5563', marginTop: 2 },
  ledgerAmount: { fontSize: 15, fontWeight: '800' },
  deleteRecordBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingVertical: 6 },
  deleteRecordText: { fontSize: 12, color: '#DC2626', fontWeight: '600' },
  ledgerPayBox: { paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  modalModeRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  modalModeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#EFEFF5',
    alignItems: 'center',
  },
  modePayActive: { backgroundColor: '#059669' },
  modeExtraActive: { backgroundColor: '#DC2626' },
  modalModeText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  payInput: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 8,
    color: '#1F2937',
  },
});