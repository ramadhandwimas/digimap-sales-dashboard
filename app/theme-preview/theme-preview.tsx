"use client";
import {useState} from "react";
import {CalendarDays,Palette,ChevronRight} from "lucide-react";
import MobileThemeNavigation,{type MobileNavTab} from "@/components/mobile-theme-navigation";
import MobileThemePicker from "@/components/mobile-theme-picker";
import {ThemeArtwork,ThemeStage} from "@/components/mobile-theme-visuals";
import {resolveThemePackage,type ThemePreset} from "@/lib/m238-theme-presets";

export default function ThemePreview(){
 const [theme,setTheme]=useState<ThemePreset>("classic"),[tab,setTab]=useState<MobileNavTab>("more");
 const profile=resolveThemePackage(theme);
 const navigate=(next:MobileNavTab)=>{setTab(next);window.scrollTo({top:0,behavior:"instant"})};
 return <div className="m238m-app" data-theme={theme} data-navigation={profile.navigation} data-transition={profile.transition} data-font={profile.font} data-motion={profile.motion} data-motion-style={profile.style}>
   <header className="m238m-header"><div style={{minWidth:0}}><span>M238 Dashboard</span><strong>Digimap PIM 2</strong></div><div className="m238m-header-actions"><button type="button" aria-label="Pilih tema" onClick={()=>navigate("more")}><Palette size={19}/></button></div><ThemeArtwork artwork={profile.artwork} key={theme+":"+tab}/></header>
   <main className="m238m-content">
    <div className="m238m-period" style={{position:"static"}}><CalendarDays size={16}/><span>Desember 2026</span><small>Week 1 Q2</small><ChevronRight size={15}/></div>
    <ThemeStage key={tab}>
    <div className="m238-settings" style={{marginTop:12}}>
     <p className="m238-settings-hint" role="status">Preview desain · data contoh · tanpa akses data toko</p>
     {tab==="more"?<>
      <div className="m238m-section-head"><h2>Tema</h2><span>{profile.name}</span></div>
      <p className="m238-settings-hint">Pilih tema, lalu tap Home, Sales, Team, atau Report untuk melihat ilustrasi, font, navigasi dan transisi yang berbeda.</p>
      <MobileThemePicker theme={theme} onTheme={setTheme}/>
     </>:tab==="home"?<>
      <div className="m238m-section-head"><h2>Store Performance</h2><span>Contoh</span></div>
      <div className="m238m-card m238m-home-hero" style={{background:"linear-gradient(135deg,var(--m-hero-a),var(--m-hero-b))",color:"#fff"}}><span>Total Sales</span><strong style={{display:"block",marginTop:8}}>Rp1.240.500.000</strong><p>Target Rp1.500.000.000 · 82,7%</p></div>
      <div className="m238m-team-summary">{[["Traffic","528"],["CVR","8,3%"],["UPT","2,1"]].map(([label,value])=><div key={label} className="m238m-card"><span>{label}</span><strong>{value}</strong></div>)}</div>
     </>:tab==="sales"?<>
      <div className="m238m-section-head"><h2>Daily Sales</h2><span>Contoh</span></div>
      <div className="m238m-card"><span>Total penjualan</span><h2 style={{fontSize:25,fontWeight:800}}>Rp1.240.500.000</h2><p>Target Rp1.500.000.000</p></div>
      <div className="m238m-card"><strong>Traffic &amp; CVR</strong><div className="m238m-team-summary" style={{marginTop:10}}>{[["Traffic","528"],["Invoice","44"],["CVR","8,3%"]].map(([label,value])=><div key={label} className="m238m-card"><span>{label}</span><strong>{value}</strong></div>)}</div></div>
     </>:tab==="team"?<>
      <div className="m238m-section-head"><h2>Team Performance</h2><span>Contoh</span></div>
      <div className="m238m-card m238m-team-performance-card achieve"><div className="m238m-team-performance-head"><div className="m238m-team-rank">#1</div><div className="m238m-avatar">SD</div><div className="m238m-team-name"><strong>Staff Demo</strong><span>Staff M238</span></div><div className="m238m-status-pill positive">Achieve</div></div><div className="m238m-team-sales"><span>Sales</span><strong>Rp100.000.000</strong><b>100%</b></div>
       <div style={{height:7,background:"var(--m-blue)",borderRadius:8,marginTop:8}}/>
       <div className="m238m-team-metrics"><div><span>Device</span><b>Rp84.000.000</b></div><div><span>ACC</span><b>Rp11.000.000</b><b className="positive">AR 11,00%</b></div><div><span>VAS</span><b>Rp5.000.000</b><b className="positive">AR 5,00%</b></div><div><span>UPT</span><b>2.1</b></div></div><div className="m238m-team-card-foot"><span>Target Rp100.000.000</span><ChevronRight size={16}/></div>
      </div>
     </>:<>
      <div className="m238m-section-head"><h2>Weekly Report</h2><span>Contoh</span></div>
      <div className="m238m-card" style={{background:"linear-gradient(135deg,var(--m-hero-a),var(--m-hero-b))",color:"#fff"}}><span>Weekly Sales · Week 1 Q2</span><h2 style={{fontSize:24,fontWeight:800}}>Rp6.461.998.460</h2><svg viewBox="0 0 300 70" width="100%" aria-label="Grafik contoh"><path d="M5 54 L50 31 L99 44 L147 21 L198 34 L250 12 L295 4" fill="none" stroke="currentColor" strokeWidth="3"/></svg><p>Contoh grafik penjualan</p></div>
     </>}
    </div>
    </ThemeStage>
   </main>
   <MobileThemeNavigation theme={theme} tab={tab} onNavigate={navigate}/>
 </div>;
}
