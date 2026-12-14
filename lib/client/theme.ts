import { GAME_TZ } from "@/lib/game/config";
import { WINTER_END, WINTER_START } from "./season";

export type Theme = "light" | "dark";

/** localStorage key for an explicit choice. Absent = follow the OS. */
export const THEME_KEY = "flock-theme";

/** Browser chrome color per theme (matches the page background). */
export const THEME_COLORS: Record<Theme, string> = { light: "#FFF1D6", dark: "#141B12" };

/** The same, while the winter look is on (see globals.css). */
export const WINTER_COLORS: Record<Theme, string> = { light: "#DDE9F3", dark: "#101826" };

/**
 * Tab icon while the winter look is on (public/icon-winter.svg). The script
 * adds it as an extra <link rel="icon"> and keeps it the last one in <head>
 * (Next inserts its own icon link during hydration), so the browser uses it
 * without the script touching markup React hydrates.
 */
export const WINTER_ICON = "/icon-winter.svg";

/** The theme to show: an explicit stored choice wins, otherwise the OS setting. */
export const resolveTheme = (stored: string | null, systemDark: boolean): Theme =>
  stored === "light" || stored === "dark" ? stored : systemDark ? "dark" : "light";

/**
 * What the toggle should store after flipping `current`. Returns null when the
 * flipped theme matches the OS, so the override is cleared and the page goes
 * back to following the OS.
 */
export const nextChoice = (current: Theme, systemDark: boolean): Theme | null => {
  const next: Theme = current === "dark" ? "light" : "dark";
  return (next === "dark") === systemDark ? null : next;
};

/** id of the single theme-color meta we manage (browser top-bar color). */
export const THEME_META_ID = "flock-theme-color";

/**
 * Inline <head> script: sets <html data-theme> before first paint (no flash),
 * keeps our theme-color meta in step, and follows OS changes live unless the
 * player chose a theme. It also sets <html data-season="winter"> inside the
 * winter window (see lib/client/season.ts, mirrored here), or when the URL has
 * ?season=winter, and then adds the winter tab icon. Kept in plain ES5 since
 * it runs before any bundle.
 */
export const themeScript = `(function(){try{
var k=${JSON.stringify(THEME_KEY)},c=${JSON.stringify(THEME_COLORS)},d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");
var w=false;try{var o=/[?&]season=(winter|off)(&|$)/.exec(location.search);if(o){w=o[1]==="winter";}else{var p=new Intl.DateTimeFormat("en-US",{timeZone:${JSON.stringify(GAME_TZ)},month:"numeric",day:"numeric"}).formatToParts(new Date()),mo=0,da=0;for(var i=0;i<p.length;i++){if(p[i].type==="month")mo=+p[i].value;if(p[i].type==="day")da=+p[i].value;}var n=mo*100+da,s0=${WINTER_START[0] * 100 + WINTER_START[1]},e0=${WINTER_END[0] * 100 + WINTER_END[1]};w=s0<=e0?(n>=s0&&n<=e0):(n>=s0||n<=e0);}}catch(e){}
if(w){d.setAttribute("data-season","winter");c=${JSON.stringify(WINTER_COLORS)};var h=document.head,l=document.createElement("link");l.rel="icon";l.type="image/svg+xml";l.href=${JSON.stringify(WINTER_ICON)};var last=function(){var a=h.querySelectorAll('link[rel="icon"]');if(a[a.length-1]!==l)h.appendChild(l);};last();if(window.MutationObserver)new MutationObserver(last).observe(h,{childList:true});}
function meta(t){var el=document.getElementById(${JSON.stringify(THEME_META_ID)});if(!el){el=document.createElement("meta");el.id=${JSON.stringify(THEME_META_ID)};el.name="theme-color";document.head.appendChild(el);}el.setAttribute("content",c[t]);}
function apply(){var s=null;try{s=localStorage.getItem(k)}catch(e){}var t=s==="light"||s==="dark"?s:(m.matches?"dark":"light");d.setAttribute("data-theme",t);meta(t);}
apply();
if(m.addEventListener)m.addEventListener("change",apply);
}catch(e){}})();`;

/** Apply a theme now (used by the toggle). */
export const applyTheme = (theme: Theme): void => {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  const colors = root.getAttribute("data-season") === "winter" ? WINTER_COLORS : THEME_COLORS;
  document.getElementById(THEME_META_ID)?.setAttribute("content", colors[theme]);
};
