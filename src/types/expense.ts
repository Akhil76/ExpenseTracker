export type TabName = 'Home' | 'Analytics' | 'Add' | 'Debts' | 'Profile';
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





export type DebtDirection = 'receivable' | 'payable'; // receivable = আমি পাবো, payable = আমি দেবো

export interface DebtRecord {
  id: string;
  personName: string;
  phone?: string;
  direction: DebtDirection;
  principalAmount: number;
  paidAmount: number;
  note?: string;
  createdAt: string; // YYYY-MM-DD
  dueDate?: string;   // YYYY-MM-DD
  settled: boolean;
}





export interface DebtPayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
}

export interface DebtRecord {
  id: string;
  personName: string;
  phone?: string;
  direction: DebtDirection;
  principalAmount: number;
  paidAmount: number;
  payments: DebtPayment[]; // প্রতিটি কিস্তি/দেওয়া টাকার হিস্ট্রি
  note?: string;
  createdAt: string; // YYYY-MM-DD
  dueDate?: string;   // YYYY-MM-DD
  settled: boolean;
}

export interface LedgerTransactionItem {
  id: string;
  debtId: string;
  personName: string;
  direction: DebtDirection;
  kind: 'opening' | 'payment';
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
}