"use client";

import type { ReactNode } from "react";
import { useTorchVisible } from "@/lib/vo/use-torch-visible";

/** Renders its children only while Torch Run is showing to this viewer. */
export function PlayOnly({ children }: { children: ReactNode }) {
  return useTorchVisible() ? <>{children}</> : null;
}
