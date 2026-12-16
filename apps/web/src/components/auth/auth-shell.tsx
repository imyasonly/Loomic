"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

import { LoomicLogoInverted } from "../icons/loomic-logo";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.12, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] },
  }),
} as any;

interface AuthShellProps {
  title: string;
  description: string;
  features: string[];
  children: ReactNode;
}

export function AuthShell({
  title,
  description,
  features,
  children,
}: AuthShellProps) {
  return (
    <div className="flex min-h-screen bg-background">
      <div
        className="relative hidden overflow-hidden bg-[#0A0D14] px-16 text-white lg:flex lg:w-1/2 lg:flex-col lg:justify-center"
        style={{
          backgroundImage:
            "radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      >
        <div
          className="pointer-events-none absolute -left-1/4 -top-1/4 h-[80%] w-[80%] rounded-full blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, rgba(59, 130, 246, 0.14) 0%, rgba(115, 102, 255, 0.06) 50%, transparent 75%)",
          }}
        />

        <motion.div initial="hidden" animate="visible" className="relative z-10">
          <motion.div
            variants={fadeUp}
            custom={0}
            className="mb-6 flex items-center gap-4"
          >
            <LoomicLogoInverted className="size-14" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight">RIFFWAVE</h1>
              <p className="text-xs font-medium tracking-[0.26em] text-cyan-400">
                STUDIO · 即浪工坊
              </p>
            </div>
          </motion.div>

          <motion.p
            variants={fadeUp}
            custom={0.5}
            className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-slate-400"
          >
            Riff on ideas. Create in flow.
          </motion.p>

          <motion.p variants={fadeUp} custom={1} className="mb-3 text-3xl font-semibold tracking-tight">
            {title}
          </motion.p>

          <motion.p variants={fadeUp} custom={2} className="mb-10 max-w-md text-lg text-muted-foreground">
            {description}
          </motion.p>

          <ul className="space-y-4 text-sm text-muted-foreground/70">
            {features.map((text, index) => (
              <motion.li
                key={text}
                variants={fadeUp}
                custom={index + 3}
                className="flex items-start gap-3"
              >
                <span className="mt-1.5 block h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                {text}
              </motion.li>
            ))}
          </ul>
        </motion.div>
      </div>

      <div className="flex w-full items-center justify-center px-6 py-12 lg:w-1/2">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="w-full max-w-sm"
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
}
