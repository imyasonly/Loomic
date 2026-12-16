import type { BaseCheckpointSaver, BaseStore } from "@langchain/langgraph-checkpoint";

import type { ServerEnv } from "../../config/env.js";
import { getMySqlPool } from "../../infra/mysql-pool.js";
import { MySqlCheckpointSaver, MySqlStore } from "./mysql-persistence.js";

export type AgentPersistence = {
  checkpointer: BaseCheckpointSaver;
  store: BaseStore;
};

export type AgentPersistenceService = {
  getPersistence(): Promise<AgentPersistence | null>;
};

export function createAgentPersistenceService(
  env: Pick<
    ServerEnv,
    "mysqlHost" | "mysqlPort" | "mysqlUser" | "mysqlPassword" | "mysqlDatabase"
  >,
): AgentPersistenceService {
  let pendingPersistence: Promise<AgentPersistence> | null = null;

  return {
    async getPersistence() {
      if (!env.mysqlHost || !env.mysqlUser || !env.mysqlDatabase) {
        return null;
      }

      if (!pendingPersistence) {
        const pool = getMySqlPool({
          host: env.mysqlHost,
          port: env.mysqlPort ?? 3306,
          user: env.mysqlUser,
          password: env.mysqlPassword ?? "",
          database: env.mysqlDatabase,
        });
        pendingPersistence = Promise.resolve({
          checkpointer: new MySqlCheckpointSaver(pool),
          store: new MySqlStore(pool),
        });
      }

      return pendingPersistence;
    },
  };
}
