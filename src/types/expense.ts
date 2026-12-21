export type TabName = 'Home' | 'Analytics' | 'Add' | 'Profile';
export type FilterPeriod = 'Daily' | 'Monthly' | 'Yearly';

export interface Transaction {
  _id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  frequency?: 'Daily' | 'Monthly' | 'One-time';
}