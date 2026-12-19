export interface Habit {
  id: string;
  name: string;
  icon: string;
  category: string;
  color: string;
  weeklyGoalDays: number; // e.g. 5 of 7
  createdAt: string;
  archived: boolean;
  reminderTime?: string;
}

export interface HabitEntry {
  habitId: string;
  date: string; // ISO yyyy-MM-dd
  completed: boolean;
  mood?: 1 | 2 | 3 | 4 | 5;
}

export interface UserProfile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  email?: string;
  created_at?: string;
}

export type ViewMode = 'Weekly' | 'Monthly' | 'Yearly';

export interface AppState {
  user: any | null;
  profile: UserProfile | null;
  localOwnerId: string | null;
  hasLocalEdits: boolean;
  authLoading: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncError: string | null;
  habits: Habit[];
  entries: HabitEntry[];
  theme: 'dark' | 'light';
  viewMode: ViewMode;
  selectedDate: string; // ISO yyyy-MM-dd
  strictMode: boolean;
  
  // Actions
  setUser: (user: any | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setAuthLoading: (loading: boolean) => void;
  clearSyncError: () => void;
  fetchUserData: () => Promise<void>;
  updateProfile: (updates: { display_name?: string; avatar_url?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  clearUserData: () => void;
  clearAllData: () => Promise<void>;
  addHabit: (habit: Omit<Habit, 'id' | 'createdAt'>) => Promise<boolean>;
  updateHabit: (id: string, updates: Partial<Habit>) => Promise<boolean>;
  deleteHabit: (id: string) => Promise<boolean>;
  toggleHabitEntry: (habitId: string, date: string, mood?: 1|2|3|4|5) => Promise<boolean>;
  setTheme: (theme: 'dark' | 'light') => void;
  setViewMode: (mode: ViewMode) => void;
  setSelectedDate: (date: string) => void;
  toggleStrictMode: () => void;
}
