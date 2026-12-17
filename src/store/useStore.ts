import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AppState, Habit, HabitEntry, UserProfile } from '../types';
import { MOCK_HABITS, MOCK_ENTRIES } from './mockData';
import { format } from 'date-fns';
import { supabase } from '../lib/supabase';

// Set to track in-flight checkbox toggles to prevent race conditions
const inFlightToggles = new Set<string>();

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      profile: null,
      localOwnerId: null,
      authLoading: true,
      syncStatus: 'idle',
      syncError: null,
      habits: MOCK_HABITS,
      entries: MOCK_ENTRIES,
      theme: 'dark',
      viewMode: 'Monthly',
      selectedDate: format(new Date(), 'yyyy-MM-dd'),
      strictMode: false,
      
      setUser: (user) => set({ user }),
      setProfile: (profile) => set({ profile }),
      setAuthLoading: (authLoading) => set({ authLoading }),
      clearSyncError: () => set({ syncError: null }),
      
      fetchUserData: async () => {
        const { user } = get();
        if (!user) {
          set({ syncStatus: 'idle', authLoading: false });
          return;
        }
        
        set({ syncStatus: 'syncing', syncError: null });
        try {
          const [profileRes, habitsRes, entriesRes] = await Promise.all([
            supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
            supabase.from('habits').select('*').eq('user_id', user.id).order('createdAt', { ascending: true }),
            supabase.from('entries').select('*').eq('user_id', user.id)
          ]);
          
          if (profileRes.error) console.error('Error fetching profile:', profileRes.error);
          if (habitsRes.error) throw habitsRes.error;
          if (entriesRes.error) throw entriesRes.error;
          
          if (profileRes.data) {
            set({ profile: { ...profileRes.data, email: user.email } });
          } else {
            // Auto-create profile row if missing (only persist columns defined in public.profiles)
            const displayName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'User';
            const avatarUrl = user.user_metadata?.avatar_url || null;
            const { error: upsertErr } = await supabase.from('profiles').upsert({
              id: user.id,
              display_name: displayName,
              avatar_url: avatarUrl,
            });
            if (upsertErr) {
              console.error('Error provisioning profile:', upsertErr);
            }
            const fallbackProfile: UserProfile = {
              id: user.id,
              display_name: displayName,
              avatar_url: avatarUrl,
              email: user.email,
            };
            set({ profile: fallbackProfile });
          }
          
          const remoteHabits: Habit[] = (habitsRes.data || []).map((h: any) => ({
            id: h.id,
            name: h.name,
            icon: h.icon || 'star',
            category: h.category || 'General',
            color: h.color || '#7C3AED',
            weeklyGoalDays: h.weeklyGoalDays ?? 7,
            createdAt: h.createdAt,
            archived: Boolean(h.archived),
            reminderTime: h.reminderTime || undefined,
          }));

          const remoteEntries: HabitEntry[] = (entriesRes.data || []).map((e: any) => ({
            habitId: e.habitId,
            date: e.date,
            completed: Boolean(e.completed),
            mood: e.mood || undefined,
          }));
          
          // If remote user already has habits, always use their authoritative cloud data
          if (remoteHabits.length > 0) {
            set({
              habits: remoteHabits,
              entries: remoteEntries,
              localOwnerId: user.id,
              syncStatus: 'synced',
              syncError: null,
              authLoading: false,
            });
            return;
          }
          
          // Remote is empty: only consider migrating unowned guest habits (never another user's cache)
          const { habits: localHabits, entries: localEntries, localOwnerId } = get();
          const isGuestOwned = localOwnerId === null;
          const isDefaultMock = localHabits.length === MOCK_HABITS.length &&
            localHabits.every((h, i) => h.id === MOCK_HABITS[i]?.id && h.name === MOCK_HABITS[i]?.name);
            
          if (isGuestOwned && !isDefaultMock && localHabits.length > 0) {
            // Migrate guest habits to Supabase with valid UUIDs (habits MUST insert before entries for FK/RLS)
            const idMap = new Map<string, string>();
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            
            const migratedHabits: Habit[] = localHabits.map((h) => {
              const targetId = uuidRegex.test(h.id) ? h.id : crypto.randomUUID();
              idMap.set(h.id, targetId);
              return {
                id: targetId,
                name: h.name,
                icon: h.icon || 'star',
                category: h.category || 'General',
                color: h.color || '#7C3AED',
                weeklyGoalDays: h.weeklyGoalDays ?? 7,
                createdAt: h.createdAt || format(new Date(), 'yyyy-MM-dd'),
                archived: h.archived || false,
                reminderTime: h.reminderTime || undefined,
              };
            });
            
            const migratedEntries: HabitEntry[] = localEntries
              .filter(e => idMap.has(e.habitId))
              .map(e => ({
                habitId: idMap.get(e.habitId)!,
                date: e.date,
                completed: e.completed,
                mood: e.mood,
              }));
              
            const habitsPayload = migratedHabits.map(h => ({
              ...h,
              user_id: user.id,
              reminderTime: h.reminderTime || null,
            }));

            const entriesPayload = migratedEntries.map(e => ({
              ...e,
              user_id: user.id,
              mood: e.mood || null,
            }));

            const { error: habitInsertErr } = await supabase.from('habits').insert(habitsPayload);
            if (habitInsertErr) throw habitInsertErr;

            if (entriesPayload.length > 0) {
              const { error: entryInsertErr } = await supabase.from('entries').insert(entriesPayload);
              if (entryInsertErr) throw entryInsertErr;
            }
            
            set({
              habits: migratedHabits,
              entries: migratedEntries,
              localOwnerId: user.id,
              syncStatus: 'synced',
              syncError: null,
              authLoading: false,
            });
          } else {
            // New authenticated account with no custom guest habits -> show clean empty canvas
            set({
              habits: [],
              entries: [],
              localOwnerId: user.id,
              syncStatus: 'synced',
              syncError: null,
              authLoading: false,
            });
          }
        } catch (err: any) {
          console.error('Error fetching/migrating user data:', err);
          set({
            syncStatus: 'error',
            syncError: err?.message || 'Failed to sync your habits with the server.',
            authLoading: false,
          });
        }
      },
      
      updateProfile: async (updates) => {
        const { user, profile } = get();
        if (!user || !profile) return;
        
        const now = new Date().toISOString();
        const updatedProfile = { ...profile, ...updates, updated_at: now };
        set({ profile: updatedProfile });
        
        try {
          const { error } = await supabase
            .from('profiles')
            .update({ ...updates, updated_at: now })
            .eq('id', user.id);
          if (error) throw error;
        } catch (err) {
          console.error('Failed to update profile:', err);
          set({ profile });
          throw err;
        }
      },
      
      signOut: async () => {
        try {
          await supabase.auth.signOut();
        } catch (err) {
          console.error('Error signing out:', err);
        } finally {
          set({
            user: null,
            profile: null,
            localOwnerId: null,
            syncStatus: 'idle',
            syncError: null,
            habits: MOCK_HABITS,
            entries: MOCK_ENTRIES,
          });
        }
      },
      
      clearUserData: () => {
        const { localOwnerId } = get();
        // Only reset cached habits/entries if they belonged to an authenticated account
        if (localOwnerId !== null) {
          set({
            user: null,
            profile: null,
            localOwnerId: null,
            syncStatus: 'idle',
            syncError: null,
            habits: MOCK_HABITS,
            entries: MOCK_ENTRIES,
          });
        } else {
          set({ user: null, profile: null, syncStatus: 'idle' });
        }
      },
      
      addHabit: async (habit) => {
        const newHabit = { ...habit, id: crypto.randomUUID(), createdAt: format(new Date(), 'yyyy-MM-dd') };
        const prevHabits = get().habits;
        set((state) => ({ habits: [...state.habits, newHabit], syncError: null }));
        
        const { user } = get();
        if (user) {
          try {
            set({ syncStatus: 'syncing' });
            const { error } = await supabase.from('habits').insert({ ...newHabit, user_id: user.id });
            if (error) throw error;
            set({ syncStatus: 'synced' });
          } catch (err: any) {
            console.error('Failed to save habit to database, rolling back:', err);
            set({
              habits: prevHabits,
              syncStatus: 'error',
              syncError: err?.message || 'Failed to save new habit. Changes reverted.',
            });
          }
        }
      },
      
      updateHabit: async (id, updates) => {
        const prevHabits = get().habits;
        set((state) => ({
          habits: state.habits.map((h) => h.id === id ? { ...h, ...updates } : h),
          syncError: null,
        }));
        
        const { user } = get();
        if (user) {
          try {
            set({ syncStatus: 'syncing' });
            const { error } = await supabase
              .from('habits')
              .update({ ...updates, updated_at: new Date().toISOString() })
              .eq('id', id)
              .eq('user_id', user.id);
            if (error) throw error;
            set({ syncStatus: 'synced' });
          } catch (err: any) {
            console.error('Failed to update habit in database, rolling back:', err);
            set({
              habits: prevHabits,
              syncStatus: 'error',
              syncError: err?.message || 'Failed to update habit. Changes reverted.',
            });
          }
        }
      },
      
      deleteHabit: async (id) => {
        const prevHabits = get().habits;
        const prevEntries = get().entries;
        set((state) => ({
          habits: state.habits.filter((h) => h.id !== id),
          entries: state.entries.filter((e) => e.habitId !== id),
          syncError: null,
        }));
        
        const { user } = get();
        if (user) {
          try {
            set({ syncStatus: 'syncing' });
            const [entriesDel, habitDel] = await Promise.all([
              supabase.from('entries').delete().eq('habitId', id).eq('user_id', user.id),
              supabase.from('habits').delete().eq('id', id).eq('user_id', user.id)
            ]);
            if (entriesDel.error) throw entriesDel.error;
            if (habitDel.error) throw habitDel.error;
            set({ syncStatus: 'synced' });
          } catch (err: any) {
            console.error('Failed to delete habit from database, rolling back:', err);
            set({
              habits: prevHabits,
              entries: prevEntries,
              syncStatus: 'error',
              syncError: err?.message || 'Failed to delete habit. Changes reverted.',
            });
          }
        }
      },
      
      toggleHabitEntry: async (habitId, date, mood) => {
        const toggleKey = `${habitId}:${date}`;
        if (inFlightToggles.has(toggleKey)) return;
        inFlightToggles.add(toggleKey);

        const { entries, user } = get();
        const existingEntry = entries.find((e) => e.habitId === habitId && e.date === date);
        const prevEntries = entries;
        
        if (existingEntry) {
          set((state) => ({
            entries: state.entries.filter(e => !(e.habitId === habitId && e.date === date)),
            syncError: null,
          }));
        } else {
          const newEntry = { habitId, date, completed: true, mood };
          set((state) => ({ entries: [...state.entries, newEntry], syncError: null }));
        }

        if (user) {
          try {
            set({ syncStatus: 'syncing' });
            if (existingEntry) {
              const { error } = await supabase.from('entries').delete().eq('habitId', habitId).eq('date', date).eq('user_id', user.id);
              if (error) throw error;
            } else {
              const newEntry = { habitId, date, completed: true, mood };
              const { error } = await supabase.from('entries').insert({ ...newEntry, user_id: user.id });
              if (error) throw error;
            }
            set({ syncStatus: 'synced' });
          } catch (err: any) {
            console.error('Failed to sync entry to database, rolling back:', err);
            set({
              entries: prevEntries,
              syncStatus: 'error',
              syncError: err?.message || 'Failed to save progress. Please try again.',
            });
          } finally {
            inFlightToggles.delete(toggleKey);
          }
        } else {
          inFlightToggles.delete(toggleKey);
        }
      },
      
      setTheme: (theme) => set({ theme }),
      setViewMode: (viewMode) => set({ viewMode }),
      setSelectedDate: (selectedDate) => set({ selectedDate }),
      toggleStrictMode: () => set((state) => ({ strictMode: !state.strictMode })),
    }),
    {
      name: 'nebula-habit-tracker-storage',
      version: 3,
      partialize: (state) => ({
        localOwnerId: state.localOwnerId,
        habits: state.habits,
        entries: state.entries,
        theme: state.theme,
        strictMode: state.strictMode,
      }),
    }
  )
);
