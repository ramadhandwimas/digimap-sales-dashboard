import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=stripTypeScriptTypes(read('lib/m238-theme-presets.ts'));
const {default:themes,resolveThemeId,resolveThemePackage,themeStorageValues}=await import('data:text/javascript,'+encodeURIComponent(source));
test('every theme provides one complete, valid appearance package',()=>{
 assert.equal(Object.keys(themes).length,11);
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
 const mobile=read('components/mobile-dashboard-app.tsx'),more=read('components/mobile-dashboard-more.tsx'),css=read('app/mobile-settings.css');
 assert.match(mobile,/setThemePreset\(preset\);setFontPreset\(profile.font\);setMotionPreset\(profile.motion\);setMotionStyle\(profile.style\)/);
 assert.match(mobile,/Object.entries\(themeStorageValues\(preset,profile\)\)/);
 assert.match(mobile,/applyTheme\(initial\)/);
 assert.match(more,/navigate\("theme"\)/);
 assert.doesNotMatch(more,/onMotion\b|onFont\b|onMotionStyle\b|Pengaturan animasi lanjutan/);
 assert.match(more,/theme===t.id\?"selected":""/);
 assert.match(css,/\.m238m-app \.m238-settings-tool[\s\S]*?var\(--m-surface\)/);
 assert.match(css,/\.m238m-app\[data-motion="instant"\] \.m238-settings\{animation:none\}/);
 assert.match(mobile,/<TeamAttachmentRate category="ACC" value=\{s.accessories\} total=\{s.amount\}/);
 assert.match(mobile,/<TeamAttachmentRate category="VAS" value=\{s.vas\} total=\{s.amount\}/);
});
