import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AppState, Habit, HabitEntry, UserProfile } from '../types';
import { MOCK_HABITS, MOCK_ENTRIES } from './mockData';
import { format } from 'date-fns';
import { supabase } from '../lib/supabase';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ENTRIES_PAGE_SIZE = 1000;

// Track in-flight operations to prevent race conditions and cross-mutation rollback bugs
const inFlightToggles = new Set<string>();
const pendingHabitInserts = new Map<string, Promise<boolean>>();
let activeFetchPromise: Promise<void> | null = null;
let activeFetchUserId: string | null = null;
let activeSyncCount = 0;

function isDefaultMockHabits(habits: Habit[]): boolean {
  return (
    habits.length === MOCK_HABITS.length &&
    habits.every((h, i) => h.id === MOCK_HABITS[i]?.id && h.name === MOCK_HABITS[i]?.name)
  );
}

async function fetchAllEntriesForUser(userId: string): Promise<any[]> {
  const allRows: any[] = [];
  let from = 0;

  while (true) {
    const query = supabase
      .from('entries')
      .select('*')
      .eq('user_id', userId)
      .order('id', { ascending: true });

    const { data, error } = await query.range(from, from + ENTRIES_PAGE_SIZE - 1);
    if (error) throw error;

    const batch = data || [];
    allRows.push(...batch);
    if (batch.length < ENTRIES_PAGE_SIZE) break;
    from += ENTRIES_PAGE_SIZE;
  }

  return allRows;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => {
      const beginSync = (userId: string) => {
        if (get().user?.id !== userId) return;
        activeSyncCount += 1;
        set({ syncStatus: 'syncing' });
      };

      const finishSync = (userId: string, errorMessage?: string) => {
        activeSyncCount = Math.max(0, activeSyncCount - 1);
        if (get().user?.id !== userId) return;
        if (errorMessage) {
          set({ syncStatus: 'error', syncError: errorMessage });
        } else if (activeSyncCount === 0) {
          set({ syncStatus: 'synced' });
        }
      };

      return {
        user: null,
        profile: null,
        localOwnerId: null,
        hasLocalEdits: false,
        authLoading: true,
        syncStatus: 'idle',
        syncError: null,
        habits: MOCK_HABITS,
        entries: MOCK_ENTRIES,
        theme: 'light',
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

          // Deduplicate concurrent fetches for the same authenticated user
          if (activeFetchPromise && activeFetchUserId === user.id) {
            return activeFetchPromise;
          }

          const runFetch = async () => {
            // Never expose a previous account's cached data while switching accounts
            const preState = get();
            if (preState.localOwnerId !== null && preState.localOwnerId !== user.id) {
              set({
                habits: [],
                entries: [],
                profile: null,
                localOwnerId: null,
                hasLocalEdits: false,
              });
            }

            set({ syncError: null });
            beginSync(user.id);
            try {
              const [profileRes, habitsRes, entryRows] = await Promise.all([
                supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
                supabase
                  .from('habits')
                  .select('*')
                  .eq('user_id', user.id)
                  .order('createdAt', { ascending: true })
                  .order('id', { ascending: true }),
                fetchAllEntriesForUser(user.id),
              ]);

              if (get().user?.id !== user.id) {
                finishSync(user.id);
                return;
              }

              if (profileRes.error) console.error('Error fetching profile:', profileRes.error);
              if (habitsRes.error) throw habitsRes.error;

              if (profileRes.data) {
                set({ profile: { ...profileRes.data, email: user.email } });
              } else {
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
                if (get().user?.id !== user.id) {
                  finishSync(user.id);
                  return;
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

              const remoteEntries: HabitEntry[] = entryRows.map((e: any) => ({
                habitId: e.habitId,
                date: e.date,
                completed: Boolean(e.completed),
                mood: e.mood || undefined,
              }));

              if (get().user?.id !== user.id) {
                finishSync(user.id);
                return;
              }

              const { habits: localHabits, entries: localEntries, localOwnerId, hasLocalEdits } = get();
              const isGuestOwned = localOwnerId === null;
              const isDefaultMock = isDefaultMockHabits(localHabits);

              // If remote user already has habits, check if this is a retry after a partial guest entry migration
              if (remoteHabits.length > 0) {
                if (isGuestOwned && hasLocalEdits && remoteEntries.length === 0) {
                  const remoteHabitIds = new Set(remoteHabits.map((h) => h.id));
                  const pendingEntriesMap = new Map<string, HabitEntry>();
                  for (const e of localEntries) {
                    if (!e.completed || !remoteHabitIds.has(e.habitId)) continue;
                    pendingEntriesMap.set(`${e.habitId}:${e.date}`, {
                      habitId: e.habitId,
                      date: e.date,
                      completed: true,
                      mood: e.mood,
                    });
                  }
                  const pendingEntries = Array.from(pendingEntriesMap.values());
                  if (pendingEntries.length > 0) {
                    const retryPayload = pendingEntries.map((e) => ({
                      habitId: e.habitId,
                      date: e.date,
                      completed: true,
                      user_id: user.id,
                      mood: e.mood || null,
                    }));
                    const { error: retryErr } = await supabase
                      .from('entries')
                      .upsert(retryPayload, { onConflict: 'user_id,habitId,date' });
                    if (retryErr) throw retryErr;
                    if (get().user?.id !== user.id) {
                      finishSync(user.id);
                      return;
                    }
                    set({
                      habits: remoteHabits,
                      entries: pendingEntries,
                      localOwnerId: user.id,
                      hasLocalEdits: false,
                      syncError: null,
                      authLoading: false,
                    });
                    finishSync(user.id);
                    return;
                  }
                }

                set({
                  habits: remoteHabits,
                  entries: remoteEntries,
                  localOwnerId: user.id,
                  hasLocalEdits: false,
                  syncError: null,
                  authLoading: false,
                });
                finishSync(user.id);
                return;
              }

              // Remote is empty: migrate unowned guest habits/edits (never another user's cache)
              if (isGuestOwned && (hasLocalEdits || !isDefaultMock) && localHabits.length > 0) {
                const idMap = new Map<string, string>();

                const migratedHabits: Habit[] = localHabits.map((h) => {
                  const targetId = UUID_REGEX.test(h.id) ? h.id : crypto.randomUUID();
                  idMap.set(h.id, targetId);
                  return {
                    id: targetId,
                    name: h.name,
                    icon: h.icon || 'star',
                    category: h.category || 'General',
                    color: h.color || '#7C3AED',
                    weeklyGoalDays: h.weeklyGoalDays ?? 7,
                    createdAt: (h.createdAt || format(new Date(), 'yyyy-MM-dd')).slice(0, 10),
                    archived: Boolean(h.archived),
                    reminderTime: h.reminderTime || undefined,
                  };
                });

                const dedupedEntriesMap = new Map<string, HabitEntry>();
                for (const e of localEntries) {
                  const mappedHabitId = idMap.get(e.habitId);
                  if (!mappedHabitId || !e.completed) continue;
                  dedupedEntriesMap.set(`${mappedHabitId}:${e.date}`, {
                    habitId: mappedHabitId,
                    date: e.date,
                    completed: true,
                    mood: e.mood,
                  });
                }
                const migratedEntries = Array.from(dedupedEntriesMap.values());

                const habitsPayload = migratedHabits.map((h) => ({
                  id: h.id,
                  user_id: user.id,
                  name: h.name,
                  icon: h.icon,
                  category: h.category,
                  color: h.color,
                  weeklyGoalDays: h.weeklyGoalDays,
                  createdAt: h.createdAt,
                  archived: h.archived,
                  reminderTime: h.reminderTime || null,
                }));

                const entriesPayload = migratedEntries.map((e) => ({
                  habitId: e.habitId,
                  date: e.date,
                  completed: e.completed,
                  user_id: user.id,
                  mood: e.mood || null,
                }));

                const { error: habitInsertErr } = await supabase
                  .from('habits')
                  .upsert(habitsPayload, { onConflict: 'id' });
                if (habitInsertErr) throw habitInsertErr;

                if (get().user?.id !== user.id) {
                  finishSync(user.id);
                  return;
                }

                // Store mapped UUIDs locally while keeping localOwnerId=null until entries also succeed
                set({
                  habits: migratedHabits,
                  entries: migratedEntries,
                  hasLocalEdits: true,
                });

                if (entriesPayload.length > 0) {
                  const { error: entryInsertErr } = await supabase
                    .from('entries')
                    .upsert(entriesPayload, { onConflict: 'user_id,habitId,date' });
                  if (entryInsertErr) throw entryInsertErr;
                }

                if (get().user?.id !== user.id) {
                  finishSync(user.id);
                  return;
                }

                set({
                  habits: migratedHabits,
                  entries: migratedEntries,
                  localOwnerId: user.id,
                  hasLocalEdits: false,
                  syncError: null,
                  authLoading: false,
                });
                finishSync(user.id);
              } else {
                // New authenticated account with no custom guest edits -> clean empty canvas
                set({
                  habits: [],
                  entries: [],
                  localOwnerId: user.id,
                  hasLocalEdits: false,
                  syncError: null,
                  authLoading: false,
                });
                finishSync(user.id);
              }
            } catch (err: any) {
              console.error('Error fetching/migrating user data:', err);
              if (get().user?.id !== user.id) {
                finishSync(user.id);
                return;
              }
              const state = get();
              const shouldClearMock =
                state.localOwnerId === null && !state.hasLocalEdits && isDefaultMockHabits(state.habits);
              set({
                ...(shouldClearMock ? { habits: [], entries: [] } : {}),
                authLoading: false,
              });
              finishSync(user.id, err?.message || 'Failed to sync your habits with the server.');
            }
          };

          activeFetchUserId = user.id;
          activeFetchPromise = runFetch().finally(() => {
            if (activeFetchUserId === user.id) {
              activeFetchPromise = null;
              activeFetchUserId = null;
            }
          });
          return activeFetchPromise;
        },

        updateProfile: async (updates) => {
          const { user, profile } = get();
          if (!user) return;

          const now = new Date().toISOString();
          const baseProfile: UserProfile = profile || {
            id: user.id,
            display_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
            avatar_url: user.user_metadata?.avatar_url || null,
            email: user.email,
          };
          const updatedProfile: UserProfile = { ...baseProfile, ...updates };
          set({ profile: updatedProfile });

          try {
            const payload: Record<string, any> = {
              id: user.id,
              updated_at: now,
            };
            if (updates.display_name !== undefined) payload.display_name = updates.display_name;
            if (updates.avatar_url !== undefined) payload.avatar_url = updates.avatar_url;

            const { data, error } = await supabase
              .from('profiles')
              .upsert(payload, { onConflict: 'id' })
              .select()
              .single();
            if (error) throw error;
            if (get().user?.id !== user.id) return;
            if (data) {
              set({ profile: { ...data, email: user.email } });
            }
          } catch (err) {
            console.error('Failed to update profile:', err);
            if (get().user?.id === user.id) {
              set({ profile });
            }
            throw err;
          }
        },

        signOut: async () => {
          try {
            await supabase.auth.signOut();
          } catch (err) {
            console.error('Error signing out:', err);
          } finally {
            activeSyncCount = 0;
            inFlightToggles.clear();
            set({
              user: null,
              profile: null,
              localOwnerId: null,
              hasLocalEdits: false,
              syncStatus: 'idle',
              syncError: null,
              habits: MOCK_HABITS,
              entries: MOCK_ENTRIES,
            });
          }
        },

        clearUserData: () => {
          const { localOwnerId } = get();
          activeSyncCount = 0;
          inFlightToggles.clear();
          // Only reset cached habits/entries if they belonged to an authenticated account
          if (localOwnerId !== null) {
            set({
              user: null,
              profile: null,
              localOwnerId: null,
              hasLocalEdits: false,
              syncStatus: 'idle',
              syncError: null,
              habits: MOCK_HABITS,
              entries: MOCK_ENTRIES,
            });
          } else {
            set({ user: null, profile: null, syncStatus: 'idle' });
          }
        },

        clearAllData: async () => {
          const { user } = get();
          if (user) {
            set({ syncError: null });
            beginSync(user.id);
            try {
              if (pendingHabitInserts.size > 0) {
                await Promise.allSettled(Array.from(pendingHabitInserts.values()));
              }
              if (get().user?.id !== user.id) {
                finishSync(user.id);
                return;
              }

              const { error: entriesErr } = await supabase
                .from('entries')
                .delete()
                .eq('user_id', user.id);
              if (entriesErr) throw entriesErr;

              const { error: habitsErr } = await supabase
                .from('habits')
                .delete()
                .eq('user_id', user.id);
              if (habitsErr) throw habitsErr;

              if (get().user?.id !== user.id) {
                finishSync(user.id);
                return;
              }

              set({
                habits: [],
                entries: [],
                hasLocalEdits: false,
                syncError: null,
              });
              finishSync(user.id);
            } catch (err: any) {
              finishSync(user.id, err?.message || 'Failed to clear cloud habit data.');
              throw err;
            }
          } else {
            set({
              habits: MOCK_HABITS,
              entries: MOCK_ENTRIES,
              localOwnerId: null,
              hasLocalEdits: false,
              syncStatus: 'idle',
              syncError: null,
            });
            if (typeof localStorage !== 'undefined') {
              localStorage.removeItem('nebula-habit-tracker-storage');
            }
          }
        },

        addHabit: async (habit) => {
          const trimmedName = habit.name.trim();
          if (!trimmedName) return false;

          const newHabit: Habit = {
            id: crypto.randomUUID(),
            name: trimmedName,
            icon: habit.icon || 'star',
            category: habit.category || 'General',
            color: habit.color || '#7C3AED',
            weeklyGoalDays: habit.weeklyGoalDays ?? 7,
            createdAt: format(new Date(), 'yyyy-MM-dd'),
            archived: Boolean(habit.archived),
            reminderTime: habit.reminderTime || undefined,
          };

          const { user } = get();
          set((state) => ({
            habits: [...state.habits, newHabit],
            syncError: null,
            ...(user ? {} : { hasLocalEdits: true }),
          }));

          if (!user) return true;

          const insertPromise = (async () => {
            beginSync(user.id);
            try {
              const { error } = await supabase.from('habits').insert({
                id: newHabit.id,
                user_id: user.id,
                name: newHabit.name,
                icon: newHabit.icon,
                category: newHabit.category,
                color: newHabit.color,
                weeklyGoalDays: newHabit.weeklyGoalDays,
                createdAt: newHabit.createdAt,
                archived: newHabit.archived,
                reminderTime: newHabit.reminderTime ?? null,
              });
              if (error) throw error;
              finishSync(user.id);
              return true;
            } catch (err: any) {
              console.error('Failed to save habit to database, rolling back:', err);
              if (get().user?.id === user.id) {
                set((state) => ({
                  habits: state.habits.filter((h) => h.id !== newHabit.id),
                  entries: state.entries.filter((e) => e.habitId !== newHabit.id),
                }));
              }
              finishSync(user.id, err?.message || 'Failed to save new habit. Changes reverted.');
              return false;
            } finally {
              pendingHabitInserts.delete(newHabit.id);
            }
          })();

          pendingHabitInserts.set(newHabit.id, insertPromise);
          return await insertPromise;
        },

        updateHabit: async (id, updates) => {
          if (pendingHabitInserts.has(id)) {
            const inserted = await pendingHabitInserts.get(id);
            if (!inserted) return false;
          }

          const prevHabit = get().habits.find((h) => h.id === id);
          if (!prevHabit) return false;

          const sanitizedUpdates: Partial<Habit> = { ...updates };
          if (sanitizedUpdates.name !== undefined) {
            const trimmed = sanitizedUpdates.name.trim();
            if (!trimmed) return false;
            sanitizedUpdates.name = trimmed;
          }

          const { user } = get();
          set((state) => ({
            habits: state.habits.map((h) => (h.id === id ? { ...h, ...sanitizedUpdates } : h)),
            syncError: null,
            ...(user ? {} : { hasLocalEdits: true }),
          }));

          if (!user) return true;

          if (!UUID_REGEX.test(id)) {
            set((state) => ({
              habits: state.habits.map((h) => (h.id === id ? prevHabit : h)),
              syncStatus: 'error',
              syncError: 'Habit is not synced with a valid cloud ID yet. Please retry sync.',
            }));
            return false;
          }

          beginSync(user.id);
          try {
            const dbUpdates: Record<string, any> = {
              updated_at: new Date().toISOString(),
            };
            if (sanitizedUpdates.name !== undefined) dbUpdates.name = sanitizedUpdates.name;
            if (sanitizedUpdates.icon !== undefined) dbUpdates.icon = sanitizedUpdates.icon;
            if (sanitizedUpdates.category !== undefined) dbUpdates.category = sanitizedUpdates.category;
            if (sanitizedUpdates.color !== undefined) dbUpdates.color = sanitizedUpdates.color;
            if (sanitizedUpdates.weeklyGoalDays !== undefined) dbUpdates.weeklyGoalDays = sanitizedUpdates.weeklyGoalDays;
            if (sanitizedUpdates.archived !== undefined) dbUpdates.archived = sanitizedUpdates.archived;
            if ('reminderTime' in sanitizedUpdates) {
              dbUpdates.reminderTime = sanitizedUpdates.reminderTime || null;
            }

            const { error } = await supabase
              .from('habits')
              .update(dbUpdates)
              .eq('id', id)
              .eq('user_id', user.id);
            if (error) throw error;
            finishSync(user.id);
            return true;
          } catch (err: any) {
            console.error('Failed to update habit in database, rolling back:', err);
            if (get().user?.id === user.id) {
              set((state) => ({
                habits: state.habits.map((h) => (h.id === id ? prevHabit : h)),
              }));
            }
            finishSync(user.id, err?.message || 'Failed to update habit. Changes reverted.');
            return false;
          }
        },

        deleteHabit: async (id) => {
          if (pendingHabitInserts.has(id)) {
            const inserted = await pendingHabitInserts.get(id);
            if (!inserted) return true;
          }

          const prevHabitIndex = get().habits.findIndex((h) => h.id === id);
          if (prevHabitIndex === -1) return false;
          const prevHabit = get().habits[prevHabitIndex];
          const deletedEntries = get().entries.filter((e) => e.habitId === id);

          const { user } = get();
          set((state) => ({
            habits: state.habits.filter((h) => h.id !== id),
            entries: state.entries.filter((e) => e.habitId !== id),
            syncError: null,
            ...(user ? {} : { hasLocalEdits: true }),
          }));

          if (!user) return true;

          if (!UUID_REGEX.test(id)) {
            return true;
          }

          beginSync(user.id);
          try {
            const entriesDel = await supabase
              .from('entries')
              .delete()
              .eq('habitId', id)
              .eq('user_id', user.id);
            if (entriesDel.error) throw entriesDel.error;

            const habitDel = await supabase
              .from('habits')
              .delete()
              .eq('id', id)
              .eq('user_id', user.id);
            if (habitDel.error) throw habitDel.error;

            finishSync(user.id);
            return true;
          } catch (err: any) {
            console.error('Failed to delete habit from database, rolling back:', err);
            if (get().user?.id === user.id) {
              set((state) => {
                const exists = state.habits.some((h) => h.id === id);
                const restoredHabits = exists
                  ? state.habits
                  : [
                      ...state.habits.slice(0, prevHabitIndex),
                      prevHabit,
                      ...state.habits.slice(prevHabitIndex),
                    ];
                const remainingEntries = state.entries.filter((e) => e.habitId !== id);
                return {
                  habits: restoredHabits,
                  entries: [...remainingEntries, ...deletedEntries],
                };
              });
            }
            finishSync(user.id, err?.message || 'Failed to delete habit. Changes reverted.');
            return false;
          }
        },

        toggleHabitEntry: async (habitId, date, mood) => {
          const toggleKey = `${habitId}:${date}`;
          if (inFlightToggles.has(toggleKey)) return false;
          inFlightToggles.add(toggleKey);

          try {
            if (pendingHabitInserts.has(habitId)) {
              const inserted = await pendingHabitInserts.get(habitId);
              if (!inserted) return false;
            }

            const { entries, user } = get();
            const existingEntry = entries.find((e) => e.habitId === habitId && e.date === date);
            const wasCompleted = Boolean(existingEntry?.completed);

            if (wasCompleted) {
              set((state) => ({
                entries: state.entries.filter((e) => !(e.habitId === habitId && e.date === date)),
                syncError: null,
                ...(user ? {} : { hasLocalEdits: true }),
              }));
            } else {
              const newEntry: HabitEntry = {
                habitId,
                date,
                completed: true,
                mood: mood ?? existingEntry?.mood,
              };
              set((state) => ({
                entries: [
                  ...state.entries.filter((e) => !(e.habitId === habitId && e.date === date)),
                  newEntry,
                ],
                syncError: null,
                ...(user ? {} : { hasLocalEdits: true }),
              }));
            }

            if (!user) return true;

            if (!UUID_REGEX.test(habitId)) {
              set((state) => {
                const withoutKey = state.entries.filter((e) => !(e.habitId === habitId && e.date === date));
                return {
                  entries: existingEntry ? [...withoutKey, existingEntry] : withoutKey,
                  syncStatus: 'error',
                  syncError: 'Habit is not synced with cloud database yet. Please retry sync.',
                };
              });
              return false;
            }

            beginSync(user.id);
            try {
              if (wasCompleted) {
                const { error } = await supabase
                  .from('entries')
                  .delete()
                  .eq('habitId', habitId)
                  .eq('date', date)
                  .eq('user_id', user.id);
                if (error) throw error;
              } else {
                const { error } = await supabase.from('entries').upsert(
                  {
                    user_id: user.id,
                    habitId,
                    date,
                    completed: true,
                    mood: mood ?? existingEntry?.mood ?? null,
                    updated_at: new Date().toISOString(),
                  },
                  { onConflict: 'user_id,habitId,date' }
                );
                if (error) throw error;
              }
              finishSync(user.id);
              return true;
            } catch (err: any) {
              console.error('Failed to sync entry to database, rolling back:', err);
              if (get().user?.id === user.id) {
                set((state) => {
                  const withoutKey = state.entries.filter((e) => !(e.habitId === habitId && e.date === date));
                  return {
                    entries: existingEntry ? [...withoutKey, existingEntry] : withoutKey,
                  };
                });
              }
              finishSync(user.id, err?.message || 'Failed to save progress. Please try again.');
              return false;
            }
          } finally {
            inFlightToggles.delete(toggleKey);
          }
        },

        setTheme: (theme) => set({ theme }),
        setViewMode: (viewMode) => set({ viewMode }),
        setSelectedDate: (selectedDate) => set({ selectedDate }),
        toggleStrictMode: () => set((state) => ({ strictMode: !state.strictMode })),
      };
    },
    {
      name: 'nebula-habit-tracker-storage',
      version: 4,
      partialize: (state) => ({
        localOwnerId: state.localOwnerId,
        hasLocalEdits: state.hasLocalEdits,
        habits: state.habits,
        entries: state.entries,
        theme: state.theme,
        strictMode: state.strictMode,
      }),
      migrate: (persistedState: any) => {
        if (!persistedState || typeof persistedState !== 'object') {
          return {
            localOwnerId: null,
            hasLocalEdits: false,
            habits: MOCK_HABITS,
            entries: MOCK_ENTRIES,
            theme: 'light',
            strictMode: false,
          };
        }
        const habits: Habit[] = Array.isArray(persistedState.habits) ? persistedState.habits : MOCK_HABITS;
        const entries: HabitEntry[] = Array.isArray(persistedState.entries) ? persistedState.entries : MOCK_ENTRIES;
        const defaultMock = isDefaultMockHabits(habits);
        return {
          ...persistedState,
          localOwnerId: persistedState.localOwnerId ?? null,
          hasLocalEdits:
            typeof persistedState.hasLocalEdits === 'boolean'
              ? persistedState.hasLocalEdits
              : !defaultMock,
          habits,
          entries,
          theme: persistedState.theme === 'dark' ? 'dark' : 'light',
          strictMode: Boolean(persistedState.strictMode),
        };
      },
    }
  )
);
