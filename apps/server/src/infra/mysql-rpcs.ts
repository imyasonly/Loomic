import { randomUUID } from "node:crypto";
import type mysql from "mysql2/promise";

export type RpcResult<T = unknown> = {
  data: T | null;
  error: { message: string; code?: string } | null;
};

async function withTransaction<T>(
  pool: mysql.Pool,
  fn: (conn: mysql.PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function executeMySqlRpc(
  pool: mysql.Pool,
  fnName: string,
  params: Record<string, unknown> = {},
  actorUserId?: string,
): Promise<RpcResult> {
  try {
    switch (fnName) {
      case "bootstrap_viewer": {
        const userId = String(params.p_user_id);
        const email = String(params.p_email ?? "");
        const meta = (params.p_user_meta as Record<string, unknown>) ?? {};
        const displayName =
          (typeof meta.display_name === "string" && meta.display_name.trim()) ||
          (typeof meta.full_name === "string" && meta.full_name.trim()) ||
          email.split("@")[0] ||
          "Personal";

        const workspaceId = await withTransaction(pool, async (conn) => {
          // 1. Ensure profile exists
          await conn.execute(
            `INSERT IGNORE INTO \`profiles\` (\`id\`, \`email\`, \`display_name\`) VALUES (?, ?, ?)`,
            [userId, email, displayName],
          );

          // 2. Ensure personal workspace exists
          const [wsRows] = (await conn.execute(
            `SELECT \`id\` FROM \`workspaces\` WHERE \`owner_user_id\` = ? AND \`type\` = 'personal' ORDER BY \`created_at\` ASC LIMIT 1`,
            [userId],
          )) as [Array<{ id: string }>, unknown];

          let wsId = wsRows[0]?.id;
          if (!wsId) {
            wsId = randomUUID();
            await conn.execute(
              `INSERT INTO \`workspaces\` (\`id\`, \`type\`, \`name\`, \`owner_user_id\`) VALUES (?, 'personal', ?, ?)`,
              [wsId, `${displayName}'s Studio`, userId],
            );
          }

          // 3. Ensure workspace membership
          await conn.execute(
            `INSERT IGNORE INTO \`workspace_members\` (\`workspace_id\`, \`user_id\`, \`role\`) VALUES (?, ?, 'owner')`,
            [wsId, userId],
          );

          // 4. Ensure subscription & credit balance
          await conn.execute(
            `INSERT IGNORE INTO \`subscriptions\` (\`id\`, \`workspace_id\`, \`plan\`) VALUES (?, ?, 'free')`,
            [randomUUID(), wsId],
          );

          // Check default signup credits from system_settings
          const [settingRows] = (await conn.execute(
            `SELECT \`value\` FROM \`system_settings\` WHERE \`key\` = 'registration_policy' LIMIT 1`,
          )) as [Array<{ value: unknown }>, unknown];
          let signupCredits = 50;
          if (settingRows[0]?.value) {
            const val =
              typeof settingRows[0].value === "string"
                ? JSON.parse(settingRows[0].value)
                : settingRows[0].value;
            if (typeof val?.defaultSignupCredits === "number") {
              signupCredits = val.defaultSignupCredits;
            }
          }

          await conn.execute(
            `INSERT IGNORE INTO \`credit_balances\` (\`id\`, \`workspace_id\`, \`balance\`, \`version\`) VALUES (?, ?, ?, 0)`,
            [randomUUID(), wsId, signupCredits],
          );

          return wsId;
        });

        return { data: workspaceId, error: null };
      }

      case "create_project_with_canvas": {
        const workspaceId = String(params.p_workspace_id);
        const name = String(params.p_name);
        const slug = String(params.p_slug);
        const description = params.p_description ? String(params.p_description) : null;
        const canvasName = String(params.p_canvas_name ?? "Main Canvas");

        const result = await withTransaction(pool, async (conn) => {
          const projectId = randomUUID();
          const canvasId = randomUUID();
          const now = new Date();

          await conn.execute(
            `INSERT INTO \`projects\` (\`id\`, \`workspace_id\`, \`name\`, \`slug\`, \`description\`, \`created_by\`, \`created_at\`, \`updated_at\`)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [projectId, workspaceId, name, slug, description, actorUserId ?? null, now, now],
          );

          await conn.execute(
            `INSERT INTO \`canvases\` (\`id\`, \`project_id\`, \`name\`, \`is_primary\`, \`content\`, \`created_by\`, \`created_at\`, \`updated_at\`)
             VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
            [
              canvasId,
              projectId,
              canvasName,
              JSON.stringify({ elements: [], appState: {}, files: {} }),
              actorUserId ?? null,
              now,
              now,
            ],
          );

          const iso = now.toISOString();
          return {
            project: {
              id: projectId,
              workspace_id: workspaceId,
              name,
              slug,
              description,
              created_at: iso,
              updated_at: iso,
            },
            canvas: {
              id: canvasId,
              project_id: projectId,
              name: canvasName,
              is_primary: true,
              created_at: iso,
              updated_at: iso,
            },
          };
        });

        return { data: result, error: null };
      }

      case "deduct_credits": {
        const workspaceId = String(params.p_workspace_id);
        const userId = params.p_user_id ? String(params.p_user_id) : null;
        const amount = Number(params.p_amount);
        const jobId = params.p_job_id ? String(params.p_job_id) : null;
        const description = params.p_description ? String(params.p_description) : null;

        const txId = await withTransaction(pool, async (conn) => {
          const [rows] = (await conn.execute(
            `SELECT \`balance\`, \`version\` FROM \`credit_balances\` WHERE \`workspace_id\` = ? FOR UPDATE`,
            [workspaceId],
          )) as [Array<{ balance: number; version: number }>, unknown];

          const current = rows[0]?.balance ?? 0;
          if (!rows[0] || current < amount) {
            throw new Error(`INSUFFICIENT_CREDITS: balance=${current}, needed=${amount}`);
          }

          const nextBalance = current - amount;
          await conn.execute(
            `UPDATE \`credit_balances\` SET \`balance\` = ?, \`version\` = \`version\` + 1 WHERE \`workspace_id\` = ?`,
            [nextBalance, workspaceId],
          );

          const id = randomUUID();
          await conn.execute(
            `INSERT INTO \`credit_transactions\`
             (\`id\`, \`workspace_id\`, \`user_id\`, \`transaction_type\`, \`amount\`, \`balance_after\`, \`job_id\`, \`description\`, \`metadata\`)
             VALUES (?, ?, ?, 'generation_deduct', ?, ?, ?, ?, '{}')`,
            [id, workspaceId, userId, -amount, nextBalance, jobId, description],
          );
          return id;
        });

        return { data: txId, error: null };
      }

      case "refund_credits": {
        const workspaceId = String(params.p_workspace_id);
        const userId = params.p_user_id ? String(params.p_user_id) : null;
        const amount = Number(params.p_amount);
        const jobId = params.p_job_id ? String(params.p_job_id) : null;
        const description = params.p_description ? String(params.p_description) : null;

        const txId = await withTransaction(pool, async (conn) => {
          await conn.execute(
            `INSERT IGNORE INTO \`credit_balances\` (\`id\`, \`workspace_id\`, \`balance\`, \`version\`) VALUES (?, ?, 0, 0)`,
            [randomUUID(), workspaceId],
          );
          const [rows] = (await conn.execute(
            `SELECT \`balance\` FROM \`credit_balances\` WHERE \`workspace_id\` = ? FOR UPDATE`,
            [workspaceId],
          )) as [Array<{ balance: number }>, unknown];

          const nextBalance = (rows[0]?.balance ?? 0) + amount;
          await conn.execute(
            `UPDATE \`credit_balances\` SET \`balance\` = ?, \`version\` = \`version\` + 1 WHERE \`workspace_id\` = ?`,
            [nextBalance, workspaceId],
          );

          const id = randomUUID();
          await conn.execute(
            `INSERT INTO \`credit_transactions\`
             (\`id\`, \`workspace_id\`, \`user_id\`, \`transaction_type\`, \`amount\`, \`balance_after\`, \`job_id\`, \`description\`, \`metadata\`)
             VALUES (?, ?, ?, 'generation_refund', ?, ?, ?, ?, '{}')`,
            [id, workspaceId, userId, amount, nextBalance, jobId, description],
          );
          return id;
        });

        return { data: txId, error: null };
      }

      case "claim_daily_credits": {
        const workspaceId = String(params.p_workspace_id);
        const amount = Number(params.p_amount);
        const today = new Date().toISOString().slice(0, 10);

        const claimed = await withTransaction(pool, async (conn) => {
          const [existing] = (await conn.execute(
            `SELECT \`id\` FROM \`daily_credit_claims\` WHERE \`workspace_id\` = ? AND \`claim_date\` = ? LIMIT 1`,
            [workspaceId, today],
          )) as [Array<{ id: string }>, unknown];

          if (existing.length > 0) return false;

          await conn.execute(
            `INSERT INTO \`daily_credit_claims\` (\`id\`, \`workspace_id\`, \`claim_date\`, \`amount\`) VALUES (?, ?, ?, ?)`,
            [randomUUID(), workspaceId, today, amount],
          );

          await conn.execute(
            `INSERT IGNORE INTO \`credit_balances\` (\`id\`, \`workspace_id\`, \`balance\`, \`version\`) VALUES (?, ?, 0, 0)`,
            [randomUUID(), workspaceId],
          );
          const [rows] = (await conn.execute(
            `SELECT \`balance\` FROM \`credit_balances\` WHERE \`workspace_id\` = ? FOR UPDATE`,
            [workspaceId],
          )) as [Array<{ balance: number }>, unknown];

          const nextBalance = (rows[0]?.balance ?? 0) + amount;
          await conn.execute(
            `UPDATE \`credit_balances\` SET \`balance\` = ?, \`version\` = \`version\` + 1 WHERE \`workspace_id\` = ?`,
            [nextBalance, workspaceId],
          );

          await conn.execute(
            `INSERT INTO \`credit_transactions\`
             (\`id\`, \`workspace_id\`, \`transaction_type\`, \`amount\`, \`balance_after\`, \`description\`, \`metadata\`)
             VALUES (?, ?, 'daily_grant', ?, ?, 'Daily free credits', '{}')`,
            [randomUUID(), workspaceId, amount, nextBalance],
          );
          return true;
        });

        return { data: claimed, error: null };
      }

      case "grant_plan_credits": {
        const workspaceId = String(params.p_workspace_id);
        const plan = String(params.p_plan);
        const credits = Number(params.p_credits ?? 0);

        const newBalance = await withTransaction(pool, async (conn) => {
          await conn.execute(
            `INSERT INTO \`subscriptions\` (\`id\`, \`workspace_id\`, \`plan\`) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE \`plan\` = VALUES(\`plan\`), \`updated_at\` = CURRENT_TIMESTAMP(3)`,
            [randomUUID(), workspaceId, plan],
          );

          await conn.execute(
            `INSERT IGNORE INTO \`credit_balances\` (\`id\`, \`workspace_id\`, \`balance\`, \`version\`) VALUES (?, ?, 0, 0)`,
            [randomUUID(), workspaceId],
          );

          const [rows] = (await conn.execute(
            `SELECT \`balance\` FROM \`credit_balances\` WHERE \`workspace_id\` = ? FOR UPDATE`,
            [workspaceId],
          )) as [Array<{ balance: number }>, unknown];

          const current = rows[0]?.balance ?? 0;
          if (credits <= 0) return current;

          const nextBalance = current + credits;
          await conn.execute(
            `UPDATE \`credit_balances\` SET \`balance\` = ?, \`version\` = \`version\` + 1 WHERE \`workspace_id\` = ?`,
            [nextBalance, workspaceId],
          );

          await conn.execute(
            `INSERT INTO \`credit_transactions\`
             (\`id\`, \`workspace_id\`, \`transaction_type\`, \`amount\`, \`balance_after\`, \`description\`, \`metadata\`)
             VALUES (?, ?, 'subscription_grant', ?, ?, ?, '{}')`,
            [
              randomUUID(),
              workspaceId,
              credits,
              nextBalance,
              `Plan upgraded to ${plan} — monthly credits granted`,
            ],
          );
          return nextBalance;
        });

        return { data: newBalance, error: null };
      }

      case "increment_job_attempt": {
        const jobId = String(params.p_job_id);
        const res = await withTransaction(pool, async (conn) => {
          await conn.execute(
            `UPDATE \`background_jobs\` SET \`attempt_count\` = \`attempt_count\` + 1 WHERE \`id\` = ?`,
            [jobId],
          );
          const [rows] = (await conn.execute(
            `SELECT \`attempt_count\`, \`max_attempts\` FROM \`background_jobs\` WHERE \`id\` = ? LIMIT 1`,
            [jobId],
          )) as [Array<{ attempt_count: number; max_attempts: number }>, unknown];
          return rows[0] ?? { attempt_count: 1, max_attempts: 3 };
        });

        return { data: [res], error: null };
      }

      case "admin_adjust_credits": {
        const workspaceId = String(params.p_workspace_id);
        const actorId = params.p_actor_user_id ? String(params.p_actor_user_id) : null;
        const amount = Number(params.p_amount);
        const txType = String(params.p_transaction_type ?? "admin_adjustment");
        const desc = String(params.p_description ?? "Admin credit adjustment");
        const metadata = params.p_metadata ?? {};

        const res = await withTransaction(pool, async (conn) => {
          await conn.execute(
            `INSERT IGNORE INTO \`credit_balances\` (\`id\`, \`workspace_id\`, \`balance\`, \`version\`) VALUES (?, ?, 0, 0)`,
            [randomUUID(), workspaceId],
          );
          const [rows] = (await conn.execute(
            `SELECT \`balance\` FROM \`credit_balances\` WHERE \`workspace_id\` = ? FOR UPDATE`,
            [workspaceId],
          )) as [Array<{ balance: number }>, unknown];

          const current = rows[0]?.balance ?? 0;
          const nextBalance = current + amount;
          if (nextBalance < 0) {
            throw new Error(
              `Insufficient balance for deduction (current: ${current}, delta: ${amount})`,
            );
          }

          await conn.execute(
            `UPDATE \`credit_balances\` SET \`balance\` = ?, \`version\` = \`version\` + 1 WHERE \`workspace_id\` = ?`,
            [nextBalance, workspaceId],
          );

          const txId = randomUUID();
          await conn.execute(
            `INSERT INTO \`credit_transactions\`
             (\`id\`, \`workspace_id\`, \`user_id\`, \`transaction_type\`, \`amount\`, \`balance_after\`, \`description\`, \`metadata\`)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              txId,
              workspaceId,
              actorId,
              txType,
              amount,
              nextBalance,
              desc,
              JSON.stringify(metadata),
            ],
          );
          return { new_balance: nextBalance, transaction_id: txId };
        });

        return { data: [res], error: null };
      }

      case "redeem_promo_code": {
        const workspaceId = String(params.p_workspace_id);
        const userId = String(params.p_user_id);
        const code = String(params.p_code ?? "").trim().toUpperCase();

        const res = await withTransaction(pool, async (conn) => {
          const [promoRows] = (await conn.execute(
            `SELECT * FROM \`promo_codes\` WHERE \`code\` = ? FOR UPDATE`,
            [code],
          )) as [Array<Record<string, unknown>>, unknown];

          const promo = promoRows[0];
          if (!promo) throw new Error("PROMO_NOT_FOUND");
          if (!promo.is_active) throw new Error("PROMO_INACTIVE");
          if (promo.expires_at && new Date(String(promo.expires_at)) < new Date()) {
            throw new Error("PROMO_EXPIRED");
          }
          if (Number(promo.used_count) >= Number(promo.max_uses)) {
            throw new Error("PROMO_EXHAUSTED");
          }

          const [dup] = (await conn.execute(
            `SELECT \`id\` FROM \`promo_code_redemptions\` WHERE \`code\` = ? AND \`workspace_id\` = ? LIMIT 1`,
            [code, workspaceId],
          )) as [Array<{ id: string }>, unknown];
          if (dup.length > 0) throw new Error("PROMO_ALREADY_REDEEMED");

          const credits = Number(promo.credits);
          await conn.execute(
            `INSERT INTO \`promo_code_redemptions\` (\`id\`, \`code\`, \`workspace_id\`, \`user_id\`, \`credits_granted\`)
             VALUES (?, ?, ?, ?, ?)`,
            [randomUUID(), code, workspaceId, userId, credits],
          );

          await conn.execute(
            `UPDATE \`promo_codes\` SET \`used_count\` = \`used_count\` + 1 WHERE \`code\` = ?`,
            [code],
          );

          await conn.execute(
            `INSERT IGNORE INTO \`credit_balances\` (\`id\`, \`workspace_id\`, \`balance\`, \`version\`) VALUES (?, ?, 0, 0)`,
            [randomUUID(), workspaceId],
          );
          const [balRows] = (await conn.execute(
            `SELECT \`balance\` FROM \`credit_balances\` WHERE \`workspace_id\` = ? FOR UPDATE`,
            [workspaceId],
          )) as [Array<{ balance: number }>, unknown];

          const nextBalance = (balRows[0]?.balance ?? 0) + credits;
          await conn.execute(
            `UPDATE \`credit_balances\` SET \`balance\` = ?, \`version\` = \`version\` + 1 WHERE \`workspace_id\` = ?`,
            [nextBalance, workspaceId],
          );

          await conn.execute(
            `INSERT INTO \`credit_transactions\`
             (\`id\`, \`workspace_id\`, \`user_id\`, \`transaction_type\`, \`amount\`, \`balance_after\`, \`description\`, \`metadata\`)
             VALUES (?, ?, ?, 'bonus', ?, ?, ?, ?)`,
            [
              randomUUID(),
              workspaceId,
              userId,
              credits,
              nextBalance,
              `Redeemed promo code: ${code}`,
              JSON.stringify({ promo_code: code }),
            ],
          );

          return { credits_granted: credits, new_balance: nextBalance };
        });

        return { data: [res], error: null };
      }

      default:
        return {
          data: null,
          error: { message: `Unsupported RPC function: ${fnName}`, code: "42883" },
        };
    }
  } catch (err) {
    const e = err as { message?: string; code?: string };
    return {
      data: null,
      error: {
        message: e?.message ?? "RPC execution failed",
        ...(e?.code ? { code: e.code } : {}),
      },
    };
  }
}
