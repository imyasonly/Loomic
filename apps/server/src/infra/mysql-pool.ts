import mysql from "mysql2/promise";

export type MySqlConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit?: number;
};

let sharedPool: mysql.Pool | null = null;
let sharedKey = "";

export function getMySqlPool(config: MySqlConfig): mysql.Pool {
  const key = `${config.host}:${config.port}/${config.database}@${config.user}`;
  if (sharedPool && sharedKey === key) {
    return sharedPool;
  }
  sharedPool = mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: config.connectionLimit ?? 10,
    queueLimit: 0,
    timezone: "Z",
    dateStrings: false,
    charset: "utf8mb4",
  });
  sharedKey = key;
  return sharedPool;
}

export async function closeMySqlPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end();
    sharedPool = null;
    sharedKey = "";
  }
}
