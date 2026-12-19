const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface MockDbState {
  profiles: any[];
  habits: any[];
  entries: any[];
  currentUserId: string | null;
  delaysMs: Partial<Record<'profiles' | 'habits' | 'entries', number>>;
  failOnce: Set<'profiles' | 'habits' | 'entries'>;
  failAlways: Set<'profiles' | 'habits' | 'entries'>;
  insertCalls: { table: string; count: number }[];
}

export function createMockSupabase(initial?: Partial<MockDbState>) {
  const db: MockDbState = {
    profiles: [],
    habits: [],
    entries: [],
    currentUserId: null,
    delaysMs: {},
    failOnce: new Set(),
    failAlways: new Set(),
    insertCalls: [],
    ...initial,
  };

  let nextEntryId = 1;

  const maybeDelayAndFail = async (table: 'profiles' | 'habits' | 'entries') => {
    const shouldFailAlways = db.failAlways.has(table);
    const shouldFailOnce = db.failOnce.has(table);
    if (shouldFailOnce) {
      db.failOnce.delete(table);
    }
    const delay = db.delaysMs[table];
    if (delay && delay > 0) {
      await new Promise((r) => setTimeout(r, delay));
    }
    if (shouldFailAlways) {
      return { message: `Simulated database failure on ${table}`, code: '500' };
    }
    if (shouldFailOnce) {
      return { message: `Simulated transient failure on ${table}`, code: '500' };
    }
    return null;
  };

  const validateUuid = (val: any, field: string) => {
    if (typeof val !== 'string' || !UUID_REGEX.test(val)) {
      return { message: `invalid input syntax for type uuid: "${String(val)}" (${field})`, code: '22P02' };
    }
    return null;
  };

  class QueryBuilder {
    private table: 'profiles' | 'habits' | 'entries';
    private op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
    private payload: any = null;
    private upsertOpts: any = {};
    private filters: { col: string; val: any }[] = [];
    private orderClauses: { col: string; asc: boolean }[] = [];
    private rangeBounds: { from: number; to: number } | null = null;
    private wantSingle: 'none' | 'single' | 'maybeSingle' = 'none';

    constructor(table: 'profiles' | 'habits' | 'entries') {
      this.table = table;
    }

    select(_cols?: string) {
      return this;
    }

    insert(values: any) {
      this.op = 'insert';
      this.payload = values;
      return this;
    }

    upsert(values: any, opts: any = {}) {
      this.op = 'upsert';
      this.payload = values;
      this.upsertOpts = opts;
      return this;
    }

    update(values: any) {
      this.op = 'update';
      this.payload = values;
      return this;
    }

    delete() {
      this.op = 'delete';
      return this;
    }

    eq(col: string, val: any) {
      this.filters.push({ col, val });
      return this;
    }

    order(col: string, opts?: { ascending?: boolean }) {
      this.orderClauses.push({ col, asc: opts?.ascending !== false });
      return this;
    }

    range(from: number, to: number) {
      this.rangeBounds = { from, to };
      return this;
    }

    single() {
      this.wantSingle = 'single';
      return this;
    }

    maybeSingle() {
      this.wantSingle = 'maybeSingle';
      return this;
    }

    then<TResult1 = any, TResult2 = never>(
      onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return this.execute().then(onfulfilled, onrejected);
    }

    private matchesFilters(row: any): boolean {
      return this.filters.every((f) => row[f.col] === f.val);
    }

    private async execute(): Promise<{ data: any; error: any }> {
      const simError = await maybeDelayAndFail(this.table);
      if (simError) return { data: null, error: simError };

      // Enforce RLS: authenticated user required
      if (!db.currentUserId) {
        return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      }

      const authUid = db.currentUserId;
      for (const f of this.filters) {
        if (f.col === 'id' || f.col === 'user_id' || f.col === 'habitId') {
          const uuidErr = validateUuid(f.val, f.col);
          if (uuidErr) return { data: null, error: uuidErr };
        }
      }

      if (this.op === 'select') {
        let rows = db[this.table].filter((r) => {
          const rlsOwner = this.table === 'profiles' ? r.id : r.user_id;
          return rlsOwner === authUid && this.matchesFilters(r);
        });
        if (this.orderClauses.length > 0) {
          rows = [...rows].sort((a, b) => {
            for (const { col, asc } of this.orderClauses) {
              const av = a[col];
              const bv = b[col];
              if (av === bv) continue;
              if (typeof av === 'number' && typeof bv === 'number') {
                return asc ? av - bv : bv - av;
              }
              const cmp = String(av ?? '').localeCompare(String(bv ?? ''));
              if (cmp !== 0) return asc ? cmp : -cmp;
            }
            return 0;
          });
        }
        if (this.rangeBounds) {
          rows = rows.slice(this.rangeBounds.from, this.rangeBounds.to + 1);
        }
        const cloned = rows.map((r) => ({ ...r }));
        if (this.wantSingle === 'maybeSingle') {
          return { data: cloned[0] ?? null, error: null };
        }
        if (this.wantSingle === 'single') {
          if (cloned.length !== 1) return { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
          return { data: cloned[0], error: null };
        }
        return { data: cloned, error: null };
      }

      if (this.op === 'insert' || this.op === 'upsert') {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload];
        db.insertCalls.push({ table: this.table, count: items.length });
        const inserted: any[] = [];

        for (const item of items) {
          const row = { ...item };

          if (this.table === 'profiles') {
            const idErr = validateUuid(row.id, 'id');
            if (idErr) return { data: null, error: idErr };
            if (row.id !== authUid) {
              return { data: null, error: { message: 'RLS violation on profiles', code: '42501' } };
            }
            const existingIdx = db.profiles.findIndex((p) => p.id === row.id);
            if (existingIdx !== -1) {
              if (this.op === 'insert') {
                return { data: null, error: { message: 'duplicate key value', code: '23505' } };
              }
              db.profiles[existingIdx] = { ...db.profiles[existingIdx], ...row };
              inserted.push({ ...db.profiles[existingIdx] });
            } else {
              const created = {
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                display_name: null,
                avatar_url: null,
                ...row,
              };
              db.profiles.push(created);
              inserted.push({ ...created });
            }
          } else if (this.table === 'habits') {
            const idErr = validateUuid(row.id, 'id');
            if (idErr) return { data: null, error: idErr };
            const uidErr = validateUuid(row.user_id, 'user_id');
            if (uidErr) return { data: null, error: uidErr };
            if (row.user_id !== authUid) {
              return { data: null, error: { message: 'RLS violation on habits', code: '42501' } };
            }
            const existingIdx = db.habits.findIndex((h) => h.id === row.id);
            if (existingIdx !== -1) {
              if (this.op === 'insert') {
                return { data: null, error: { message: 'duplicate key value', code: '23505' } };
              }
              db.habits[existingIdx] = { ...db.habits[existingIdx], ...row };
              inserted.push({ ...db.habits[existingIdx] });
            } else {
              const created = {
                icon: 'star',
                category: 'General',
                color: '#7C3AED',
                weeklyGoalDays: 7,
                archived: false,
                reminderTime: null,
                ...row,
              };
              db.habits.push(created);
              inserted.push({ ...created });
            }
          } else if (this.table === 'entries') {
            const hidErr = validateUuid(row.habitId, 'habitId');
            if (hidErr) return { data: null, error: hidErr };
            const uidErr = validateUuid(row.user_id, 'user_id');
            if (uidErr) return { data: null, error: uidErr };
            if (row.user_id !== authUid) {
              return { data: null, error: { message: 'RLS violation on entries', code: '42501' } };
            }
            // Foreign table RLS + FK check
            const parentHabit = db.habits.find(
              (h) => h.id === row.habitId && h.user_id === authUid
            );
            if (!parentHabit) {
              return {
                data: null,
                error: {
                  message: 'insert or update on table "entries" violates foreign key constraint / RLS',
                  code: '23503',
                },
              };
            }
            const existingIdx = db.entries.findIndex(
              (e) => e.user_id === row.user_id && e.habitId === row.habitId && e.date === row.date
            );
            if (existingIdx !== -1) {
              if (this.op === 'insert' || this.upsertOpts?.onConflict !== 'user_id,habitId,date') {
                return {
                  data: null,
                  error: { message: 'duplicate key value violates unique constraint', code: '23505' },
                };
              }
              db.entries[existingIdx] = { ...db.entries[existingIdx], ...row };
              inserted.push({ ...db.entries[existingIdx] });
            } else {
              const created = {
                id: nextEntryId++,
                completed: false,
                mood: null,
                ...row,
              };
              db.entries.push(created);
              inserted.push({ ...created });
            }
          }
        }

        if (this.wantSingle === 'single') {
          return { data: inserted[0] ?? null, error: null };
        }
        return { data: inserted, error: null };
      }

      if (this.op === 'update') {
        const updated: any[] = [];
        for (let i = 0; i < db[this.table].length; i++) {
          const row = db[this.table][i];
          const rlsOwner = this.table === 'profiles' ? row.id : row.user_id;
          if (rlsOwner === authUid && this.matchesFilters(row)) {
            db[this.table][i] = { ...row, ...this.payload };
            updated.push({ ...db[this.table][i] });
          }
        }
        if (this.wantSingle === 'single') {
          if (updated.length !== 1) return { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
          return { data: updated[0], error: null };
        }
        return { data: updated, error: null };
      }

      if (this.op === 'delete') {
        const kept: any[] = [];
        const removed: any[] = [];
        for (const row of db[this.table]) {
          const rlsOwner = this.table === 'profiles' ? row.id : row.user_id;
          if (rlsOwner === authUid && this.matchesFilters(row)) {
            removed.push(row);
          } else {
            kept.push(row);
          }
        }
        db[this.table] = kept;
        if (this.table === 'habits' && removed.length > 0) {
          const removedIds = new Set(removed.map((h) => h.id));
          db.entries = db.entries.filter((e) => !removedIds.has(e.habitId));
        }
        return { data: removed, error: null };
      }

      return { data: null, error: null };
    }
  }

  return {
    db,
    installOn(supabase: any) {
      supabase.from = (table: 'profiles' | 'habits' | 'entries') => new QueryBuilder(table);
      supabase.auth.signOut = async () => {
        db.currentUserId = null;
        return { error: null };
      };
    },
  };
}
