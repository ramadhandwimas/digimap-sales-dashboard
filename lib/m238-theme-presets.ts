// A theme is an indivisible mobile dashboard appearance package.
export type ThemePreset="classic"|"midnight"|"aurora"|"playful"|"graphite"|"sunset"|"forest"|"mono"|"webhero"|"mecha"|"alliance";
export type MotionPreset="instant"|"minimal"|"smooth"|"dynamic"|"cinematic";
export type MotionStyle="clean"|"ios-spring"|"glass-flow"|"playful-bounce"|"executive"|"stagger"|"blur"|"elastic"|"fade-up"|"zoom-soft"|"slide-flow"|"float";
export type FontPreset="system"|"rounded"|"compact"|"modern"|"editorial"|"tech"|"soft"|"bold"|"mono";
export type ThemePackage={name:string;description:string;background:string;surface:string;accent:string;font:FontPreset;motion:MotionPreset;style:MotionStyle;dark:boolean};
const THEME_PACKAGES:Record<ThemePreset,ThemePackage>={
  classic: {"name":"Classic iOS","description":"Bersih, ringan dan fokus pada data","background":"#f2f2f7","surface":"#ffffff","accent":"#0a84ff","font":"system","motion":"smooth","style":"clean","dark":false},
  midnight: {"name":"Midnight Pro","description":"Gelap, modern dan nyaman di malam hari","background":"#080b14","surface":"#121722","accent":"#64d2ff","font":"modern","motion":"smooth","style":"executive","dark":true},
  aurora: {"name":"Aurora","description":"Gradien lembut dan kartu glass","background":"#f2efff","surface":"#ffffff","accent":"#7456e8","font":"modern","motion":"smooth","style":"fade-up","dark":false},
  playful: {"name":"Playful","description":"Berwarna dan ramah","background":"#fff7df","surface":"#fffdf7","accent":"#5b63e8","font":"rounded","motion":"smooth","style":"fade-up","dark":false},
  graphite: {"name":"Graphite","description":"Gelap industrial dan tegas","background":"#111315","surface":"#1a1d20","accent":"#b7ff5a","font":"compact","motion":"minimal","style":"clean","dark":true},
  sunset: {"name":"Sunset","description":"Warna hangat dan lembut","background":"#fff1e8","surface":"#fffaf6","accent":"#ef6c4d","font":"soft","motion":"smooth","style":"fade-up","dark":false},
  forest: {"name":"Forest","description":"Hijau tenang dan natural","background":"#eef6ef","surface":"#f9fcf9","accent":"#3f8a5c","font":"modern","motion":"smooth","style":"clean","dark":false},
  mono: {"name":"Mono OLED","description":"Kontras tinggi dan minimalis","background":"#050505","surface":"#0d0d0d","accent":"#ffffff","font":"system","motion":"minimal","style":"clean","dark":true},
  webhero: {"name":"Web Hero","description":"Navy dan biru sporty","background":"#0b1020","surface":"#121a2b","accent":"#2f7bff","font":"modern","motion":"minimal","style":"clean","dark":true},
  mecha: {"name":"Mecha","description":"Industrial dengan aksen elektrik","background":"#0d1116","surface":"#151a20","accent":"#59b6ff","font":"tech","motion":"minimal","style":"clean","dark":true},
  alliance: {"name":"Hero Alliance","description":"Navy premium dan elegan","background":"#08111f","surface":"#0f1a2b","accent":"#5ca7ff","font":"modern","motion":"smooth","style":"executive","dark":true},
};
export default THEME_PACKAGES;
export function resolveThemeId(saved:string|null,legacyDark=false):ThemePreset{
 return saved&&Object.hasOwn(THEME_PACKAGES,saved)?saved as ThemePreset:saved==="natalia"||saved==="bumblebee"?"classic":legacyDark?"midnight":"classic";
}
export function resolveThemePackage(theme:ThemePreset,standalone=false,reducedMotion=false):ThemePackage{
 const value=THEME_PACKAGES[theme];
 return {...value,motion:reducedMotion?"instant":standalone&&value.motion==="smooth"?"minimal":value.motion};
}
export function themeStorageValues(theme:ThemePreset,profile:ThemePackage):Record<string,string>{
 return {"m238-theme-preset":theme,"m238-theme":profile.dark?"dark":"light","m238-font-preset":profile.font,"m238-motion-preset":profile.motion,"m238-motion-style":profile.style};
}
