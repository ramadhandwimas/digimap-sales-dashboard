// A theme is an indivisible mobile dashboard appearance package.
export type ThemePreset="classic"|"midnight"|"aurora"|"playful"|"graphite"|"sunset"|"forest"|"mono"|"webhero"|"mecha"|"alliance";
export type MotionPreset="instant"|"minimal"|"smooth"|"dynamic"|"cinematic";
export type MotionStyle="clean"|"ios-spring"|"glass-flow"|"playful-bounce"|"executive"|"stagger"|"blur"|"elastic"|"fade-up"|"zoom-soft"|"slide-flow"|"float";
export type FontPreset="system"|"rounded"|"compact"|"modern"|"editorial"|"tech"|"soft"|"bold"|"mono";
export type NavDesign="floating"|"dock"|"capsule"|"tiles"|"edge"|"ribbon"|"leaf"|"underline"|"sport"|"console"|"executive";
export type ThemeTransition="fade"|"glide"|"soft-zoom"|"pop"|"snap"|"rise"|"float"|"cut"|"dash"|"panel"|"reveal";
export type ThemeArtwork="none"|"orbit"|"aurora"|"confetti"|"grid"|"sunset"|"leaf"|"mono"|"speed"|"circuit"|"crest";
export type ThemePackage={name:string;navigation:NavDesign;transition:ThemeTransition;artwork:ThemeArtwork;description:string;background:string;surface:string;accent:string;font:FontPreset;motion:MotionPreset;style:MotionStyle;dark:boolean};
const THEME_PACKAGES:Record<ThemePreset,ThemePackage>={
  classic: {"name":"Classic iOS","description":"Navigasi iOS floating dan tampilan asli","background":"#f2f2f7","surface":"#ffffff","accent":"#0a84ff","font":"system","motion":"smooth","style":"clean","dark":false,"navigation":"floating","transition":"fade","artwork":"none"},
  midnight: {"name":"Midnight Pro","description":"Dock gelap dengan tab aktif penuh","background":"#080b14","surface":"#121722","accent":"#64d2ff","font":"modern","motion":"smooth","style":"slide-flow","dark":true,"navigation":"dock","transition":"glide","artwork":"orbit"},
  aurora: {"name":"Aurora","description":"Navigasi kapsul dan tipografi lembut","background":"#f2efff","surface":"#ffffff","accent":"#7456e8","font":"soft","motion":"smooth","style":"zoom-soft","dark":false,"navigation":"capsule","transition":"soft-zoom","artwork":"aurora"},
  playful: {"name":"Playful","description":"Tab berbentuk ubin dengan font rounded","background":"#fff7df","surface":"#fffdf7","accent":"#5b63e8","font":"rounded","motion":"smooth","style":"playful-bounce","dark":false,"navigation":"tiles","transition":"pop","artwork":"confetti"},
  graphite: {"name":"Graphite","description":"Toolbar industrial, tegas dan ringkas","background":"#111315","surface":"#1a1d20","accent":"#b7ff5a","font":"compact","motion":"minimal","style":"clean","dark":true,"navigation":"edge","transition":"snap","artwork":"grid"},
  sunset: {"name":"Sunset","description":"Tipografi editorial dan pita navigasi","background":"#fff1e8","surface":"#fffaf6","accent":"#ef6c4d","font":"editorial","motion":"smooth","style":"fade-up","dark":false,"navigation":"ribbon","transition":"rise","artwork":"sunset"},
  forest: {"name":"Forest","description":"Navigasi kapsul terpisah dan header natural","background":"#eef6ef","surface":"#f9fcf9","accent":"#3f8a5c","font":"soft","motion":"smooth","style":"float","dark":false,"navigation":"leaf","transition":"float","artwork":"leaf"},
  mono: {"name":"Mono OLED","description":"Navigasi minimal garis bawah, font monospace","background":"#050505","surface":"#0d0d0d","accent":"#ffffff","font":"mono","motion":"minimal","style":"clean","dark":true,"navigation":"underline","transition":"cut","artwork":"mono"},
  webhero: {"name":"Web Hero","description":"Tab sporty dan judul display tebal","background":"#0b1020","surface":"#121a2b","accent":"#2f7bff","font":"bold","motion":"minimal","style":"slide-flow","dark":true,"navigation":"sport","transition":"dash","artwork":"speed"},
  mecha: {"name":"Mecha","description":"Panel navigasi konsol bergaris","background":"#0d1116","surface":"#151a20","accent":"#59b6ff","font":"tech","motion":"minimal","style":"executive","dark":true,"navigation":"console","transition":"panel","artwork":"circuit"},
  alliance: {"name":"Hero Alliance","description":"Dock executive dan header premium","background":"#08111f","surface":"#0f1a2b","accent":"#5ca7ff","font":"modern","motion":"smooth","style":"executive","dark":true,"navigation":"executive","transition":"reveal","artwork":"crest"},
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
