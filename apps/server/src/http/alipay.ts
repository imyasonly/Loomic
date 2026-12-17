import {
  applicationErrorResponseSchema,
  unauthenticatedErrorResponseSchema,
} from "@loomic/shared";
// @credits-system — Alipay credit purchase routes: create order, order status, sync-return confirm, async notify
import type { FastifyInstance, FastifyReply } from "fastify";

import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";
import {
  type AlipayService,
  AlipayServiceError,
} from "../features/payments/alipay-service.js";
import type { RequestAuthenticator } from "../supabase/user.js";

export function registerAlipayRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    alipayService: AlipayService;
    viewerService: ViewerService;
  },
) {
  // POST /api/payments/alipay/orders — create a pending order + return cashier URL
  app.post("/api/payments/alipay/orders", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const body = (request.body ?? {}) as { packageId?: unknown };
      const packageId =
        typeof body.packageId === "string" ? body.packageId.trim() : "";
      if (!packageId) {
        return reply.code(400).send(
          applicationErrorResponseSchema.parse({
            error: {
              code: "invalid_request",
              message: "请选择积分充值套餐（packageId）。",
            },
          }),
        );
      }

      const viewer = await options.viewerService.ensureViewer(user);
      const result = await options.alipayService.createOrder({
        workspaceId: viewer.workspace.id,
        userId: user.id,
        packageId,
        userAgent: request.headers["user-agent"] ?? null,
      });

      return reply.code(200).send(result);
    } catch (error) {
      return sendAlipayError(error, reply, "order_create_failed");
    }
  });

  // GET /api/payments/alipay/orders/:outTradeNo — poll order status for the owning workspace
  app.get<{ Params: { outTradeNo: string } }>(
    "/api/payments/alipay/orders/:outTradeNo",
    async (request, reply) => {
      try {
        const user = await options.auth.authenticate(request);
        if (!user) return sendUnauthenticated(reply);

        const outTradeNo = request.params.outTradeNo?.trim();
        if (!outTradeNo) {
          return reply.code(400).send(
            applicationErrorResponseSchema.parse({
              error: { code: "invalid_request", message: "缺少订单号。" },
            }),
          );
        }

        const viewer = await options.viewerService.ensureViewer(user);
        const order = await options.alipayService.getOrder({
          workspaceId: viewer.workspace.id,
          outTradeNo,
        });
        return reply.code(200).send(order);
      } catch (error) {
        return sendAlipayError(error, reply, "order_query_failed");
      }
    },
  );

  // POST /api/payments/alipay/sync-return — verify browser return params (signed by Alipay) and settle immediately
  app.post("/api/payments/alipay/sync-return", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const raw = (request.body ?? {}) as Record<string, unknown>;
      const params: Record<string, string> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (value === undefined || value === null) continue;
        params[key] = String(value);
      }

      const viewer = await options.viewerService.ensureViewer(user);
      const result = await options.alipayService.confirmReturn({
        workspaceId: viewer.workspace.id,
        params,
      });
      return reply.code(200).send(result);
    } catch (error) {
      return sendAlipayError(error, reply, "settle_failed");
    }
  });

  // POST /api/payments/alipay/notify — Alipay async notification (application/x-www-form-urlencoded)
  // Encapsulated plugin so the form-body parser does not leak to other routes.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string" },
      (_req, body, done) => {
        try {
          const params: Record<string, string> = {};
          new URLSearchParams(String(body)).forEach((value, key) => {
            params[key] = value;
          });
          done(null, params);
        } catch (error) {
          done(error as Error, undefined);
        }
      },
    );

    scope.post("/api/payments/alipay/notify", async (request, reply) => {
      const params = (request.body ?? {}) as Record<string, string>;
      try {
        const acked = await options.alipayService.handleNotify(params);
        return reply
          .code(200)
          .type("text/plain")
          .send(acked ? "success" : "failure");
      } catch (error) {
        console.error(
          "[AlipayNotify] Failed to process notification:",
          error instanceof Error ? error.message : error,
        );
        return reply.code(200).type("text/plain").send("failure");
      }
    });
  });
}

function sendUnauthenticated(reply: FastifyReply) {
  return reply.code(401).send(
    unauthenticatedErrorResponseSchema.parse({
      error: {
        code: "unauthorized",
        message: "Missing or invalid bearer token.",
      },
    }),
  );
}

function sendAlipayError(
  error: unknown,
  reply: FastifyReply,
  fallbackCode: string,
) {
  if (error instanceof AlipayServiceError) {
    return reply.code(error.statusCode).send(
      applicationErrorResponseSchema.parse({
        error: { code: error.code, message: error.message },
      }),
    );
  }
  console.error("[AlipayRoutes] Unexpected error:", error);
  return reply.code(500).send(
    applicationErrorResponseSchema.parse({
      error: {
        code: fallbackCode,
        message: "支付宝支付服务异常，请稍后重试。",
      },
    }),
  );
}
