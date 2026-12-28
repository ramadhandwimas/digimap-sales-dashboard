import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=stripTypeScriptTypes(read('lib/m238-theme-presets.ts'));
const {default:themes,resolveThemeId,resolveThemePackage,themeStorageValues}=await import('data:text/javascript,'+encodeURIComponent(source));
test('every theme provides one complete, valid appearance package',()=>{
 assert.equal(Object.keys(themes).length,11);
 assert.equal(new Set(Object.values(themes).map(t=>t.navigation)).size,11);
 assert.equal(themes.classic.navigation,'floating');
 assert.equal(themes.classic.font,'system');
 assert.ok(new Set(Object.values(themes).map(t=>t.font)).size>=8);
 for(const [key,profile] of Object.entries(themes)){
  assert.equal(resolveThemeId(key),key);
  assert.match(profile.background,/^#[0-9a-f]{6}$/i);
  assert.match(profile.surface,/^#[0-9a-f]{6}$/i);
  assert.match(profile.accent,/^#[0-9a-f]{6}$/i);
  assert.ok(profile.font&&profile.motion&&profile.style&&profile.name);
  assert.equal(typeof profile.dark,'boolean');
  assert.deepEqual(themeStorageValues(key,profile),{'m238-theme-preset':key,'m238-theme':profile.dark?'dark':'light','m238-font-preset':profile.font,'m238-motion-preset':profile.motion,'m238-motion-style':profile.style});
 }
});
test('retired, unknown and historic appearance choices migrate safely',()=>{
 assert.equal(resolveThemeId('natalia',true),'classic');
 assert.equal(resolveThemeId('bumblebee',true),'classic');
 assert.equal(resolveThemeId('not-real',false),'classic');
 assert.equal(resolveThemeId(null,true),'midnight');
 assert.equal(resolveThemeId('forest',true),'forest');
 assert.equal(resolveThemeId('__proto__',false),'classic');
});
test('PWA and reduced-motion behavior preserve theme colors and font',()=>{
 const original=resolveThemePackage('aurora');
 const pwa=resolveThemePackage('aurora',true,false);
 const accessible=resolveThemePackage('aurora',false,true);
 assert.equal(pwa.motion,'minimal');
 assert.equal(accessible.motion,'instant');
 assert.equal(pwa.accent,original.accent);assert.equal(accessible.font,original.font);
 assert.equal(themes.aurora.motion,'smooth');
});
test('theme selection applies a full package at root; manual controls are removed',()=>{
 const mobile=read('components/mobile-dashboard-app.tsx'),more=read('components/mobile-dashboard-more.tsx'),picker=read('components/mobile-theme-picker.tsx'),css=read('app/mobile-settings.css');
 assert.match(mobile,/setThemePreset\(preset\);setFontPreset\(profile.font\);setMotionPreset\(profile.motion\);setMotionStyle\(profile.style\)/);
 assert.match(mobile,/Object.entries\(themeStorageValues\(preset,profile\)\)/);
 assert.match(mobile,/applyTheme\(initial\)/);
 assert.match(more,/navigate\("theme"\)/);
 assert.doesNotMatch(more,/onMotion\b|onFont\b|onMotionStyle\b|Pengaturan animasi lanjutan/);
 assert.match(picker,/theme===t.id\?"selected":""/);
 assert.match(css,/\.m238m-app \.m238-settings-tool[\s\S]*?var\(--m-surface\)/);
 assert.match(css,/\.m238m-app\[data-motion="instant"\] \.m238-settings\{animation:none\}/);
 assert.match(mobile,/<TeamAttachmentRate category="ACC" value=\{s.accessories\} total=\{s.amount\}/);
 assert.match(mobile,/<TeamAttachmentRate category="VAS" value=\{s.vas\} total=\{s.amount\}/);
});

test('every non-Classic theme has its own navigation design; safety remains shared',()=>{
 const css=read('app/mobile-settings.css'),app=read('components/mobile-dashboard-app.tsx'),more=read('components/mobile-dashboard-more.tsx'),picker=read('components/mobile-theme-picker.tsx'),nav=read('components/mobile-theme-navigation.tsx');
 assert.match(app,/data-navigation=\{THEME_PACKAGES\[themePreset\]\.navigation\}/);
 for(const profile of Object.values(themes)){
  assert.ok(css.includes('[data-navigation="'+profile.navigation+'"]'),profile.name);
  if(profile.navigation!=='floating'){
   const selector='[data-navigation="'+profile.navigation+'"]{--m-nav-height:';
   assert.ok(css.includes(selector),profile.name);
  }
 }
 assert.ok(css.includes('height:var(--m-nav-height)!important'));
 assert.ok(css.includes('border-radius:var(--m-nav-radius)!important'));
 assert.ok(css.includes('bottom:calc(8px + env(safe-area-inset-bottom))!important'));
 assert.ok(css.includes('padding-bottom:calc(var(--m-nav-height) + 44px + env(safe-area-inset-bottom))!important'));
 assert.ok(css.includes('min-height:44px!important'));
 assert.ok(css.includes('z-index:40!important'));
 assert.ok(css.includes('opacity:1!important;max-height:14px!important'));
 assert.match(picker,/data-nav-preview=\{t.navigation\}/);
 assert.match(picker,/data-font-preview=\{t.font\}/);
 assert.match(picker,/className="m238-theme-mini-nav"/);
 assert.match(app,/<MobileThemeNavigation theme=\{themePreset\}/);
 assert.match(nav,/aria-label="Navigasi utama"/);
});

test('interactive theme demo shares real nav and picker and cannot access live data or run in production',()=>{
 const route=read('app/theme-preview/page.tsx'),demo=read('app/theme-preview/theme-preview.tsx'),proxy=read('proxy.ts');
 assert.match(route,/if\(!isLoginDesignPreview\(\)\)notFound\(\)/);
 assert.match(proxy,/pathname === "\/theme-preview"\) && isLoginDesignPreview\(\)/);
 assert.match(demo,/<MobileThemeNavigation/);assert.match(demo,/<MobileThemePicker/);
 assert.doesNotMatch(demo,/fetch\(|\/api\/|localStorage|document\.cookie/);
 assert.match(demo,/data-navigation=\{profile.navigation\}/);
});

test('every theme supplies distinct artwork and transition, with shared live and preview components',()=>{
 const app=read('components/mobile-dashboard-app.tsx'),demo=read('app/theme-preview/theme-preview.tsx'),visuals=read('components/mobile-theme-visuals.tsx'),css=read('app/mobile-settings.css');
 assert.equal(new Set(Object.values(themes).map(p=>p.transition)).size,11);
 assert.equal(new Set(Object.values(themes).map(p=>p.artwork)).size,11);
 assert.equal(themes.classic.artwork,'none');
 for(const p of Object.values(themes)){
  assert.ok(css.includes('[data-transition="'+p.transition+'"]'),p.name);
  if(p.artwork!=='none')assert.ok(css.includes('[data-artwork="'+p.artwork+'"]'),p.name);
 }
 assert.ok(app.includes('data-transition={THEME_PACKAGES[themePreset].transition}'));
 assert.ok(app.includes('<ThemeStage key={tab}>'));
 assert.ok(demo.includes('<ThemeStage key={tab}>'));
 assert.ok(app.includes('<ThemeArtwork artwork={THEME_PACKAGES[themePreset].artwork}'));
 assert.ok(demo.includes('<ThemeArtwork artwork={profile.artwork}'));
 assert.ok(visuals.includes('aria-hidden="true"'));
 assert.doesNotMatch(visuals,/fetch\(|\/api\/|setInterval|setTimeout/);
 assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.m238m-app[data-transition]'));
 assert.ok(css.includes('--m-theme-duration:min(var(--motion-normal,200ms),240ms)'));
 assert.ok(css.includes('pointer-events:none;'));
});
