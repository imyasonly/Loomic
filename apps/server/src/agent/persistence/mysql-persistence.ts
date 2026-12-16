import type mysql from "mysql2/promise";
import {
  BaseCheckpointSaver,
  BaseStore,
  type ChannelVersions,
  type Checkpoint,
  type CheckpointListOptions,
  type CheckpointMetadata,
  type CheckpointTuple,
  type Item,
  type Operation,
  type OperationResults,
  type PendingWrite,
} from "@langchain/langgraph-checkpoint";
import type { RunnableConfig } from "@langchain/core/runnables";

/**
 * MySQL 8.0-backed LangGraph CheckpointSaver (replaces PostgresSaver).
 */
export class MySqlCheckpointSaver extends BaseCheckpointSaver {
  constructor(private readonly pool: mysql.Pool) {
    super();
  }

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const threadId = config.configurable?.thread_id as string | undefined;
    if (!threadId) return undefined;
    const checkpointNs = (config.configurable?.checkpoint_ns as string) ?? "";
    const checkpointId = config.configurable?.checkpoint_id as string | undefined;

    const sql = checkpointId
      ? `SELECT * FROM \`agent_checkpoints\` WHERE \`thread_id\` = ? AND \`checkpoint_ns\` = ? AND \`checkpoint_id\` = ? LIMIT 1`
      : `SELECT * FROM \`agent_checkpoints\` WHERE \`thread_id\` = ? AND \`checkpoint_ns\` = ? ORDER BY \`created_at\` DESC, \`checkpoint_id\` DESC LIMIT 1`;
    const args = checkpointId
      ? [threadId, checkpointNs, checkpointId]
      : [threadId, checkpointNs];

    const [rows] = (await this.pool.query(sql, args)) as [
      Array<Record<string, unknown>>,
      unknown,
    ];
    const row = rows[0];
    if (!row) return undefined;

    const cpType = String(row.checkpoint_type ?? "json");
    const cpBytes = Buffer.isBuffer(row.checkpoint_data)
      ? row.checkpoint_data
      : Buffer.from(String(row.checkpoint_data));
    const metaBytes = Buffer.isBuffer(row.metadata_data)
      ? row.metadata_data
      : Buffer.from(String(row.metadata_data));

    const checkpoint = (await this.serde.loadsTyped(cpType, cpBytes)) as Checkpoint;
    const metadata = (await this.serde.loadsTyped(cpType, metaBytes)) as CheckpointMetadata;

    const cpId = String(row.checkpoint_id);
    const [writeRows] = (await this.pool.query(
      `SELECT \`task_id\`, \`channel\`, \`write_type\`, \`write_value\` FROM \`agent_checkpoint_writes\`
       WHERE \`thread_id\` = ? AND \`checkpoint_ns\` = ? AND \`checkpoint_id\` = ? ORDER BY \`idx\` ASC`,
      [threadId, checkpointNs, cpId],
    )) as [Array<Record<string, unknown>>, unknown];

    const pendingWrites: [string, string, unknown][] = [];
    for (const w of writeRows) {
      const wBytes = Buffer.isBuffer(w.write_value)
        ? w.write_value
        : Buffer.from(String(w.write_value));
      const val = await this.serde.loadsTyped(String(w.write_type ?? "json"), wBytes);
      pendingWrites.push([String(w.task_id), String(w.channel), val]);
    }

    const parentId = row.parent_checkpoint_id ? String(row.parent_checkpoint_id) : undefined;
    return {
      config: {
        configurable: {
          thread_id: threadId,
          checkpoint_ns: checkpointNs,
          checkpoint_id: cpId,
        },
      },
      checkpoint,
      metadata,
      ...(parentId
        ? {
            parentConfig: {
              configurable: {
                thread_id: threadId,
                checkpoint_ns: checkpointNs,
                checkpoint_id: parentId,
              },
            },
          }
        : {}),
      pendingWrites,
    };
  }

  async *list(
    config: RunnableConfig,
    options?: CheckpointListOptions,
  ): AsyncGenerator<CheckpointTuple> {
    const threadId = config.configurable?.thread_id as string | undefined;
    if (!threadId) return;
    const checkpointNs = (config.configurable?.checkpoint_ns as string) ?? "";
    const limit = options?.limit ?? 20;

    const [rows] = (await this.pool.query(
      `SELECT \`checkpoint_id\` FROM \`agent_checkpoints\`
       WHERE \`thread_id\` = ? AND \`checkpoint_ns\` = ?
       ORDER BY \`created_at\` DESC LIMIT ?`,
      [threadId, checkpointNs, limit],
    )) as [Array<{ checkpoint_id: string }>, unknown];

    for (const r of rows) {
      const tuple = await this.getTuple({
        configurable: {
          thread_id: threadId,
          checkpoint_ns: checkpointNs,
          checkpoint_id: r.checkpoint_id,
        },
      });
      if (tuple) yield tuple;
    }
  }

  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata,
    _newVersions?: ChannelVersions,
  ): Promise<RunnableConfig> {
    const threadId = String(config.configurable?.thread_id ?? "");
    const checkpointNs = String(config.configurable?.checkpoint_ns ?? "");
    const parentId = config.configurable?.checkpoint_id
      ? String(config.configurable.checkpoint_id)
      : null;

    const [cpType, cpBytes] = await this.serde.dumpsTyped(checkpoint);
    const [, metaBytes] = await this.serde.dumpsTyped(metadata);

    await this.pool.query(
      `INSERT INTO \`agent_checkpoints\`
       (\`thread_id\`, \`checkpoint_ns\`, \`checkpoint_id\`, \`parent_checkpoint_id\`, \`checkpoint_type\`, \`checkpoint_data\`, \`metadata_data\`)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         \`checkpoint_type\` = VALUES(\`checkpoint_type\`),
         \`checkpoint_data\` = VALUES(\`checkpoint_data\`),
         \`metadata_data\` = VALUES(\`metadata_data\`)`,
      [
        threadId,
        checkpointNs,
        checkpoint.id,
        parentId,
        cpType,
        Buffer.from(cpBytes),
        Buffer.from(metaBytes),
      ],
    );

    return {
      configurable: {
        thread_id: threadId,
        checkpoint_ns: checkpointNs,
        checkpoint_id: checkpoint.id,
      },
    };
  }

  async putWrites(
    config: RunnableConfig,
    writes: PendingWrite[],
    taskId: string,
  ): Promise<void> {
    const threadId = String(config.configurable?.thread_id ?? "");
    const checkpointNs = String(config.configurable?.checkpoint_ns ?? "");
    const checkpointId = String(config.configurable?.checkpoint_id ?? "");
    if (!threadId || !checkpointId) return;

    for (let idx = 0; idx < writes.length; idx++) {
      const [channel, value] = writes[idx]!;
      const [wType, wBytes] = await this.serde.dumpsTyped(value);
      await this.pool.query(
        `INSERT INTO \`agent_checkpoint_writes\`
         (\`thread_id\`, \`checkpoint_ns\`, \`checkpoint_id\`, \`task_id\`, \`idx\`, \`channel\`, \`write_type\`, \`write_value\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           \`channel\` = VALUES(\`channel\`),
           \`write_type\` = VALUES(\`write_type\`),
           \`write_value\` = VALUES(\`write_value\`)`,
        [
          threadId,
          checkpointNs,
          checkpointId,
          taskId,
          idx,
          String(channel),
          wType,
          Buffer.from(wBytes),
        ],
      );
    }
  }

  async deleteThread(threadId: string): Promise<void> {
    await this.pool.query(
      `DELETE FROM \`agent_checkpoint_writes\` WHERE \`thread_id\` = ?`,
      [threadId],
    );
    await this.pool.query(
      `DELETE FROM \`agent_checkpoints\` WHERE \`thread_id\` = ?`,
      [threadId],
    );
  }
}

