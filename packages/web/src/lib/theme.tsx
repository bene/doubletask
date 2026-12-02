import { useTheme } from "@heroui/react";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { isNative, setNativeTheme } from "./native";

type ThemeApi = ReturnType<typeof useTheme>;
const ThemeContext = createContext<ThemeApi | null>(null);

/** Single theme controller for the app; also keeps the browser UI color and the native status bar in sync. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const api = useTheme("system");
  useEffect(() => {
    const color = api.resolvedTheme === "dark" ? "#191622" : "#f8f7fc";
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
  }, [api.resolvedTheme]);
  useEffect(() => {
    if (isNative) setNativeTheme(api.theme, api.resolvedTheme);
  }, [api.theme, api.resolvedTheme]);
  return <ThemeContext value={api}>{children}</ThemeContext>;
}

export function useAppTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useAppTheme must be used inside <ThemeProvider>");
  return ctx;
}
