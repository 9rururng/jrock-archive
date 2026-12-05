window.CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbwhj3HCN_xvkrdiEiq_0QV5-rFM02qSM72OfzHXBUORoTCznHex2ng25ChkmsBZsUTi/exec"
};

// Only anonymous monthly totals may be shown before the live access check.
window.CONFIG.savedHomeSummary = () => {
  const periodOf = date => new Intl.DateTimeFormat("sv-SE", {
    timeZone:"Asia/Seoul",year:"numeric",month:"2-digit"
  }).format(date);
  const now=Date.now(), period=periodOf(now);
  const candidates=[];
  try{candidates.push(JSON.parse(localStorage.getItem("jrock_home_monthly_public_v1")));}catch(error){}
  try{candidates.push(JSON.parse(document.querySelector('meta[name="jrock-home-summary"]')?.content||"null"));}catch(error){}
  const saved=candidates.filter(item=>item?.period===period && Number.isSafeInteger(item.savedAt) &&
    item.savedAt>=0 && item.savedAt<=now && periodOf(item.savedAt)===period &&
    Number.isSafeInteger(item.completed) && Number.isSafeInteger(item.total) && item.total>=item.completed && item.completed>=0)
    .sort((a,b)=>b.savedAt-a.savedAt)[0];
  if(!saved)return null;
  const asOf=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(saved.savedAt);
  return {completed:saved.completed,total:saved.total,asOf};
};
function showSavedHomeCount(){
  if(location.hash && location.hash!=="#home")return;
  const label=document.getElementById("homeEntryStatus");
  if(!label)return;
  const summary=window.CONFIG.savedHomeSummary();
  if(!summary)return;
  label.textContent=`월간 과제 완료 현황 ${summary.completed} / ${summary.total} · ${summary.asOf} 기준 · 갱신 중`;
  label.dataset.savedHome="";
}
if(document.readyState==="loading")document.addEventListener("readystatechange",showSavedHomeCount,{once:true});
else showSavedHomeCount();

// Start the initial public read while the browser finishes loading app.js.
(() => {
  try {
    const action = location.hash.slice(1) || "home";
    if (sessionStorage.getItem("jrock_read_only") === "1") return;
    const token=sessionStorage.getItem("jrock_token");
    if(token){
      if(action!=="home" && action!=="mypage")return;
      const year=Number(new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Asia/Seoul"}).format(new Date()));
      const body=action==="home"
        ? JSON.stringify({action:"home",token,data:{include_members:1,card_fields:1,with_my_summary:1}})
        : JSON.stringify({action:"myPage",token,data:{year,section:"summary",activity_summary:true}});
      const startedAt=Date.now();
      const response=fetch(window.CONFIG.API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},
        body,cache:"no-store",credentials:"omit",redirect:"follow",signal:globalThis.AbortSignal?.timeout?.(45000)}).catch(()=>null);
      window.CONFIG.takeMemberEntry=request=>{
        if(request!==body)return undefined;
        delete window.CONFIG.takeMemberEntry;
        return Date.now()-startedAt<10000 ? response : undefined;
      };
      return;
    }
    // Anonymous HOME uses the edge-first loader in app.js.
    if (action !== "yearly") return;
    const url = new URL(window.CONFIG.API_URL);
    url.searchParams.set("action",action === "video" ? "videos" : action);
    if(action==="home"||action==="video")url.searchParams.set("card_fields","1");
    if (action === "home") url.searchParams.set("include_members","1");
    if (action === "video") {
      url.searchParams.set("compact","1");
      url.searchParams.set("include_members","1");
      url.searchParams.set("paged","1");
    }
    if (action === "yearly") url.searchParams.set("year",new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Asia/Seoul"}).format(new Date()));
    url.searchParams.sort();
    const startedAt = Date.now();
    const response = fetch(url.href,{method:"GET",cache:"no-store",credentials:"omit",signal:globalThis.AbortSignal?.timeout?.(45000)}).catch(()=>null);
    window.CONFIG.takeEntryResponse = href => {
      const requested = new URL(href);
      requested.searchParams.sort();
      if (requested.href !== url.href) return undefined;
      delete window.CONFIG.takeEntryResponse;
      return Date.now()-startedAt < 10000 ? response : undefined;
    };
  } catch (error) {
    // The normal API client also works when early startup is unavailable.
  }
})();

window.dispatchEvent(new Event("jrock-config-ready"));
