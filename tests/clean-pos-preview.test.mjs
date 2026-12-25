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
 assert.match(board,/surface==="upload"\?"manage":"pricelist"/);
 assert.match(board,/surface==="legacy"&&heldUpload/);
 assert.match(read("app/price-upload/page.tsx"),/surface="upload"/);
 assert.match(read("components/mobile-dashboard-more.tsx"),/\["price-upload","Upload Data"/);
 assert.doesNotMatch(read("components/responsive-dashboard-entry.tsx"),/<MobilePromoPanel|<M238PromoBoardNavigation/);
});
test("synthetic preview route is isolated from production and tracking writes",()=>{
 const page=read("app/workspace-preview/page.tsx"),preview=read("app/workspace-preview/workspace-preview.tsx"),proxy=read("proxy.ts");
 assert.match(page,/if\(!isLoginDesignPreview\(\)\)notFound\(\)/);
 assert.match(proxy,/pathname === "\/workspace-preview"\) && isLoginDesignPreview\(\)/);
 assert.match(preview,/<TransactionQueue demo\/>/);
 assert.doesNotMatch(preview,/fetch\(/);
 assert.match(read("components/dashboard-access-tracker.tsx"),/path==="\/workspace-preview"\)return/);
 assert.match(read("components/dashboard-presence-tracker.tsx"),/path==="\/workspace-preview"\)return/);
});
