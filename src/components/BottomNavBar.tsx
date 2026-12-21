import React from 'react';
import { Dimensions, StyleSheet, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { TabName } from '../types/expense';

const { width } = Dimensions.get('window');

interface Props {
  activeTab: TabName;
  isConnected: boolean;
  onSelectTab: (tab: TabName) => void;
  onSyncPress: () => void;
}

export function BottomNavBar({ activeTab, isConnected, onSelectTab, onSyncPress }: Props) {
  return (
    <View style={styles.bar}>
      <TouchableOpacity style={styles.item} onPress={() => onSelectTab('Home')}>
        <Icon name="home-variant" size={26} color={activeTab === 'Home' ? '#6C3BFF' : '#9CA3AF'} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.item} onPress={() => onSelectTab('Analytics')}>
        <Icon name="chart-bar" size={26} color={activeTab === 'Analytics' ? '#6C3BFF' : '#9CA3AF'} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.fab} onPress={() => onSelectTab('Add')}>
        <Icon name="plus" size={30} color="#FFF" />
      </TouchableOpacity>

      <TouchableOpacity style={styles.item} onPress={onSyncPress}>
        <Icon name="database-sync" size={24} color={isConnected ? '#10B981' : '#9CA3AF'} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.item} onPress={() => onSelectTab('Profile')}>
        <Icon name="account-outline" size={26} color={activeTab === 'Profile' ? '#6C3BFF' : '#9CA3AF'} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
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
  item: { padding: 10 },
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