// ============================================
// An in-memory stand-in for Supabase, for tests only
// ============================================
// Enough of the query builder to run the real server actions end to end
// without a database: filters, single/maybeSingle, insert/update/upsert/
// delete, and the unique keys the actions lean on. It does not model RLS or
// the audit trigger, which live in Postgres; it records the headers each
// write was tagged with, which is what that trigger logs.

type Row = Record<string, unknown>;
export type Result = { data: unknown; error: { message: string; code?: string } | null };

const UNIQUE: Record<string, string[]> = {
  vo_draft_secrets: ["draft_id", "step_index", "team_id"],
  vo_lineups: ["draft_id", "team_id"],
  vo_admin_duties: ["duty"],
};

export interface LoggedWrite {
  table: string;
  op: string;
  actor: string;
  action: string;
  request: string;
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  writes: LoggedWrite[] = [];
  /** Who the session cookie belongs to. */
  userId: string | null = null;
  /** Database function calls, and what the next one returns. */
  rpcs: { fn: string; args: Row; headers: Record<string, string> }[] = [];
  rpcResult: unknown = null;
  private nextId = 1;

  rows<T = Row>(table: string): T[] {
    return (this.tables[table] ??= []) as T[];
  }

  client(headers: Record<string, string> = {}) {
    return {
      from: (table: string) => new Query(this, table, headers),
      rpc: async (fn: string, args: Row = {}) => {
        this.rpcs.push({ fn, args, headers });
        return { data: this.rpcResult, error: null };
      },
      auth: { getUser: async () => ({ data: { user: this.userId ? { id: this.userId } : null } }) },
    };
  }

  id(): string {
    return `id-${this.nextId++}`;
  }
}

class Query implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row[] = [];
  private one: "no" | "single" | "maybe" = "no";
  private max = Infinity;
  private sort: { column: string; sign: number } | null = null;

  constructor(
    private db: FakeDb,
    private table: string,
    private headers: Record<string, string>
  ) {}

  select(columns?: string) {
    void columns;
    return this;
  }
  insert(rows: Row | Row[]) {
    return this.write("insert", rows);
  }
  update(patch: Row) {
    return this.write("update", patch);
  }
  upsert(rows: Row | Row[], options?: unknown) {
    void options;
    return this.write("upsert", rows);
  }
  delete() {
    return this.write("delete", []);
  }
  eq(column: string, value: unknown) {
    this.filters.push((r) => r[column] === value);
    return this;
  }
  is(column: string, value: null) {
    this.filters.push((r) => (r[column] ?? null) === value);
    return this;
  }
  not(column: string, op: "is", value: null) {
    this.filters.push((r) => (r[column] ?? null) !== value);
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[column]));
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.sort ??= { column, sign: options?.ascending === false ? -1 : 1 };
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  then<A = Result, B = never>(
    ok?: ((value: Result) => A | PromiseLike<A>) | null,
    fail?: ((reason: unknown) => B | PromiseLike<B>) | null
  ): Promise<A | B> {
    // Run a tick later, so two actions started together really interleave.
    return Promise.resolve().then(() => this.run()).then(ok, fail);
  }

  private write(op: "insert" | "update" | "upsert" | "delete", rows: Row | Row[]) {
    this.op = op;
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  private run(): Result {
    const all = this.db.rows(this.table);
    const matching = all.filter((r) => this.filters.every((f) => f(r)));
    let out = matching;

    if (this.op === "insert" || this.op === "upsert") {
      const key = UNIQUE[this.table];
      out = [];
      for (const p of structuredClone(this.payload)) {
        const twin = all.find((r) => (key ? key.every((k) => r[k] === p[k]) : p.id !== undefined && r.id === p.id));
        if (twin && this.op === "insert") return { data: null, error: { message: "duplicate key", code: "23505" } };
        const row = twin ? Object.assign(twin, p) : { id: this.db.id(), ...(this.table === "vo_spins" && { status: "active" }), ...p };
        if (!twin) all.push(row);
        out.push(row);
      }
    } else if (this.op === "update") {
      for (const r of matching) Object.assign(r, structuredClone(this.payload[0]));
    } else if (this.op === "delete") {
      this.db.tables[this.table] = all.filter((r) => !matching.includes(r));
    }

    if (this.op !== "select" && out.length) {
      this.db.writes.push({
        table: this.table,
        op: this.op,
        actor: this.headers["x-vo-actor"] ?? "",
        action: this.headers["x-vo-action"] ?? "",
        request: this.headers["x-vo-request"] ?? "",
      });
    }

    if (this.sort) {
      const { column, sign } = this.sort;
      out = [...out].sort((a, b) => sign * (Number(a[column] ?? 0) - Number(b[column] ?? 0)));
    }
    const data = structuredClone(out.slice(0, this.max));
    if (this.one === "no") return { data, error: null };
    if (!data.length && this.one === "single") return { data: null, error: { message: "no rows" } };
    return { data: data[0] ?? null, error: null };
  }
}
