import { randomUUID } from "node:crypto";
import type { Database } from "@loomic/shared";
import type mysql from "mysql2/promise";

import { executeMySqlRpc } from "./mysql-rpcs.js";
import type { StorageAdapter } from "./r2-storage.js";

// Tables whose primary key is a UUID column named `id` that should be
// auto-generated on INSERT when omitted (matching Postgres `DEFAULT gen_random_uuid()`).
const AUTO_UUID_ID_TABLES = new Set([
  "users",
  "workspaces",
  "brand_kits",
  "brand_kit_assets",
  "brand_kit_templates",
  "projects",
  "canvases",
  "asset_objects",
  "chat_sessions",
  "chat_messages",
  "agent_runs",
  "background_jobs",
  "subscriptions",
  "credit_balances",
  "credit_transactions",
  "daily_credit_claims",
  "payment_events",
  "skills",
  "workspace_skills",
  "skill_files",
  "home_example_examples",
  "admin_audit_logs",
  "provider_credentials",
  "promo_code_redemptions",
  "alipay_orders",
]);

const BOOLEAN_COLUMNS = new Set([
  "is_default",
  "is_primary",
  "is_active",
  "is_featured",
  "enabled",
  "processed",
]);

const JSON_COLUMNS = new Set([
  "content",
  "content_blocks",
  "tool_activities",
  "payload",
  "result",
  "metadata",
  "assets",
  "config",
  "extra_config",
  "image_urls",
  "input_mentions",
  "custom_permissions",
  "before_state",
  "after_state",
  "value",
  "raw_notify",
  "user_metadata",
]);

// Known belongs-to relations used by a handful of nested PostgREST select() calls.
const RELATIONS: Record<
  string,
  Record<string, { targetTable: string; foreignKey: string; targetKey: string }>
> = {
  canvases: {
    project: { targetTable: "projects", foreignKey: "project_id", targetKey: "id" },
    projects: { targetTable: "projects", foreignKey: "project_id", targetKey: "id" },
  },
  workspace_skills: {
    skills: { targetTable: "skills", foreignKey: "skill_id", targetKey: "id" },
  },
};

function quoteId(name: string): string {
  const safe = name.replace(/[^a-zA-Z0-9_]/g, "");
  return `\`${safe}\``;
}

function serializeValue(col: string, val: unknown): unknown {
  if (val === undefined) return null;
  if (val === null) return null;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (val instanceof Date) return val;
  if (
    typeof val === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val) &&
    !JSON_COLUMNS.has(col)
  ) {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (JSON_COLUMNS.has(col) || typeof val === "object") {
    return JSON.stringify(val);
  }
  return val;
}

function hydrateRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined) {
      out[k] = null;
    } else if (v instanceof Date) {
      out[k] = v.toISOString();
    } else if (BOOLEAN_COLUMNS.has(k) && (v === 0 || v === 1 || typeof v === "number")) {
      out[k] = Boolean(v);
    } else if (JSON_COLUMNS.has(k) && typeof v === "string") {
      try {
        out[k] = JSON.parse(v);
      } catch {
        out[k] = v;
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

type FilterClause = {
  sql: string;
  values: unknown[];
};

type ParsedRelation = {
  alias: string;
  targetTable: string;
  foreignKey: string;
  targetKey: string;
  columns: string[];
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryError = { message: string; code?: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryResult<T = any> =
  | { data: T; error: null; count?: number | null }
  | { data: null; error: QueryError; count?: number | null };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
class MySqlTableQueryBuilder<Row = any, Out = Row[]> implements PromiseLike<QueryResult<Out>> {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectColsRaw = "*";
  private selectCountMode: "exact" | null = null;
  private selectHead = false;
  private wantReturning = false;
  private payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  private upsertIgnoreDuplicates = false;
  private filters: FilterClause[] = [];
  private orderBy: Array<{ col: string; asc: boolean }> = [];
  private limitNum: number | null = null;
  private offsetNum: number | null = null;
  private singleMode: "none" | "single" | "maybeSingle" = "none";

  constructor(
    private readonly pool: mysql.Pool,
    private readonly table: string,
  ) {}

  select(columns = "*", options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    if (this.op === "select") {
      this.selectColsRaw = columns;
    } else {
      this.wantReturning = true;
      this.selectColsRaw = columns;
    }
    if (options?.count === "exact") this.selectCountMode = "exact";
    if (options?.head) this.selectHead = true;
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.op = "update";
    this.payload = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Record<string, unknown>[],
    options?: { onConflict?: string; ignoreDuplicates?: boolean },
  ) {
    this.op = "upsert";
    this.payload = values;
    this.upsertIgnoreDuplicates = Boolean(options?.ignoreDuplicates);
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ sql: `${quoteId(col)} = ?`, values: [serializeValue(col, val)] });
    return this;
  }

  neq(col: string, val: unknown) {
    this.filters.push({ sql: `${quoteId(col)} <> ?`, values: [serializeValue(col, val)] });
    return this;
  }

  gt(col: string, val: unknown) {
    this.filters.push({ sql: `${quoteId(col)} > ?`, values: [serializeValue(col, val)] });
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push({ sql: `${quoteId(col)} >= ?`, values: [serializeValue(col, val)] });
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push({ sql: `${quoteId(col)} < ?`, values: [serializeValue(col, val)] });
    return this;
  }

  lte(col: string, val: unknown) {
    this.filters.push({ sql: `${quoteId(col)} <= ?`, values: [serializeValue(col, val)] });
    return this;
  }

  like(col: string, pattern: string) {
    this.filters.push({ sql: `${quoteId(col)} LIKE ?`, values: [pattern] });
    return this;
  }

  ilike(col: string, pattern: string) {
    this.filters.push({
      sql: `LOWER(${quoteId(col)}) LIKE LOWER(?)`,
      values: [pattern],
    });
    return this;
  }

  is(col: string, val: null | boolean) {
    if (val === null) {
      this.filters.push({ sql: `${quoteId(col)} IS NULL`, values: [] });
    } else {
      this.filters.push({ sql: `${quoteId(col)} = ?`, values: [val ? 1 : 0] });
    }
    return this;
  }

  not(col: string, operator: string, val: unknown) {
    if (operator === "is" && val === null) {
      this.filters.push({ sql: `${quoteId(col)} IS NOT NULL`, values: [] });
    } else if (operator === "eq") {
      this.filters.push({ sql: `${quoteId(col)} <> ?`, values: [serializeValue(col, val)] });
    } else if (operator === "in" && Array.isArray(val) && val.length > 0) {
      const ph = val.map(() => "?").join(", ");
      this.filters.push({ sql: `${quoteId(col)} NOT IN (${ph})`, values: val });
    }
    return this;
  }

  in(col: string, vals: unknown[]) {
    if (!vals || vals.length === 0) {
      this.filters.push({ sql: "1 = 0", values: [] });
    } else {
      const ph = vals.map(() => "?").join(", ");
      this.filters.push({
        sql: `${quoteId(col)} IN (${ph})`,
        values: vals.map((v) => serializeValue(col, v)),
      });
    }
    return this;
  }

  /**
   * Parses PostgREST `.or(...)` syntax such as:
   * - "email.ilike.%foo%,display_name.ilike.%foo%"
   * - "source.in.(system,community),created_by.eq.uuid"
   */
  or(expr: string) {
    const parts: string[] = [];
    let current = "";
    let depth = 0;
    for (const ch of expr) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        parts.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());

    const subSql: string[] = [];
    const values: unknown[] = [];

    for (const part of parts) {
      const firstDot = part.indexOf(".");
      if (firstDot <= 0) continue;
      const col = part.slice(0, firstDot);
      const rest = part.slice(firstDot + 1);
      const secondDot = rest.indexOf(".");
      if (secondDot <= 0) continue;
      const op = rest.slice(0, secondDot);
      const rawVal = rest.slice(secondDot + 1);

      if (op === "eq") {
        subSql.push(`${quoteId(col)} = ?`);
        values.push(rawVal);
      } else if (op === "neq") {
        subSql.push(`${quoteId(col)} <> ?`);
        values.push(rawVal);
      } else if (op === "ilike" || op === "like") {
        subSql.push(`LOWER(${quoteId(col)}) LIKE LOWER(?)`);
        values.push(rawVal);
      } else if (op === "is" && rawVal === "null") {
        subSql.push(`${quoteId(col)} IS NULL`);
      } else if (op === "in") {
        const inner = rawVal.replace(/^\(/, "").replace(/\)$/, "");
        const items = inner
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (items.length > 0) {
          subSql.push(`${quoteId(col)} IN (${items.map(() => "?").join(", ")})`);
          values.push(...items);
        }
      }
    }

    if (subSql.length > 0) {
      this.filters.push({ sql: `(${subSql.join(" OR ")})`, values });
    }
    return this;
  }

  order(col: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orderBy.push({ col, asc: options?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitNum = n;
    return this;
  }

  range(from: number, to: number) {
    this.offsetNum = Math.max(0, from);
    this.limitNum = Math.max(0, to - from + 1);
    return this;
  }

  single(): MySqlTableQueryBuilder<Row, Row> {
    this.singleMode = "single";
    return this as unknown as MySqlTableQueryBuilder<Row, Row>;
  }

  maybeSingle(): MySqlTableQueryBuilder<Row, Row | null> {
    this.singleMode = "maybeSingle";
    return this as unknown as MySqlTableQueryBuilder<Row, Row | null>;
  }

  then<TResult1 = QueryResult<Out>, TResult2 = never>(
    onfulfilled?:
      | ((value: QueryResult<Out>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return (this.execute() as Promise<QueryResult<Out>>).then(
      onfulfilled,
      onrejected,
    );
  }

  private buildWhere(): { sql: string; values: unknown[] } {
    if (this.filters.length === 0) return { sql: "", values: [] };
    return {
      sql: ` WHERE ${this.filters.map((f) => f.sql).join(" AND ")}`,
      values: this.filters.flatMap((f) => f.values),
    };
  }

  private parseSelectCols(): { baseCols: string[]; relations: ParsedRelation[] } {
    const raw = this.selectColsRaw.trim();
    if (!raw || raw === "*") return { baseCols: ["*"], relations: [] };

    const tokens: string[] = [];
    let cur = "";
    let depth = 0;
    for (const ch of raw) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        tokens.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) tokens.push(cur.trim());

    const baseCols: string[] = [];
    const relations: ParsedRelation[] = [];
    const relMap = RELATIONS[this.table] ?? {};

    for (const tok of tokens) {
      const relMatch = tok.match(/^([a-zA-Z0-9_]+)(?::([a-zA-Z0-9_]+))?(?:!inner)?\((.*)\)$/);
      if (relMatch) {
        const alias = relMatch[1]!;
        const targetHint = relMatch[2] ?? alias;
        const rel = relMap[alias] ?? relMap[targetHint];
        if (rel) {
          const cols = relMatch[3]!
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          relations.push({ alias, ...rel, columns: cols.length > 0 ? cols : ["*"] });
          if (!baseCols.includes("*") && !baseCols.includes(rel.foreignKey)) {
            baseCols.push(rel.foreignKey);
          }
        }
      } else {
        baseCols.push(tok);
      }
    }

    return { baseCols: baseCols.length > 0 ? baseCols : ["*"], relations };
  }

  private async attachRelations(
    rows: Record<string, unknown>[],
    relations: ParsedRelation[],
  ): Promise<void> {
    if (rows.length === 0 || relations.length === 0) return;

    for (const rel of relations) {
      const fkIds = [
        ...new Set(
          rows
            .map((r) => r[rel.foreignKey])
            .filter((v): v is string => typeof v === "string" && v.length > 0),
        ),
      ];
      if (fkIds.length === 0) {
        for (const r of rows) r[rel.alias] = null;
        continue;
      }
      const colsSql =
        rel.columns.includes("*")
          ? "*"
          : [...new Set([rel.targetKey, ...rel.columns])].map(quoteId).join(", ");
      const ph = fkIds.map(() => "?").join(", ");
      const [relRows] = (await this.pool.query(
        `SELECT ${colsSql} FROM ${quoteId(rel.targetTable)} WHERE ${quoteId(rel.targetKey)} IN (${ph})`,
        fkIds,
      )) as [Record<string, unknown>[], unknown];

      const map = new Map<string, Record<string, unknown>>();
      for (const rr of relRows) {
        const hydrated = hydrateRow(rr);
        map.set(String(hydrated[rel.targetKey]), hydrated);
      }
      for (const r of rows) {
        const key = r[rel.foreignKey];
        r[rel.alias] = typeof key === "string" ? map.get(key) ?? null : null;
      }
    }
  }

  private finalizeRows(rows: Record<string, unknown>[], count: number | null): QueryResult {
    if (this.singleMode === "single") {
      if (rows.length === 0) {
        return {
          data: null,
          error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" },
          count,
        };
      }
      return { data: rows[0], error: null, count };
    }
    if (this.singleMode === "maybeSingle") {
      return { data: rows[0] ?? null, error: null, count };
    }
    return { data: rows, error: null, count };
  }

  private async execute(): Promise<QueryResult> {
    try {
      const tableSql = quoteId(this.table);
      const { sql: whereSql, values: whereVals } = this.buildWhere();

      if (this.op === "select") {
        let totalCount: number | null = null;
        if (this.selectCountMode === "exact") {
          const [cntRows] = (await this.pool.query(
            `SELECT COUNT(*) AS cnt FROM ${tableSql}${whereSql}`,
            whereVals,
          )) as [Array<{ cnt: number }>, unknown];
          totalCount = Number(cntRows[0]?.cnt ?? 0);
          if (this.selectHead) {
            return { data: null, error: null, count: totalCount };
          }
        }

        const { baseCols, relations } = this.parseSelectCols();
        const colsSql = baseCols.includes("*") ? "*" : baseCols.map(quoteId).join(", ");
        let sql = `SELECT ${colsSql} FROM ${tableSql}${whereSql}`;
        if (this.orderBy.length > 0) {
          sql += ` ORDER BY ${this.orderBy
            .map((o) => `${quoteId(o.col)} ${o.asc ? "ASC" : "DESC"}`)
            .join(", ")}`;
        }
        if (this.limitNum !== null) {
          sql += ` LIMIT ${Math.max(0, Math.floor(this.limitNum))}`;
          if (this.offsetNum !== null) {
            sql += ` OFFSET ${Math.max(0, Math.floor(this.offsetNum))}`;
          }
        }

        const [rawRows] = (await this.pool.query(sql, whereVals)) as [
          Record<string, unknown>[],
          unknown,
        ];
        const rows = rawRows.map(hydrateRow);
        await this.attachRelations(rows, relations);
        return this.finalizeRows(rows, totalCount);
      }

      if (this.op === "insert" || this.op === "upsert") {
        const items = Array.isArray(this.payload)
          ? this.payload
          : this.payload
            ? [this.payload]
            : [];
        if (items.length === 0) {
          return this.finalizeRows([], 0);
        }

        const normalizedItems = items.map((item) => {
          const copy = { ...item };
          if (AUTO_UUID_ID_TABLES.has(this.table) && !copy.id) {
            copy.id = randomUUID();
          }
          return copy;
        });

        const cols = [
          ...new Set(normalizedItems.flatMap((row) => Object.keys(row))),
        ];
        const colsSql = cols.map(quoteId).join(", ");
        const rowPlaceholder = `(${cols.map(() => "?").join(", ")})`;
        const allPlaceholders = normalizedItems.map(() => rowPlaceholder).join(", ");
        const values = normalizedItems.flatMap((row) =>
          cols.map((c) => serializeValue(c, row[c])),
        );

        let sql: string;
        if (this.op === "upsert") {
          if (this.upsertIgnoreDuplicates) {
            sql = `INSERT IGNORE INTO ${tableSql} (${colsSql}) VALUES ${allPlaceholders}`;
          } else {
            const updateCols = cols
              .filter((c) => c !== "id" && c !== "created_at")
              .map((c) => `${quoteId(c)} = VALUES(${quoteId(c)})`)
              .join(", ");
            sql = `INSERT INTO ${tableSql} (${colsSql}) VALUES ${allPlaceholders}${
              updateCols ? ` ON DUPLICATE KEY UPDATE ${updateCols}` : ""
            }`;
          }
        } else {
          sql = `INSERT INTO ${tableSql} (${colsSql}) VALUES ${allPlaceholders}`;
        }

        await this.pool.query(sql, values);

        if (!this.wantReturning) {
          return { data: null, error: null };
        }

        // Re-fetch inserted rows by `id` if present, otherwise return hydrated input
        const ids = normalizedItems
          .map((r) => r.id)
          .filter((v): v is string => typeof v === "string");
        if (ids.length > 0 && AUTO_UUID_ID_TABLES.has(this.table)) {
          const ph = ids.map(() => "?").join(", ");
          const [rawRows] = (await this.pool.query(
            `SELECT * FROM ${tableSql} WHERE \`id\` IN (${ph})`,
            ids,
          )) as [Record<string, unknown>[], unknown];
          return this.finalizeRows(rawRows.map(hydrateRow), null);
        }

        return this.finalizeRows(normalizedItems.map(hydrateRow), null);
      }

      if (this.op === "update") {
        const patch = (this.payload ?? {}) as Record<string, unknown>;
        const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
        if (entries.length === 0) {
          return this.finalizeRows([], null);
        }

        const setSql = entries.map(([k]) => `${quoteId(k)} = ?`).join(", ");
        const setVals = entries.map(([k, v]) => serializeValue(k, v));

        await this.pool.query(
          `UPDATE ${tableSql} SET ${setSql}${whereSql}`,
          [...setVals, ...whereVals],
        );

        if (!this.wantReturning) {
          return { data: null, error: null };
        }

        const [rawRows] = (await this.pool.query(
          `SELECT * FROM ${tableSql}${whereSql}`,
          whereVals,
        )) as [Record<string, unknown>[], unknown];
        return this.finalizeRows(rawRows.map(hydrateRow), null);
      }

      if (this.op === "delete") {
        let beforeRows: Record<string, unknown>[] = [];
        if (this.wantReturning) {
          const [raw] = (await this.pool.query(
            `SELECT * FROM ${tableSql}${whereSql}`,
            whereVals,
          )) as [Record<string, unknown>[], unknown];
          beforeRows = raw.map(hydrateRow);
        }
        await this.pool.query(`DELETE FROM ${tableSql}${whereSql}`, whereVals);
        return this.wantReturning
          ? this.finalizeRows(beforeRows, null)
          : { data: null, error: null };
      }

      return { data: null, error: null };
    } catch (err) {
      const e = err as { message?: string; code?: string; errno?: number };
      // Map MySQL duplicate key (ER_DUP_ENTRY 1062) to Postgres '23505' for existing error handlers!
      const pgCode = e?.errno === 1062 || e?.code === "ER_DUP_ENTRY" ? "23505" : e?.code;
      return {
        data: null,
        error: {
          message: e?.message ?? "MySQL query error",
          ...(pgCode ? { code: pgCode } : {}),
        },
      };
    }
  }
}

type KnownTableName = keyof Database["public"]["Tables"];
type TableRow<T extends KnownTableName> = Database["public"]["Tables"][T]["Row"] & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [rel: string]: any;
};

export type MySqlCompatClient = {
  from<T extends KnownTableName>(
    table: T,
  ): MySqlTableQueryBuilder<TableRow<T>, TableRow<T>[]>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from(table: string): MySqlTableQueryBuilder<any, any[]>;
  rpc(fnName: string, params?: Record<string, unknown>): ReturnType<typeof executeMySqlRpc>;
  storage: StorageAdapter;
};

export function createMySqlCompatClient(options: {
  pool: mysql.Pool;
  storage: StorageAdapter;
  actorUserId?: string | undefined;
}): MySqlCompatClient {
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    from(table: string): any {
      return new MySqlTableQueryBuilder(options.pool, table);
    },
    rpc(fnName: string, params?: Record<string, unknown>) {
      return executeMySqlRpc(options.pool, fnName, params ?? {}, options.actorUserId);
    },
    storage: options.storage,
  };
}
