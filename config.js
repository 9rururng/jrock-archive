window.CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbwhj3HCN_xvkrdiEiq_0QV5-rFM02qSM72OfzHXBUORoTCznHex2ng25ChkmsBZsUTi/exec"
};

// Start the initial public read while the browser finishes loading app.js.
(() => {
  try {
    if (sessionStorage.getItem("jrock_token") || sessionStorage.getItem("jrock_read_only") === "1") return;
    const action = location.hash.slice(1) || "home";
    if (!["home","video","yearly"].includes(action)) return;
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
