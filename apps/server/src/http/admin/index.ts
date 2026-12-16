import type { FastifyInstance } from "fastify";

import type { AdminGuard } from "../../features/admin/admin-auth.js";
import type { DynamicModelsService } from "../../features/admin/dynamic-models-service.js";
import type { CreditService } from "../../features/credits/credit-service.js";
import type { AdminSupabaseClient } from "../../supabase/admin.js";
import { registerAdminContentSkillsTemplateRoutes } from "./content-skills-templates.js";
import { registerAdminDashboardAndUserRoutes } from "./dashboard-users.js";
import { registerAdminModelsJobsSystemRoutes } from "./models-jobs-system.js";

export async function registerAdminRoutes(
  app: FastifyInstance,
  options: {
    guard: AdminGuard;
    getAdminClient: () => AdminSupabaseClient;
    dynamicModelsService: DynamicModelsService;
    creditService?: CreditService;
  },
) {
  await registerAdminDashboardAndUserRoutes(app, options);
  await registerAdminContentSkillsTemplateRoutes(app, options);
  await registerAdminModelsJobsSystemRoutes(app, options);
}
