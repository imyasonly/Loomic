import { Suspense } from "react";

import { AlipayReturnClient } from "./return-client";

export default function AlipayReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          正在确认支付结果...
        </div>
      }
    >
      <AlipayReturnClient />
    </Suspense>
  );
}
