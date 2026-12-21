import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { TabName } from '../types/expense';

interface Props {
  userName: string;
  userEmail: string | null;
  totalEntries: number;
  isConnected: boolean;
  onNavigate: (tab: TabName) => void;
  onGoogleLogin: () => void;
}

export function ProfileScreen({
  userName,
  userEmail,
  totalEntries,
  isConnected,
  onNavigate,
  onGoogleLogin,
}: Props) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('Home')}>
          <Icon name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.title}>Account & Drive DB</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.card}>
        <Text style={styles.name}>{userName}</Text>
        <Text style={styles.meta}>{userEmail || 'Not signed in with Google'}</Text>
        <Text style={[styles.meta, { marginTop: 8 }]}>Total stored entries: {totalEntries}</Text>

        <TouchableOpacity style={styles.btn} onPress={onGoogleLogin}>
          <Icon name="google" size={18} color="#FFF" style={{ marginRight: 8 }} />
          <Text style={styles.btnText}>
            {isConnected ? 'Reconnect Google Drive' : 'Continue with Google'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  card: { backgroundColor: '#FFF', borderRadius: 20, padding: 18, elevation: 1 },
  name: { fontSize: 17, fontWeight: '700', color: '#1F2937' },
  meta: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  btn: {
    flexDirection: 'row',
    backgroundColor: '#6C3BFF',
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  btnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});