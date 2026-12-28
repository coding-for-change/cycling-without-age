import { registerPlugin } from "@capacitor/core";
import { THEME_COLOR } from "@/lib/theme";
import { nativePlatform, NOOP, type Unsubscribe } from "./platform";

type ShellBackgroundPlugin = {
  set(options: { color: string; dark: boolean }): Promise<void>;
};

const ShellBackground = registerPlugin<ShellBackgroundPlugin>("ShellBackground");

const sync = () => {
  const dark = document.documentElement.classList.contains("dark");
  const color = dark ? THEME_COLOR.dark : THEME_COLOR.light;
  ShellBackground.set({ color, dark }).catch(() => {});
};

export function syncShellBackground(): Unsubscribe {
  if (nativePlatform() !== "ios") return NOOP;
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}
