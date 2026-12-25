"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { ToastProvider } from "@/components/ui/Toast";
import { GlobalPreloader } from "@/components/ui/GlobalPreloader";
import { SmartThemeManager } from "@/components/ui/SmartThemeManager";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
      <SmartThemeManager />
      <ToastProvider>
        <GlobalPreloader />
        {children}
      </ToastProvider>
    </NextThemesProvider>
  );
}
