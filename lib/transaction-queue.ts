export type QueueCategory="Device"|"Accessories"|"Protection"|"Provider";
export type QueueDeviceMeta={lob:string;model:string;generation?:string;chip?:string;size?:string;capacity?:string;connectivity?:string;ram?:string;configuration?:string;color?:string;variant?:string};
export type QueueProduct={id:string;sku:string;name:string;brand:string;category:QueueCategory;price:number|null;barcodes?:string[];mapArticle?:string;lob?:string;catalogCategory?:string;supplier?:string;deviceMeta?:QueueDeviceMeta;soh?:number|null;availableStock?:number|null;stockPendingCheck?:number};
export type QueueLine={product:QueueProduct;qty:number;unitPrice:number;manualPrice?:boolean};
export type QueueStatus="waiting"|"checking"|"completed"|"cancelled";
export type QueueOrder={id:string;number:string;createdAt:string;updatedAt:string;createdBy:string;salesName:string;salesCode:string;member:string;lines:QueueLine[];total:number;status:QueueStatus;cashier?:string;cashierId?:string;revision:number};
export type QueueActor={id:string;name:string;cashier:boolean};
export const categories:QueueCategory[]=["Device","Accessories","Protection","Provider"];
export const rupiah=(n:number)=>"Rp"+n.toLocaleString("id-ID");
export const jakartaDay=(d=new Date())=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
export function totalLines(lines:QueueLine[]){return lines.reduce((sum,line)=>sum+line.qty*line.unitPrice,0)}
export const isStockTracked=(p:QueueProduct)=>p.category==="Device"||p.category==="Accessories"&&Boolean(p.deviceMeta);
export function stockLimit(p:QueueProduct){if(!isStockTracked(p))return 99;const available=p.availableStock;return typeof available==="number"&&Number.isSafeInteger(available)&&available>=0?Math.min(99,available):0}
export function stockLabel(p:QueueProduct){if(!isStockTracked(p))return "";if(p.soh==null||p.availableStock==null)return "SOH belum terbaca";if(p.soh>0&&p.stockPendingCheck)return `SOH ${p.soh} · Tersedia ${p.availableStock} · ${p.stockPendingCheck} perlu cek POS`;return p.soh===0?"Stok habis":p.availableStock===0?`SOH ${p.soh} · Tersedia 0`:`SOH ${p.soh} · Tersedia ${p.availableStock}`}
export function assertStockQty(product:QueueProduct,qty:number){
 if(!isStockTracked(product))return;
 if(product.soh==null||product.availableStock==null)throw Error("SOH belum terbaca. Perbarui stok sebelum memilih "+product.name+".");
 if(qty>stockLimit(product))throw Error("Stok tersedia "+product.availableStock+" unit untuk "+product.name+"."+(product.stockPendingCheck?" Ada transaksi selesai, perlu verifikasi stok POS/SOH.":""));
}
export function addLine(lines:QueueLine[],product:QueueProduct,manual?:number){
 const price=product.price??manual;
 if(price==null||!Number.isSafeInteger(price)||price<=0||price>1e9)throw Error("Harga belum valid. Cek pricelist atau konfirmasi ke kasir.");
 const old=lines.find(x=>x.product.id===product.id&&x.unitPrice===price);
 assertStockQty(product,lines.filter(x=>x.product.id===product.id).reduce((n,l)=>n+l.qty,0)+1);
 if(old){if(old.qty>=99)throw Error("Jumlah maksimal 99 per SKU.");return lines.map(x=>x===old?{...x,qty:x.qty+1}:x)}
 if(lines.length>=100)throw Error("Maksimal 100 jenis barang dalam keranjang.");
 return [...lines,{product,qty:1,unitPrice:price,manualPrice:product.price===null}];
}
export function maskMember(value:string){return !value||value==="Non-member"?"Non-member":value.startsWith("••••")?value:("••••"+value.slice(-Math.min(4,value.length)))}
export function validateDraft(input:{salesName:string;salesCode:string;member:string;lines:QueueLine[]}){
 const code=input.salesCode.trim(),name=input.salesName.trim(),member=input.member.trim();
 if(!name||name.length>100||! /^[A-Za-z0-9_-]{2,30}$/.test(code))throw Error("Isi nama dan sales code staff yang benar.");
 if(member&&!/^[A-Za-z0-9-]{4,32}$/.test(member))throw Error("Nomor member MAP tidak valid.");
 if(!input.lines.length||input.lines.length>100)throw Error("Keranjang masih kosong atau terlalu banyak produk.");
 const ids=new Set<string>();for(const line of input.lines){if(ids.has(line.product.id)||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>99||!Number.isSafeInteger(line.unitPrice)||line.unitPrice<1||line.unitPrice>1e9)throw Error("Periksa jumlah dan harga barang.");ids.add(line.product.id)}
 if(!Number.isSafeInteger(totalLines(input.lines)))throw Error("Total transaksi tidak valid.");
 return {salesName:name,salesCode:code,member,lines:input.lines,total:totalLines(input.lines)};
}
export function transition(order:QueueOrder,actor:QueueActor,status:QueueStatus,revision:number,now:string){
 if(order.revision!==revision)throw Error("Antrean telah berubah di perangkat lain. Perbarui daftar.");
 if(order.status==="completed"||order.status==="cancelled")throw Error("Antrean sudah ditutup.");
 if(status==="checking"&&(!actor.cashier||order.status!=="waiting"))throw Error("Hanya kasir yang dapat mengambil antrean.");
 if(status==="completed"&&(!actor.cashier||order.status!=="checking"||order.cashierId!==actor.id))throw Error("Hanya kasir yang sedang memeriksa yang bisa menyelesaikan.");
 if(status==="waiting"&&(!actor.cashier||order.status!=="checking"||order.cashierId!==actor.id))throw Error("Hanya kasir yang sedang memeriksa yang dapat mengembalikan antrean.");
 if(status==="cancelled"&&!(order.status==="waiting"&&(actor.cashier||actor.id===order.createdBy)||order.status==="checking"&&actor.cashier&&order.cashierId===actor.id))throw Error("Antrean sedang ditangani kasir lain.");
 return {...order,status,revision:revision+1,updatedAt:now,cashier:status==="waiting"?undefined:status==="checking"?actor.name:order.cashier,cashierId:status==="waiting"?undefined:status==="checking"?actor.id:order.cashierId,member:status==="completed"||status==="cancelled"?maskMember(order.member):order.member};
}
