import type {MetadataRoute} from "next";

export default function manifest():MetadataRoute.Manifest{
  return {
    name:"Digimap M238 PIM 2",
    short_name:"Digimap M238",
    description:"Retail performance dashboard M238 Digimap PIM 2",
    start_url:"/",
    display:"standalone",
    background_color:"#030712",
    theme_color:"#030712",
    orientation:"portrait",
    icons:[
      {src:"/brand/digimap-home-192.png",sizes:"192x192",type:"image/png",purpose:"any"},
      {src:"/brand/digimap-home-512.png",sizes:"512x512",type:"image/png",purpose:"any"}
    ]
  };
}