/**
 * MySQL 8.0-backed LangGraph Store (replaces PostgresStore).
 */
export class MySqlStore extends BaseStore {
  constructor(private readonly pool: mysql.Pool) {
    super();
  }

  async batch<Op extends Operation[]>(operations: Op): Promise<OperationResults<Op>> {
    const results: unknown[] = [];

    for (const op of operations) {
      if ("key" in op && "namespace" in op && !("value" in op)) {
        // GetOperation
        const ns = op.namespace.join("/");
        const [rows] = (await this.pool.query(
          `SELECT \`value\`, \`created_at\`, \`updated_at\` FROM \`agent_store_items\` WHERE \`namespace\` = ? AND \`item_key\` = ? LIMIT 1`,
          [ns, op.key],
        )) as [Array<Record<string, unknown>>, unknown];
        const row = rows[0];
        if (!row) {
          results.push(null);
        } else {
          const val = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
          const item: Item = {
            value: val as Record<string, unknown>,
            key: op.key,
            namespace: op.namespace,
            createdAt: new Date(String(row.created_at)),
            updatedAt: new Date(String(row.updated_at)),
          };
          results.push(item);
        }
      } else if ("key" in op && "namespace" in op && "value" in op) {
        // PutOperation
        const ns = op.namespace.join("/");
        if (op.value === null) {
          await this.pool.query(
            `DELETE FROM \`agent_store_items\` WHERE \`namespace\` = ? AND \`item_key\` = ?`,
            [ns, op.key],
          );
        } else {
          await this.pool.query(
            `INSERT INTO \`agent_store_items\` (\`namespace\`, \`item_key\`, \`value\`)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`), \`updated_at\` = CURRENT_TIMESTAMP(3)`,
            [ns, op.key, JSON.stringify(op.value)],
          );
        }
        results.push(undefined);
      } else if ("namespacePrefix" in op) {
        // SearchOperation
        const prefix = op.namespacePrefix.join("/");
        const limit = op.limit ?? 20;
        const offset = op.offset ?? 0;
        const [rows] = (await this.pool.query(
          `SELECT \`namespace\`, \`item_key\`, \`value\`, \`created_at\`, \`updated_at\`
           FROM \`agent_store_items\`
           WHERE \`namespace\` = ? OR \`namespace\` LIKE ?
           ORDER BY \`updated_at\` DESC LIMIT ? OFFSET ?`,
          [prefix, `${prefix}/%`, limit, offset],
        )) as [Array<Record<string, unknown>>, unknown];

        results.push(
          rows.map((row) => ({
            value: (typeof row.value === "string" ? JSON.parse(row.value) : row.value) as Record<
              string,
              unknown
            >,
            key: String(row.item_key),
            namespace: String(row.namespace).split("/").filter(Boolean),
            createdAt: new Date(String(row.created_at)),
            updatedAt: new Date(String(row.updated_at)),
            score: undefined,
          })),
        );
      } else {
        // ListNamespacesOperation
        const [rows] = (await this.pool.query(
          `SELECT DISTINCT \`namespace\` FROM \`agent_store_items\` LIMIT 100`,
        )) as [Array<{ namespace: string }>, unknown];
        results.push(rows.map((r) => r.namespace.split("/").filter(Boolean)));
      }
    }

    return results as OperationResults<Op>;
  }

  start(): void {}
  stop(): void {}
}
