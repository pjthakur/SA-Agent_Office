import { defaultPalette, palettes } from "./palettes";

/**
 * Runs before the first paint, so a saved theme or palette never flashes in.
 * Only known values are applied. `useAppearance` owns every later change.
 */
export const appearanceScript = `(function(){try{
var root=document.documentElement.dataset,read=function(key){return localStorage.getItem(key)};
root.theme=read("sa-theme")==="light"?"light":"dark";
root.palette=${JSON.stringify(palettes.map((palette) => palette.id))}.indexOf(read("sa-palette"))<0?${JSON.stringify(defaultPalette)}:read("sa-palette");
root.glass=read("sa-glass")==="off"?"off":"on";
}catch(error){}})()`;
