// 以 Node 內建的 node:sqlite（記憶體資料庫）模擬 Cloudflare D1，供整合測試使用。
// 只實作 drizzle-orm/d1 與本專案會用到的 D1 API：prepare/bind/all/raw/first/run、batch、exec。
// 依檔名順序套用 migrations/ 底下全部的 SQL，和 wrangler d1 migrations apply 一致。
const migrationSql = Object.entries(import.meta.glob<string>('../../migrations/*.sql', { query: '?raw', import: 'default', eager: true }))
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, sql]) => sql)
  .join('\n');

type SqlValue = null | number | bigint | string | Uint8Array;

interface StatementSync {
  all(...params: SqlValue[]): Record<string, unknown>[];
  run(...params: SqlValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  setReturnArrays(enabled: boolean): void;
}

export interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): StatementSync;
  close(): void;
}

interface NodeProcess {
  getBuiltinModule(id: 'node:sqlite'): { DatabaseSync: new (path: string) => SqliteDb };
}

/** vite 解析不了 node:sqlite，所以透過 process.getBuiltinModule 載入。 */
function openSqlite(): SqliteDb {
  const proc = (globalThis as unknown as { process: NodeProcess }).process;
  const { DatabaseSync } = proc.getBuiltinModule('node:sqlite');
  return new DatabaseSync(':memory:');
}

function toSql(v: unknown): SqlValue {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string' || v instanceof Uint8Array) return v;
  return String(v);
}

const plain = (row: Record<string, unknown>) => ({ ...row });

export class FakeD1Statement {
  constructor(
    private readonly db: SqliteDb,
    readonly sql: string,
    readonly params: SqlValue[] = [],
  ) {}

  bind(...values: unknown[]): FakeD1Statement {
    return new FakeD1Statement(this.db, this.sql, values.map(toSql));
  }

  rows(): Record<string, unknown>[] {
    return this.db.prepare(this.sql).all(...this.params).map(plain);
  }

  async all() {
    return { success: true, results: this.rows(), meta: { changes: 0 } };
  }

  async raw(): Promise<unknown[][]> {
    const st = this.db.prepare(this.sql);
    st.setReturnArrays(true);
    return st.all(...this.params) as unknown as unknown[][];
  }

  async first(col?: string) {
    const row = this.rows()[0];
    if (!row) return null;
    return col ? (row[col] ?? null) : row;
  }

  async run() {
    const r = this.db.prepare(this.sql).run(...this.params);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

export class FakeD1 {
  readonly sqlite: SqliteDb;

  constructor() {
    this.sqlite = openSqlite();
    this.sqlite.exec(migrationSql);
  }

  prepare(sql: string): FakeD1Statement {
    return new FakeD1Statement(this.sqlite, sql);
  }

  /** D1 的 batch 是交易：任一語句失敗就全部回滾。 */
  async batch(stmts: FakeD1Statement[]) {
    this.sqlite.exec('BEGIN');
    try {
      const out = stmts.map((s) => ({ success: true, results: s.rows(), meta: {} }));
      this.sqlite.exec('COMMIT');
      return out;
    } catch (e) {
      this.sqlite.exec('ROLLBACK');
      throw e;
    }
  }

  async exec(sql: string) {
    this.sqlite.exec(sql);
    return { count: 1, duration: 0 };
  }

  /** 測試用：直接查詢資料表。 */
  query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] {
    return this.sqlite.prepare(sql).all(...params.map(toSql)).map(plain) as T[];
  }

  /** 測試用：直接執行寫入。 */
  execute(sql: string, ...params: unknown[]): void {
    this.sqlite.prepare(sql).run(...params.map(toSql));
  }
}
