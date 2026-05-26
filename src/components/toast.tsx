"use client";

import { toast as sonner } from "sonner";

type ToastInput = {
  type?: "info" | "success" | "error";
  description: string;
};

export function toast({ type = "info", description }: ToastInput) {
  if (type === "success") sonner.success(description);
  else if (type === "error") sonner.error(description);
  else sonner(description);
}
