import {cp,mkdir,readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
const require=createRequire(import.meta.url),root=dirname(require.resolve("pdfjs-dist/package.json"));
const {version}=JSON.parse(await readFile(join(root,"package.json"),"utf8"));
const output=new URL(`../public/pdf-assets/${version}/`,import.meta.url);
await mkdir(output,{recursive:true});
for(const name of ["pdf.worker.min.mjs","pdf.renderer.min.mjs"])await cp(join(root,"legacy/build",name),new URL(name,output));
for(const name of ["cmaps","standard_fonts","wasm","iccs"])await cp(join(root,name),new URL(name,output),{recursive:true});
console.log(`Prepared local PDF assets ${version}`);

const ocr=new URL("../public/ocr-assets/v7/",import.meta.url);
const tesseract=dirname(require.resolve("tesseract.js/package.json")),core=dirname(require.resolve("tesseract.js-core/package.json"));
await Promise.all([mkdir(new URL("core/",ocr),{recursive:true}),mkdir(new URL("lang/",ocr),{recursive:true})]);
await cp(join(tesseract,"dist","worker.min.js"),new URL("worker.min.js",ocr));
await cp(join(tesseract,"LICENSE.md"),new URL("LICENSE.txt",ocr));
await cp(join(core,"LICENSE"),new URL("core/LICENSE.txt",ocr));
for(const suffix of ["lstm","simd-lstm","relaxedsimd-lstm"])await cp(join(core,`tesseract-core-${suffix}.wasm.js`),new URL(`core/tesseract-core-${suffix}.wasm.js`,ocr));
for(const lang of ["eng","ind"]){
 const model=dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
 await cp(join(model,"4.0.0_best_int",`${lang}.traineddata.gz`),new URL(`lang/${lang}.traineddata.gz`,ocr));
}
console.log("Prepared local receipt OCR assets");

// Publish only the sanitized, already tracked master; generated reports stay private.
const presentation=new URL("../public/presentation-assets/",import.meta.url);
await mkdir(presentation,{recursive:true});
await cp(new URL("../assets/m238-review-template.pptx",import.meta.url),new URL("m238-review-template-v1.pptx",presentation));
