export const THEME_COOKIE = "NEXT_THEME";

export const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];
export type ResolvedTheme = Exclude<Theme, "system">;

export const isTheme = (value: unknown): value is Theme =>
  themes.includes(value as Theme);

export const THEME_COLOR = { light: "#ffffff", dark: "#1c1916" } as const;

const EMBED_PATH = String.raw`/^\/embed(\/|$)/`;

export const themeScript = `(function(){try{var d=document.documentElement;if(${EMBED_PATH}.test(location.pathname)){d.dataset.theme="light";d.style.colorScheme="light";return}var c=document.cookie,m=c.match(/(?:^|; )${THEME_COOKIE}=([^;]*)/),t=m&&m[1],q=matchMedia("(prefers-color-scheme: dark)"),n=document.createElement("meta");n.name="theme-color";document.head.append(n);if(${JSON.stringify(themes)}.indexOf(t)<0)t="system";var a=function(){var r=d.dataset.theme||"system";var k=r==="dark"||(r==="system"&&q.matches);d.classList.toggle("dark",k);d.style.colorScheme=k?"dark":"light";n.content=k?${JSON.stringify(THEME_COLOR.dark)}:${JSON.stringify(THEME_COLOR.light)}};d.dataset.theme=t;a();q.addEventListener("change",a)}catch(e){}})()`;
