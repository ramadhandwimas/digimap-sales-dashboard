import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("cart tabs share the same draft and upload surface is separately routed",()=>{
 const cart=read("components/transaction-queue.tsx"),board=read("components/promo-board-v9.tsx");
 assert.match(cart,/useState<"cart"\|"queue"\|"pricelist">/);
 assert.match(cart,/<PromoBoard surface="cart"\/>/);
 assert.match(cart,/setReviewOpen\(true\)/);
 assert.match(cart,/onClick=\{\(\)=>void submit\(\)\}/);
 assert.match(board,/surface==="upload"\?"manage":promoOnly\?"promo":"pricelist"/);
 assert.match(board,/surface==="legacy"&&heldUpload/);
 assert.match(read("app/price-upload/page.tsx"),/surface="upload"/);
 assert.match(read("components/mobile-dashboard-more.tsx"),/\["price-upload","Upload Data"/);
 assert.doesNotMatch(read("components/responsive-dashboard-entry.tsx"),/<MobilePromoPanel|<M238PromoBoardNavigation/);
});
test("synthetic preview route is isolated from production and tracking writes",()=>{
 const page=read("app/workspace-preview/page.tsx"),preview=read("app/workspace-preview/workspace-preview.tsx"),proxy=read("proxy.ts");
 assert.match(page,/if\(!isLoginDesignPreview\(\)\)notFound\(\)/);
 assert.match(proxy,/pathname === "\/workspace-preview"\) && isLoginDesignPreview\(\)/);
 assert.match(preview,/<TransactionQueue demo showExample\/>/);
 assert.doesNotMatch(preview,/fetch\(/);
 assert.match(read("components/dashboard-access-tracker.tsx"),/path==="\/workspace-preview"\)return/);
 assert.match(read("components/dashboard-presence-tracker.tsx"),/path==="\/workspace-preview"\)return/);
});
test("actual Jualan screen and demo share POS tools, cart and explicit review",()=>{
 const p=read("components/transaction-queue.tsx"),css=read("components/transaction-queue.module.css");
 assert.match(read("app/transaction-queue/page.tsx"),/<TransactionQueue demo=\{preview\} demoScope="authenticated"\/>/);
 assert.match(p,/aria-label="Barcode atau SAP"/);
 assert.match(p,/aria-label="Cari produk"/);
 assert.match(p,/aria-label="Kategori barang"/);
 assert.match(p,/aria-labelledby="m238-pos-cart"/);
 assert.match(p,/styles\.posCustomer/);
 assert.ok(p.indexOf("posCustomer")<p.indexOf("m238-pos-tools"));
 assert.match(p,/demo&&showExample\?/);
 assert.match(p,/styles\.posCategories/);
 assert.match(p,/styles\.posPriceRow/);
 assert.ok(p.indexOf("m238-pos-tools")<p.indexOf("m238-pos-cart"),"scan/search precede cart");
 assert.match(p,/styles\.posCheckout/);
 assert.match(css,/\.posCheckout\{position:sticky/);
 assert.match(p,/<dialog ref=\{reviewRef\}/);
 assert.match(p,/dialog\.showModal\(\)/);
 assert.match(p,/stockError=lines\.some/);
 assert.match(p,/if\(demo\)\{const existing=readDemo\(\)/);
});
test("authenticated cart preview uses separate demo storage and still protects real APIs",()=>{
 const page=read("app/transaction-queue/page.tsx"),cart=read("components/transaction-queue.tsx"),server=read("lib/transaction-queue-server.ts");
 assert.match(page,/const preview=isLoginDesignPreview\(\)/);
 assert.match(page,/dynamic="force-dynamic"/);
 assert.match(cart,/m238-authenticated-preview-queue-v1/);
 assert.match(cart,/localStorage.getItem\(demoKey\)/);
 assert.match(cart,/localStorage.setItem\(demoKey/);
 assert.match(server,/queueStorageReady\(host:string\)\{\s*if\(isLoginDesignPreview\(\)\)return false/);
 assert.match(cart,/cashierReturnPath\(window.location.search/);
 assert.match(read("components/price-ticket-workspace.tsx"),/cashierReturnPath\(window.location.search/);
});

test("production Pricelist opens the original standalone board directly; queue loading is scoped to sales",()=>{
 const cart=read("components/transaction-queue.tsx");
 assert.match(cart,/tab==="pricelist"&&!demo\?<div className=\{styles\.posPriceLayout\+" "\+styles\.priceSurface\}><PromoBoard surface="cart"\/><\/div>/);
 assert.match(cart,/initialized&&!demo&&tab==="cart"&&!catalogDate/);
 assert.match(cart,/checkoutReady=Boolean\(queueReady&&lines.length/);
 assert.match(cart,/if\(lock.current\|\|\(!demo&&!queueReady\)\)return/);
 const server=read("lib/transaction-queue-server.ts");
 assert.match(server,/queueCatalogReadReady[\s\S]*?!isLoginDesignPreview\(\)&&\(isPromoProduction\(host\)\|\|queueStorageReady\(host\)\)/);
});

test("embedded pricelist uses one width-bound layout, no second safe area, and production layout in synthetic demo",()=>{
 const cart=read("components/transaction-queue.tsx"),css=read("components/transaction-queue.module.css"),globals=read("app/globals.css"),board=read("components/promo-board-v9.tsx");
 assert.match(cart,/data-pos-price=\{tab==="pricelist"\?/);
 assert.match(cart,/<PromoBoard surface="cart" previewCatalog\/>/);
 assert.match(css,/\.posPriceLayout\.priceSurface\{display:block;width:100%;min-width:0;max-width:690px/);
 assert.match(css,/\.priceSurface :global\(\.pb-toolbar\)\{position:relative;top:auto;z-index:1;margin:0;padding:0 0 9px!important/);
 assert.match(globals,/\.pb-page:not\(\.pb-cart-surface\) \.pb-toolbar/);
 assert.match(board,/if\(previewCatalog\|\|!enabled\)return;void load/);
 assert.match(board,/enabled=\{enabled&&!previewCatalog\}/);
});
