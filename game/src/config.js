// STARDUST VOYAGE - src/config.js
// Tuning constants and pure helpers. No imports, no DOM, no mutable state.
// (angDiff is kept from the prototype; currently unused by the autopilot,
// which aims with Math.atan2 directly.)
export const W = 960;
export const H = 540;
export const TAU = Math.PI * 2;
export const PAL = {ship:"#5EEAD4",star:"#FBBF24",space:"#070B1A",gold:"#F59E0B",signal:"#E879F9",danger:"#E5484D",white:"#FFFFFF",cyan:"#38BDF8"};
export const STAR = {x:0, y:0, r:70};
export const AUTO_ORDER = ["HOME","MOSS","RUST","CRYSTAL","FOG","WRECK","HALO","SIGNAL"];
export const RNG_SEED = 1204;
export const STAR_SEED = 42;
export function clamp(v,a,b){return v<a?a:(v>b?b:v);}
export function dist(ax,ay,bx,by){var dx=ax-bx,dy=ay-by;return Math.sqrt(dx*dx+dy*dy);}
export function angDiff(a,b){var d=a-b;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;return d;}
export function mulberry(seed){var t=seed>>>0;return function(){t+=0x6D2B79F5;var r=Math.imul(t^t>>>15,1|t);r^=r+Math.imul(r^r>>>7,61|r);return((r^r>>>14)>>>0)/4294967296;};}
