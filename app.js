
/* ==================================================
   직일동 J-rock 소모임
   app.js
   Version 1.3.1-P0R2
   STEP 34-2-D-2
================================================== */

"use strict";

(function start() {
  if(!window.CONFIG&&document.getElementById("jrockConfig")&&document.readyState!=="complete"){
    const resume=()=>{
      window.removeEventListener("jrock-config-ready",resume);
      window.removeEventListener("load",resume);
      start();
    };
    window.addEventListener("jrock-config-ready",resume,{once:true});
    window.addEventListener("load",resume,{once:true});
    return;
  }

  const SITE_NAME = "직일동 J-rock 소모임";
  const API_URL = window.CONFIG?.API_URL;
  const $ = id => document.getElementById(id);
  const app = $("app");
  const dialog = $("dialog");
  const modalContent = $("modalContent");

  const S = {
    readOnly: sessionStorage.getItem("jrock_read_only") === "1",
    memberToken: sessionStorage.getItem("jrock_token") || "",
    adminToken: sessionStorage.getItem("jrock_admin_token") || "",
    nickname: sessionStorage.getItem("jrock_nickname") || "",
    memberId: sessionStorage.getItem("jrock_member_id") || "",
    page: "home",
    pageVersion: 0,
    modalVersion: 0,
    authVersion: 0,
    filterVersion: 0,
    adminVersion: 0,
    year: Number(new Intl.DateTimeFormat("en", {
      year: "numeric",
      timeZone: "Asia/Seoul"
    }).format(new Date())),
    videos: new Map(),
    ownVideos: new Map(),
    members: [],
    adminMembers: [],
    periods: [],
    comments: [],
    mentions: new Map(),
    mentionResults: [],
    mentionVersion: 0,
    mentionTimer: null,
    mentionRange: null,
    videoId: "",
    replyId: "",
    editId: "",
    unread: 0,
    notificationOffset: 0,
    adminOffset: 0,
    adminTab: "members",
    homeCompletionOpen: true,
    homeMembersOpen: false,
    polling: false,
    writing: false,
    revalidating: false,
    likeLocks: new Set(),
    toastTimer: null
  };

  /* ================================================
     01. UTILITIES
  ================================================ */

  const str = value => String(value ?? "");
  const arr = value => Array.isArray(value) ? value : [];
  const num = value => Number.isFinite(Number(value))
    ? Number(value) : 0;

  const esc = value => str(value).replace(
    /[&<>"']/g,
    c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]
  );

  const list = (data, key) =>
    Array.isArray(data) ? data : arr(data?.[key]);

  const clamp = value =>
    Math.max(0, Math.min(100, num(value)));

  const seoulDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  function today() {
    return seoulDate.format(new Date());
  }

  function dateLabel(value) {
    if (!value) return "";

    const d = new Date(value);

    return Number.isFinite(d.getTime())
      ? seoulDate.format(d).replace(/-/g, ".")
      : str(value).slice(0, 10);
  }

  function shortText(value, length = 20) {
    const chars = Array.from(str(value));
    return chars.length > length
      ? chars.slice(0, length).join("") + "…"
      : chars.join("");
  }

  function safeUrl(value) {
    try {
      const url = new URL(str(value));
      return ["https:", "http:"].includes(url.protocol)
        ? url.href : "";
    } catch {
      return "";
    }
  }

  function youtubeId(value) {
    const raw = str(value).trim();

    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) {
      return raw;
    }

    try {
      const url = new URL(raw);
      const host = url.hostname.toLowerCase();
      let id = "";

      if (host === "youtu.be") {
        id = url.pathname.split("/")[1];
      } else if ([
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com"
      ].includes(host)) {
        id = url.searchParams.get("v") || "";

        if (!id && /^\/(shorts|live|embed)\//.test(url.pathname)) {
          id = url.pathname.split("/")[2];
        }
      }

      return /^[A-Za-z0-9_-]{11}$/.test(id)
        ? id : "";
    } catch {
      return "";
    }
  }

  function metadataFresh(video) {
    // Compact list projection is already sanitized by GAS; it intentionally omits fetched_at.
    if(video._compactList===true && !Object.hasOwn(video,"fetched_at"))return true;
    const age = Date.now() -
      new Date(video.fetched_at).getTime();

    return Number.isFinite(age) &&
      age >= 0 &&
      age < 30 * 86400000;
  }

  function thumbnail(video) {
    if (!metadataFresh(video)) return "";

    try {
      const url = new URL(video.thumbnail_url);

      if (
        url.protocol === "https:" &&
        (
          url.hostname === "ytimg.com" ||
          url.hostname.endsWith(".ytimg.com")
        )
      ) return url.href;
    } catch {}

    return "";
  }

  function videoTitle(video) {
    return (
      metadataFresh(video) ? video.youtube_title : ""
    ) || video.song_title || "등록 영상";
  }

  function durationLabel(value) {
    const m = str(value).match(
      /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/
    );

    if (!m) return "";

    const h = num(m[1]);
    const min = num(m[2]);
    const sec = String(num(m[3])).padStart(2, "0");

    return h
      ? `${h}:${String(min).padStart(2, "0")}:${sec}`
      : `${min}:${sec}`;
  }

  function videoType(video) {
    return str(video.type).toLowerCase() === "assignment"
      ? "assignment" : "practice";
  }

  function icon(name, size = 18) {
    const paths = {
      check: '<path d="m5 12 4 4L19 6"/>',
      x: '<path d="m6 6 12 12M18 6 6 18"/>',
      minus: '<path d="M5 12h14"/>',
      moon: '<path d="M20.8 13.5A9 9 0 0 1 10.5 3.2 9 9 0 1 0 20.8 13.5Z"/>',
      heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
      lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18"/>',
      play: '<path d="m8 5 12 7-12 7z"/>',
      user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
      comment: '<path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z"/>',
      link: '<path d="M10 13l4-4M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M13 8l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0"/>',
      left: '<path d="m15 5-7 7 7 7"/>',
      right: '<path d="m9 5 7 7-7 7"/>',
      alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>'
    };

    return `<svg width="${size}" height="${size}"
      viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true">${paths[name] || ""}</svg>`;
  }

  function button(label, action, attrs = "", cls = "") {
    return `<button type="button"
      class="button ${cls}"
      data-action="${esc(action)}" ${attrs}>
      ${esc(label)}
    </button>`;
  }

  function idAttr(id) {
    return `data-id="${esc(id)}"`;
  }

  function loading(message = "데이터를 불러오는 중입니다.") {
    return `<div class="loading-state">
      <div class="spinner"></div>
      <span>${esc(message)}</span>
    </div>`;
  }

  function empty(message = "등록된 데이터가 없습니다.") {
    return `<div class="empty-state">${esc(message)}</div>`;
  }

  function errorHtml(error) {
    return `<div class="error-state">
      ${icon("alert", 28)}
      <strong class="error-title">요청을 처리하지 못했습니다.</strong>
      <p>${esc(error?.message || error)}</p>
      ${button("다시 시도", "refresh")}
    </div>`;
  }

  function toast(message, type = "") {
    const el = $("toast");
    if (!el) return;

    clearTimeout(S.toastTimer);
    el.textContent = str(message);
    el.className = `toast show ${type}`;

    S.toastTimer = setTimeout(() => {
      el.className = "toast";
    }, 3500);
  }

  function heading(title, subtitle = "", extra = "") {
    return `<div class="page-header">
      <div>
        <span class="eyebrow">J-ROCK COMMUNITY</span>
        <h1 class="page-title">${esc(title)}</h1>
        <p class="page-subtitle">${esc(subtitle)}</p>
      </div>
      ${extra}
    </div>`;
  }

  function section(title, content, extra = "") {
    return `<section class="section">
      <div class="section-header">
        <h2 class="section-title">${esc(title)}</h2>
        ${extra}
      </div>
      ${content}
    </section>`;
  }

  /* ================================================
     02. API CLIENT
  ================================================ */

  function isSessionError(message) {
    return [
      "로그인이 필요합니다.",
      "관리자 로그인이 필요합니다.",
      "로그인 세션이 만료되었습니다.",
      "세션이 만료되었습니다.",
      "다시 로그인해주세요.",
      "다시 로그인해 주세요.",
      "잘못된 인증 정보입니다."
    ].includes(str(message).trim());
  }

  const perfPhase = name => window.__JROCK_PERF__?.(name);
  const publicReads = new Map(); // RAM only; authenticated entries are scoped by authVersion.
  const cloneReadData = value => value === undefined ? value : JSON.parse(JSON.stringify(value));
  function cacheRead(key,data,ttl,day){
    if(!publicReads.has(key)&&publicReads.size>=80)publicReads.delete(publicReads.keys().next().value);
    publicReads.set(key,{data,until:Date.now()+ttl,day});
  }
  const pendingReads = new Map();
  const readGenerations = new Map();
  let cacheGeneration = 0;
  const FIVE_MINUTES = 300000;
  const publicTTL = {home:FIVE_MINUTES,yearly:600000,members:FIVE_MINUTES,publicGrowthRanks:FIVE_MINUTES,publicProfiles:600000,publicAchievementCatalog:3600000,publicCatalogStats:FIVE_MINUTES,publicCatalogHolders:FIVE_MINUTES,videos:FIVE_MINUTES};
  const privateTTL = {home:FIVE_MINUTES,yearly:600000,members:FIVE_MINUTES,myPage:FIVE_MINUTES,growth:FIVE_MINUTES,growthRanks:FIVE_MINUTES,myActivity:FIVE_MINUTES,videos:FIVE_MINUTES};
  const safeReads = new Set([...Object.keys(publicTTL),...Object.keys(privateTTL),"dataRevisions","video","videoThread","member","getComments","publicComments","comments","getVideoLike","getUnreadNotificationCount","getNotifications","sessionCheck","myAssignmentPeriods","searchMentionMembers"]);
  const adminReads = new Set(["adminSession","adminMembers","adminGetMembers","adminVideos","adminComments","adminGetComments","adminAuditHistory","adminGrowthPreview","adminActivityHistory","adminMemberHistory"]);
  // Do not invalidate rank data when an activity is written; the actual XP/award commit changes its revision.
  const videoDataReads = ["home","videos","yearly","member","myPage","growth","video","videoThread","getComments","publicComments","comments"];
  const appendVideoReads = ["home","videos","yearly","member","myPage","growth"];
  const mutationReads = {
    growthSave:["growth","publicProfiles","publicCatalogStats","publicCatalogHolders"],
    setVideoLike:["video","videoThread","member","growth"],
    setCommentLike:["getComments","publicComments","comments","videoThread","growth"],
    addComment:["getComments","publicComments","comments","videoThread","growth"],
    updateComment:["getComments","publicComments","comments","videoThread"],deleteComment:["getComments","publicComments","comments","videoThread","growth"],
    readNotification:["getUnreadNotificationCount","getNotifications"],readAllNotifications:["getUnreadNotificationCount","getNotifications"],
    adminIssueInvite:[],adminIssueMemberInvite:[],adminResetPin:[],adminResetMemberPin:[],
    addAssignment:appendVideoReads,addPractice:appendVideoReads,updateVideo:videoDataReads,deleteVideo:videoDataReads,saveChallenge:videoDataReads,
    myPause:["home","yearly","myPage","growth","myActivity","members"],myResume:["home","yearly","myPage","growth","myActivity","members"],
    adminCreateMember:[...videoDataReads,"members","publicProfiles","growthRanks","publicGrowthRanks"],
    adminRenameMember:[...videoDataReads,"members","publicProfiles","growthRanks","publicGrowthRanks"],
    adminWithdrawMember:[...videoDataReads,"members","publicProfiles","growthRanks","publicGrowthRanks"],
    adminRejoinMember:[...videoDataReads,"members","publicProfiles","growthRanks","publicGrowthRanks"],
    adminPauseMember:["home","yearly","members","myPage","growth"],adminResumeMember:["home","yearly","members","myPage","growth"],
    adminMoveAssignment:videoDataReads
  };
  let revisionTracking=false, revisions=null, revisionTask=null, revisionIncludesProfiles=false, lastRevisionCheck=0, lastRevisionSuccess=0, revisionAgain=false;
  const revisionKeys=["data","videos","ranks","profiles","growth"];
  const revisionReadActions=new Set(["home","members","yearly","myPage","growth","growthRanks","publicGrowthRanks","publicProfiles","publicCatalogStats","publicCatalogHolders","videos"]);
  const eventOnlyReads=new Set(["videos","growthRanks","publicGrowthRanks"]);
  function useCachedRead(entry,action){
    // Revision-aware cache never blocks a menu switch while a small version check is in flight.
    // If the endpoint is unsupported/offline, fall back to the finite TTL.
    return Boolean(entry && (!entry.day || entry.day===today()) && (entry.until>Date.now() || revisionTracking&&revisionReadActions.has(action)&&Date.now()-lastRevisionSuccess<2*FIVE_MINUTES));
  }
  function readKey(action,data,mode){return JSON.stringify([S.authVersion,mode,action,Object.fromEntries(Object.entries(data).sort(([a],[b])=>a.localeCompare(b)))]);}
  function hasCachedRead(action,data={},mode="read"){return useCachedRead(publicReads.get(readKey(action,data,mode)),action);}
  function invalidateProfileRead(){profileEpoch++;profileUntil=0;profileTask=null;}
  function checkDataRevisions(force=false,refresh=true){
    if(document.hidden&&!force)return Promise.resolve(null);
    if(revisionTask){if(force)revisionAgain=true;return revisionTask;}
    if(!force&&Date.now()-lastRevisionCheck<FIVE_MINUTES)return Promise.resolve(null);
    const authVersion=S.authVersion;
    lastRevisionCheck=Date.now();
    const includeProfiles=!revisions&&profileUntil<=Date.now();
    const epoch=profileEpoch;
    revisionIncludesProfiles=includeProfiles;
    const task=api("dataRevisions",includeProfiles?{include_profiles:1}:{},"public").then(next=>{
      if(authVersion!==S.authVersion)return null;
      if(!next||!revisionKeys.every(k=>typeof next[k]==="string"&&next[k].length<=180))throw new Error("변경 버전 응답 오류");
      const previous=revisions;revisions=Object.fromEntries(revisionKeys.map(k=>[k,next[k]]));revisionTracking=true;lastRevisionSuccess=Date.now();
      if(!previous){if(includeProfiles&&epoch===profileEpoch)installPublicProfiles(next.profiles_data);return next;}
      const changed=revisionKeys.filter(k=>previous[k]!==next[k]);
      if(!changed.length){
        if(refresh&&S.page==="home"&&homeSnapshot&&!hasCachedRead("home"))void refreshHome().catch(()=>{});
        return next;
      }
      const invalid=new Set();
      if(changed.includes("data"))for(const a of ["home","yearly","members","myPage","myActivity","member"])invalid.add(a);
      if(changed.includes("videos")){for(const a of ["videos","home","myPage","yearly","member","video","videoThread"])invalid.add(a);clearVideoIndex();}
      else if(changed.includes("data")){for(const key of videoIndexCache.keys())if(JSON.parse(key)[0]==="members"){videoIndexCache.delete(key);videoListingCache.delete(key);}}
      if(changed.includes("ranks"))for(const a of ["growthRanks","publicGrowthRanks","growth"])invalid.add(a);
      if(changed.includes("growth"))invalid.add("growth");
      if(changed.some(key=>["data","ranks","profiles"].includes(key))){invalid.add("publicCatalogStats");invalid.add("publicCatalogHolders");}
      if(changed.includes("profiles")){invalid.add("publicProfiles");invalidateProfileRead();}
      if(invalid.size)invalidateReads([...invalid],!changed.includes("videos"));
      if(changed.includes("profiles"))scheduleProfiles();
      if(refresh)onDataRevisionChanged(changed);
      return next;
    }).catch(()=>{if(authVersion===S.authVersion)revisionTracking=false;return null;}).finally(()=>{
      if(revisionTask===task){revisionTask=null;revisionIncludesProfiles=false;if(revisionAgain){revisionAgain=false;void checkDataRevisions(true,refresh);}}
    });
    revisionTask=task;return task;
  }
  function onDataRevisionChanged(changed){
    if(S.writing||dialog.open||S.revalidating){for(const key of changed)deferredRevisionRefresh.add(key);return;}
    if(S.page==="video"&&changed.includes("videos"))void filterVideos(videoFilters);
    else if(S.page==="home"){
      if(changed.includes("data")||changed.includes("videos"))void refreshHome().catch(()=>{});
    }else if(S.page==="yearly"){
      if(changed.includes("data")||changed.includes("videos"))void render();
    }else if(S.page==="mypage"){
      if(changed.includes("data")||changed.includes("videos"))void S.refreshMyPage?.("remoteData");
      else if(changed.includes("ranks")||changed.includes("growth"))void S.refreshMyGrowth?.();
    }else if(S.page==="achievements"){
      if(changed.includes("ranks"))window.GrowthView?.refreshPublicRanks?.();
      if(changed.some(key=>["data","ranks","profiles"].includes(key)))window.GrowthView?.refreshCatalogStats?.();
    }
  }
  const deferredRevisionRefresh=new Set();
  function flushRevisionRefresh(){if(!deferredRevisionRefresh.size||S.writing||dialog.open||S.revalidating)return;const changed=[...deferredRevisionRefresh];deferredRevisionRefresh.clear();onDataRevisionChanged(changed);}
  function invalidateReads(actions, keepHomeVideos = false) {
    if(!actions || actions.includes("home") || actions.includes("myPage"))delete window.CONFIG?.takeMemberEntry;
    if (!actions) { homeSnapshot=null; cacheGeneration++; publicReads.clear(); pendingReads.clear(); return; }
    if (!keepHomeVideos && actions.includes("home") && homeSnapshot) {
      const members=homeSnapshot.members;
      const counted=members.some(member=>Number.isInteger(member.practice_count));
      homeSnapshot={...homeSnapshot,recent_videos:[],members:counted?members.map(member=>({...member,practice_count:undefined})):members};
      if(counted){
        delete homeBlocks.members;
        for(const count of app.querySelectorAll("[data-practice-count]")){
          count.removeAttribute("data-action");
          count.disabled=true;
          count.textContent="연습 확인 중";
        }
      }
      delete homeBlocks.videos;
      for(const video of app.querySelectorAll("[data-home-videos] .video-card")){
        S.videos.delete(str(video.querySelector('[data-action="openVideo"]')?.dataset.id));
        video.remove();
      }
    }
    for (const action of actions) readGenerations.set(action,(readGenerations.get(action)||0)+1);
    const matches = key => actions.includes(JSON.parse(key)[2]);
    for (const key of publicReads.keys()) if (matches(key)) publicReads.delete(key);
    for (const key of pendingReads.keys()) if (matches(key)) pendingReads.delete(key);
  }
  function api(action, data = {}, mode = "read") {
    const publicOnly = mode === "public" || (mode === "read" && !S.memberToken);
    const readable = safeReads.has(action) && mode !== "admin" && mode !== "auth";
    if (!readable) {
      const writing = mode !== "read" && mode !== "public" && !(mode === "admin" && adminReads.has(action));
      const affected = mutationReads[action];
      if (writing) invalidateReads(affected);
      return apiNetwork(action,data,mode).finally(() => { if (writing) invalidateReads(affected); });
    }
    const key = readKey(action,data,mode);
    const ttl = publicOnly ? publicTTL[action] : privateTTL[action];
    const cached = publicReads.get(key);
    if (ttl && useCachedRead(cached,action)) {
      perfPhase("cache:hit:"+action);
      return Promise.resolve(cloneReadData(cached.data));
    }
    if (pendingReads.has(key)) {
      perfPhase("cache:inflight:"+action);
      return pendingReads.get(key).then(cloneReadData);
    }
    perfPhase("cache:miss:"+action);
    const generation = cacheGeneration, actionGeneration=readGenerations.get(action)||0;
    const myGeneration=readGenerations.get("myPage")||0;
    const summaryDay=action==="home" || (action==="myPage" && data.section==="summary") ? today() : undefined;
    const task = apiNetwork(action,data,mode).then(result => {
      if (ttl && generation === cacheGeneration && actionGeneration === (readGenerations.get(action)||0) && !result?.pending) {
        if(action==="home" && !publicOnly && result?.my_summary){
          const summary=result.my_summary;
          delete result.my_summary;
          const key=readKey("myPage",{year:summary.year,section:"summary",activity_summary:true},"member");
          if(summary.member_id===S.memberId && !S.readOnly && myGeneration===(readGenerations.get("myPage")||0) &&
            !pendingReads.has(key) && !useCachedRead(publicReads.get(key),"myPage")){
            cacheRead(key,summary,privateTTL.myPage,summaryDay);
          }
        }
        // Callers receive copies; the cache can keep sole ownership of the fetch result.
        cacheRead(key,result,ttl,summaryDay);
      }
      return result;
    }).finally(() => { if (pendingReads.get(key) === task) pendingReads.delete(key); });
    pendingReads.set(key,task);
    return task.then(cloneReadData);
  }
  async function apiNetwork(action, data = {}, mode = "read") {
    if (!API_URL) {
      throw new Error("config.js의 API_URL을 확인해주세요.");
    }

    if(action==="home"){
      const wantSummary=mode==="read" && S.memberToken && !S.readOnly &&
        !hasCachedRead("myPage",myPageSummaryQuery(),"member") &&
        !pendingReads.has(readKey("myPage",myPageSummaryQuery(),"member"));
      data={...data,include_members:1,card_fields:1,...(wantSummary?{with_my_summary:1}:{})};
    }
    if(action==="videos"&&String(data.paged)==="1"&&String(data.compact)==="1")data={...data,card_fields:1};
    const authVersion = S.authVersion;
    const useGet = mode === "public" || (mode === "read" && !S.memberToken);

    const token = mode === "admin"
      ? (S.adminToken || S.memberToken)
      : mode === "auth" || mode === "public"
        ? ""
        : S.memberToken;

    if (
      ["member", "admin"].includes(mode) &&
      !token
    ) {
      throw new Error("로그인이 필요합니다.");
    }

    const signal = useGet || safeReads.has(action) || mode === "read" ? globalThis.AbortSignal?.timeout?.(45000) : undefined;
    let response;

    if (useGet) {
      const url = new URL(API_URL);
      url.searchParams.set("action", action);

      Object.entries(data).forEach(([key, value]) => {
        if (value !== "" && value != null) {
          url.searchParams.set(key, value);
        }
      });

      const entry = !S.memberToken && window.CONFIG.takeEntryResponse?.(url.href);
      response = (entry ? await entry : null) || await fetch(url.href, {
        signal,
        method: "GET",
        cache: "no-store",
        credentials: "omit"
      });
    } else {
      const body=JSON.stringify({action,token,data});
      const entry=window.CONFIG.takeMemberEntry?.(body);
      response = (entry ? await entry : null) || await fetch(API_URL, {
        signal,
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=UTF-8"
        },
        body,
        cache: "no-store",
        credentials: "omit",
        redirect: "follow"
      });
    }

    if (authVersion !== S.authVersion) {
      throw new Error("로그인 상태가 변경되었습니다.");
    }

    if (!response.ok) {
      throw new Error(`서버 응답 오류 (${response.status})`);
    }

    let result;

    try {
      result = await response.json();
    } catch {
      throw new Error("서버 응답 형식이 올바르지 않습니다.");
    }

    if (authVersion !== S.authVersion) {
      throw new Error("로그인 상태가 변경되었습니다.");
    }

    if (!result.success) {
      const message = result.message ||
        "요청을 처리하지 못했습니다.";

      if (token && mode !== "auth" && (mode!=="admin"||S.adminToken) && isSessionError(message)) {
        expireSession(mode === "admin" ? "admin" : "member");
      }

      throw new Error(message);
    }

    if (mode !== "read" && VIDEO_INDEX_MUTATIONS.has(action)) clearVideoIndex();
    if(mode==="admin"&&["adminCreateMember","adminRenameMember","adminWithdrawMember","adminRejoinMember"].includes(action))void refreshPublicProfiles(true);
    // On a successful local mutation, check the cheap revision endpoint without reloading the page.
    if(mode!=="read"&&mode!=="public"&&["growthSave",...VIDEO_INDEX_MUTATIONS,"myPause","myResume","adminPauseMember","adminResumeMember"].includes(action)){
      setTimeout(()=>void checkDataRevisions(true,true),150);
    }
    return result.data;
  }

  const read = (action, data = {}) =>
    api(action, data, "read");

  const member = (action, data = {}) =>
    api(action, data, "member");

  const admin = (action, data = {}) =>
    api(action, data, "admin");

  const auth = (action, data = {}) =>
    api(action, data, "auth");
  function scopedMemberRequest(){const version=S.authVersion;return (action,args)=>{if(version!==S.authVersion||!S.memberToken)return Promise.reject(new Error("로그인 상태가 변경되었습니다."));return member(action,args);};}

  /* ================================================
     03. AUTHENTICATION
  ================================================ */

  function clearPrivateData() {
    ownProfileIcon="";
    invalidateReads();
    homeBlocks={};homeRenderedVersion=-1;
    pageState.clear(); renderedPage=""; revisions=null;revisionTracking=false;revisionTask=null;revisionIncludesProfiles=false;lastRevisionCheck=0;lastRevisionSuccess=0;revisionAgain=false;deferredRevisionRefresh.clear();
    S.myOwnType="assignments";S.myCollectionTab="";
    S.authVersion++;
    S.pageVersion++;
    S.modalVersion++;
    S.filterVersion++;
    S.adminVersion++;
    S.mentionVersion++;

    S.videos.clear();
    clearVideoIndex();
    videoFilters = {paged:1,compact:1};
    S.ownVideos.clear();
    S.likeLocks.clear();
    S.comments = [];
    S.members = [];
    S.adminMembers = [];
    S.periods = [];
    S.unread = 0;

    app.innerHTML = "";
    closeModal();
  }

  function setMemberSession(result) {
    clearPrivateData();

    const profile = result.member || result;

    S.memberToken = str(result.token);
    S.readOnly = result.read_only === true;
    sessionStorage.setItem("jrock_read_only", S.readOnly ? "1" : "0");
    S.nickname = str(profile.nickname);
    S.memberId = str(profile.member_id);

    sessionStorage.setItem("jrock_token", S.memberToken);
    sessionStorage.setItem("jrock_nickname", S.nickname);
    sessionStorage.setItem("jrock_member_id", S.memberId);

    renderHeader();
    void checkDataRevisions(true,false);
  }

  function clearMemberSession() {
    S.memberToken = "";
    S.readOnly = false;
    sessionStorage.removeItem("jrock_read_only");
    S.nickname = "";
    S.memberId = "";

    sessionStorage.removeItem("jrock_token");
    sessionStorage.removeItem("jrock_nickname");
    sessionStorage.removeItem("jrock_member_id");

    clearPrivateData();
    renderHeader();
  }

  function setAdminSession(token) {
    clearPrivateData();
    S.adminToken = str(token);

    sessionStorage.setItem(
      "jrock_admin_token", S.adminToken
    );
  }

  function clearAdminSession() {
    S.adminToken = "";
    sessionStorage.removeItem("jrock_admin_token");

    clearPrivateData();
    renderHeader();
  }

  function expireSession(role) {
    if (role === "admin") {
      clearAdminSession();
    } else {
      clearMemberSession();
    }

    toast("로그인 세션이 만료되었습니다.", "error");
    render();
  }

  let profileById = new Map(), profileByName = new Map(), profileUntil = 0, profileTask = null, profileEpoch = 0;
  let profileScheduled = false, ownProfileIcon = "";
  const validIcon = id => /^icon-\d{3}$/.test(str(id)) ? str(id) : "icon-000";
  const validFrame = id => /^frame-(1|10|20|30|50|75|100)$/.test(str(id)) ? str(id) : "frame-1";
  const validBorder=value=>["silver","red","blue","green","purple"].includes(value)?value:"silver";
  function profileAvatar(profile){
    const frame=validFrame(profile?.frame),border=validBorder(profile?.border);
    return `<span class="member-avatar-shell" data-frame="${frame}" data-border="${border}"><img class="member-avatar" width="32" height="32" loading="lazy" decoding="async" alt="" data-frame="${frame}" data-border="${border}" src="./assets/icons/${validIcon(profile?.icon)}.svg"></span>`;
  }
  function profileInner(profile, nickname, ownIcon) {
    const name = str(nickname || profile?.nickname || "회원");
    const title = str(profile?.title_name || "");
    return `${profileAvatar(ownIcon?{...profile,icon:ownIcon}:profile)}<span class="member-profile-text">${title?`<span class="member-profile-title">${esc(title)}</span>`:""}<span class="member-profile-name">${esc(name)}</span></span>`;
  }
  function profileLookup(id,nickname) { return id ? profileById.get(str(id)) : profileByName.get(str(nickname)); }
  function privateAvatarId(id,profile){
    return S.memberId&&str(id||profile?.member_id)===S.memberId?ownProfileIcon:"";
  }
  function memberProfile(id,nickname,size="sm") {
    const profile=profileLookup(id,nickname);
    return `<span class="member-profile member-profile-${size}" data-member-profile data-profile-id="${esc(id)}" data-profile-name="${esc(nickname || "회원")}">${profileInner(profile,nickname,privateAvatarId(id,profile))}</span>`;
  }
  function activityMemberName(member) {
    const title=str(member.title_name??profileLookup(member.member_id,member.nickname)?.title_name);
    return `<span class="home-activity-name" data-activity-title-id="${esc(member.member_id)}"><span class="home-activity-title"${title?"":" hidden"}>${esc(title)}</span><strong>${esc(member.nickname)}</strong></span>`;
  }
  const hydratedProfiles = new WeakMap();
  function hydrateProfiles() {
    for(const node of document.querySelectorAll("[data-activity-title-id]")){
      const profile=profileLookup(node.dataset.activityTitleId);
      if(!profile)continue;
      const title=str(profile.title_name);
      const target=node.querySelector(".home-activity-title");
      target.textContent=title;
      target.hidden=!title;
    }
    document.querySelectorAll("[data-member-profile]").forEach(node=>{
      const id=node.dataset.profileId, name=node.dataset.profileName;
      const profile = profileLookup(id,name);
      const ownIcon=privateAvatarId(id,profile);
      const previous = hydratedProfiles.get(node);
      if (previous && previous.profile === profile && previous.name === name && previous.ownIcon===ownIcon) return;
      const html = profileInner(profile,name,ownIcon);
      if (html !== previous?.html && html !== node.innerHTML) node.innerHTML = html;
      hydratedProfiles.set(node,{profile,name,html,ownIcon});
    });
  }
  function installPublicProfiles(rows){
    if(!Array.isArray(rows))return false;
    const ids=new Map(), names=new Map(), duplicates=new Set();
    for(const row of rows){if(!row?.member_id)continue;const v={member_id:str(row.member_id),nickname:str(row.nickname),icon:validIcon(row.icon),frame:validFrame(row.frame),border:validBorder(row.border),title_name:str(row.title_name)};ids.set(v.member_id,v);if(names.has(v.nickname))duplicates.add(v.nickname);else names.set(v.nickname,v);}
    for(const name of duplicates)names.delete(name);
    profileById=ids;profileByName=names;profileUntil=Date.now()+600000;hydrateProfiles();return true;
  }
  function refreshPublicProfiles(force=false) {
    if(force){profileEpoch++;profileUntil=0;profileTask=null;invalidateReads(["publicProfiles"]);}
    if(profileUntil>Date.now() || (revisionTracking&&Date.now()-lastRevisionSuccess<2*FIVE_MINUTES&&profileUntil>0&&profileById.size)){hydrateProfiles();return Promise.resolve();}
    if(profileTask)return profileTask;
    if(!force&&revisionIncludesProfiles&&revisionTask)return revisionTask.then(()=>refreshPublicProfiles());
    const epoch=profileEpoch;
    const task=api("publicProfiles",{},"public").then(rows=>{
      if(epoch===profileEpoch)installPublicProfiles(rows);
    }).catch(()=>{if(epoch===profileEpoch)profileUntil=Date.now()+5000;}).finally(()=>{if(profileTask===task)profileTask=null;});
    profileTask=task;return task;
  }
  function scheduleProfiles() {
    if(profileScheduled)return;profileScheduled=true;
    const run=()=>{profileScheduled=false;if(!document.hidden && document.querySelector("[data-member-profile]"))void refreshPublicProfiles();};
    if(typeof requestIdleCallback==="function")requestIdleCallback(run,{timeout:1000});else setTimeout(run,60);
  }
  function acceptPublicProfile(row, privateIcon){
    if(!row||str(row.member_id)!==S.memberId)return false;
    if(privateIcon)ownProfileIcon=validIcon(privateIcon)===validIcon(row.icon)?"":validIcon(privateIcon);
    const v={member_id:str(row.member_id),nickname:str(row.nickname),icon:validIcon(row.icon),frame:validFrame(row.frame),border:validBorder(row.border),title_name:str(row.title_name)};
    invalidateProfileRead();
    invalidateReads(["publicProfiles"]);
    profileById.set(v.member_id,v);
    const matches=[...profileById.values()].filter(x=>x.nickname===v.nickname);
    if(matches.length===1)profileByName.set(v.nickname,v);else profileByName.delete(v.nickname);
    hydrateProfiles();
    scheduleProfiles();
    return true;
  }
  window.MemberProfileView={render:memberProfile,avatar:profileAvatar,refresh:()=>refreshPublicProfiles(true),schedule:scheduleProfiles};
  function renderHeader() {
    const target = $("headerActions");
    if (!target) return;

    target.innerHTML = S.memberToken
      ? `<button class="icon-button notification-button"
          type="button" data-action="notifications"
          aria-label="알림">
          ${icon("bell", 21)}
          <span id="unreadBadge" class="unread-badge"
            ${S.unread ? "" : "hidden"}>
            ${S.unread > 99 ? "99+" : S.unread}
          </span>
        </button>
        <span class="header-nickname">${memberProfile(S.memberId,S.nickname,"xs")}</span>
        <button class="icon-button" type="button"
          data-action="goMyPage" aria-label="내 페이지">
          ${icon("user", 20)}
        </button>
        ${button("LOGOUT", "logout", "", "button-small button-outline")}`
      : button(
          "LOGIN", "login", "",
          "button-small button-outline"
        );
  }

  async function logout() {
    try {
      await member("logout");
    } finally {
      clearMemberSession();
      navigate("home");
    }
  }

  /* ================================================
     04. MODAL
  ================================================ */

  function resetCommunity() {
    clearTimeout(S.mentionTimer);
    S.mentionVersion++;
    S.videoId = "";
    S.replyId = "";
    S.editId = "";
    S.comments = [];
    S.mentions.clear();
    S.mentionResults = [];
    S.mentionRange = null;
  }

  function showModal(html) {
    S.modalVersion++;
    resetCommunity();

    modalContent.innerHTML = html;

    if (!dialog.open) dialog.showModal();

    document.body.classList.add("modal-open");
    dialog.scrollTop = 0;

    return S.modalVersion;
  }

  function closeModal() {
    S.modalVersion++;
    resetCommunity();

    if (dialog.open) dialog.close();

    modalContent.innerHTML = "";
    document.body.classList.remove("modal-open");
    setTimeout(flushRevisionRefresh,0);
  }

  function modalTitle(title, description = "") {
    return `<h2 class="modal-title">${esc(title)}</h2>
      <p class="modal-description">${esc(description)}</p>`;
  }

  function modalError(error, version) {
    if (version !== S.modalVersion) return;

    modalContent.innerHTML = `
      <div class="error-state">
        ${icon("alert", 28)}
        <p>${esc(error.message)}</p>
        ${button("닫기", "closeModal")}
      </div>`;
  }

  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    if (!S.writing) closeModal();
  });

  dialog.addEventListener("click", event => {
    if (event.target === dialog && !S.writing) {
      closeModal();
    }
  });

  /* ================================================
     05. FORM HELPERS
  ================================================ */

  function field(label, name, value = "", options = {}) {
    return `<div class="field">
      <label>${esc(label)}
        <input name="${esc(name)}"
          type="${esc(options.type || "text")}"
          value="${esc(value)}"
          placeholder="${esc(options.placeholder || "")}"
          ${options.required ? "required" : ""}
          ${options.readonly ? "readonly" : ""}
          ${options.max ? `maxlength="${num(options.max)}"` : ""}
          ${options.min ? `min="${esc(options.min)}"` : ""}
          ${options.pin ? 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6"' : ""}
          ${options.autocomplete ? `autocomplete="${esc(options.autocomplete)}"` : ""}>
      </label>
      ${options.help
        ? `<span class="field-help">${esc(options.help)}</span>`
        : ""}
    </div>`;
  }

  function textareaField(label, name, value = "", max = 500) {
    return `<div class="field">
      <label>${esc(label)}
        <textarea name="${esc(name)}" data-max="${max}"
          placeholder="내용을 입력해주세요.">${esc(value)}</textarea>
      </label>
      <span class="char-count">
        ${Array.from(str(value)).length} / ${max}
      </span>
    </div>`;
  }

  function selectField(label, name, options, selected = "") {
    return `<div class="field">
      <label>${esc(label)}
        <select name="${esc(name)}">
          ${options.map(option => `
            <option value="${esc(option.value)}"
              ${str(option.value) === str(selected) ? "selected" : ""}>
              ${esc(option.label)}
            </option>
          `).join("")}
        </select>
      </label>
    </div>`;
  }

  function hidden(name, value) {
    return `<input type="hidden"
      name="${esc(name)}" value="${esc(value)}">`;
  }

  function form(name, fields, submitLabel = "저장") {
    return `<form class="form" data-form="${esc(name)}">
      ${fields}
      <div class="form-error" data-form-error></div>
      <div class="form-actions">
        <button type="submit" class="button button-primary">
          ${esc(submitLabel)}
        </button>
      </div>
    </form>`;
  }

  function visibilityField(value = "PUBLIC") {
    return selectField("영상 공개 범위", "visibility", [
      { value: "MEMBERS", label: "회원 공개" },
      { value: "PUBLIC", label: "전체 공개" }
    ], value === "PUBLIC" ? "PUBLIC" : "MEMBERS");
  }

  function videoFields(video = {}) {
    return field("YouTube URL", "youtube_url",
      video.youtube_url, { type: "url", max: 2048 }) +

      field("외부 링크", "external_url",
        video.external_url, {
          type: "url",
          max: 2048,
          help: "YouTube 또는 외부 링크 중 하나 이상 입력해주세요."
        }) +

      textareaField("메모", "memo", video.memo, 500) +
      visibilityField(video.visibility);
  }

  function validateForm(data, element) {
    element.querySelectorAll("[data-max]").forEach(input => {
      if (Array.from(input.value).length > num(input.dataset.max)) {
        throw new Error(`${input.dataset.max}자 이내로 입력해주세요.`);
      }
    });

    if ("pin_confirm" in data && data.pin !== data.pin_confirm) {
      throw new Error("PIN 확인이 일치하지 않습니다.");
    }

    if (
      "new_pin_confirm" in data &&
      data.new_pin !== data.new_pin_confirm
    ) {
      throw new Error("새 PIN 확인이 일치하지 않습니다.");
    }

    if (
      data.new_pin === "000000" ||
      (
        element.dataset.form === "register" &&
        data.pin === "000000"
      )
    ) {
      throw new Error("초기 PIN과 다른 PIN을 설정해주세요.");
    }

    if ("youtube_url" in data) {
      data.youtube_url = str(data.youtube_url).trim();
      data.external_url = str(data.external_url).trim();

      if (!data.youtube_url && !data.external_url) {
        throw new Error("영상 링크를 하나 이상 입력해주세요.");
      }

      if (
        data.youtube_url &&
        (!safeUrl(data.youtube_url) || !youtubeId(data.youtube_url))
      ) {
        throw new Error("YouTube 영상 주소를 확인해주세요.");
      }

      if (data.external_url && !safeUrl(data.external_url)) {
        throw new Error("외부 링크 주소를 확인해주세요.");
      }
    }

    if (
      data.return_date &&
      data.start_date &&
      data.return_date <= data.start_date
    ) {
      throw new Error("복귀일은 휴식일 이후여야 합니다.");
    }
  }

  /* ================================================
     06. LOGIN / REGISTER
  ================================================ */

  function openLogin(nickname = "") {
    showModal(`<div class="auth-panel">
      ${modalTitle("LOGIN", SITE_NAME)}
      ${form("login",
        field("닉네임", "nickname", typeof nickname==="string"?nickname:"", {
          required: true,
          max: 30,
          autocomplete: "username"
        }) +
        field("PIN", "pin", "", {
          type: "password",
          required: true,
          pin: true,
          autocomplete: "current-password"
        }),
        "로그인"
      )}
      <div class="auth-footer">
        ${button("최초 PIN 설정", "register", "", "button-ghost")}
      </div>
    </div>`);
  }

  function openRegister(invite = null) {
    showModal(`<div class="auth-panel">
      ${modalTitle("회원가입", invite ? "개인 초대로 가입합니다. 새 PIN을 설정해주세요." : "관리자가 발급한 초대코드를 입력해주세요.")}
      ${form("register",
        field("닉네임", "nickname", invite?.nickname || "", {
          required: true, max: 30, readonly: Boolean(invite)
        }) +
        field("초대코드", "invite_code", invite?.invite_code || "", {
          required: true, autocomplete: "off", readonly: Boolean(invite),
          help: "관리자가 발급한 16자리 영문·숫자 초대코드를 입력해주세요."
        }) +
        field("새 PIN", "pin", "", {
          required: true, pin: true, type: "password"
        }) +
        field("새 PIN 확인", "pin_confirm", "", {
          required: true, pin: true, type: "password"
        }),
        "PIN 설정"
      )}
      <div class="auth-footer">
        ${button("로그인으로 돌아가기", "login", "", "button-ghost")}
      </div>
    </div>`);
  }

  function openChangePin() {
    showModal(
      modalTitle("CHANGE PIN") +
      form("changePin",
        field("현재 PIN", "current_pin", "", {
          type: "password", pin: true, required: true
        }) +
        field("새 PIN", "new_pin", "", {
          type: "password", pin: true, required: true
        }) +
        field("새 PIN 확인", "new_pin_confirm", "", {
          type: "password", pin: true, required: true
        }),
        "PIN 변경"
      )
    );
  }

  /* ================================================
     07. STATUS DISPLAY
  ================================================ */

  const STATUS = {
    SUBMITTED: ["check", "제출 확인 · 정상/지각 미상", "#bcbcbc"],
    ON_TIME: ["check", "완료", "#50E35B"],
    LATE: ["check", "지각", "#E7A66B"],
    INCOMPLETE: ["x", "미완료", "#626262"],
    PAUSED: ["moon", "휴식", "#9A8CD4"],
    WITHDRAWN: ["minus", "탈퇴", "#444444"],
    NOT_MEMBER: ["minus", "집계 제외", "#444444"],
    FUTURE: ["minus", "예정", "#444444"],
    UNKNOWN: ["minus", "기록 없음", "#444444"],
    REVIEW: ["alert", "확인 필요", "#E7A66B"]
  };

  function statusMark(value) {
    const status = Object.hasOwn(STATUS, value)
      ? value : "UNKNOWN";

    const item = STATUS[status];

    return `<span class="status-mark"
      data-status="${status}"
      style="color:var(--status-mark-color,${item[2]});background:#171717"
      title="${item[1]}" aria-label="${item[1]}">
      ${icon(item[0], 18)}
    </span>`;
  }

  function activityBadge(value) {
    const labels = {
      ACTIVE: "활동 중",
      PAUSED: "휴식",
      WITHDRAWN: "탈퇴"
    };

    return `<span class="activity-status ${esc(str(value).toLowerCase())}">
      ${esc(labels[value] || value || "확인 필요")}
    </span>`;
  }

  function legend(includeExcluded = true) {
    return `<div class="status-legend">
      ${["ON_TIME", "LATE", "INCOMPLETE", "PAUSED", ...(includeExcluded ? ["NOT_MEMBER"] : [])]
        .map(key => `<span class="legend-item">
          ${statusMark(key)}${STATUS[key][1]}
        </span>`).join("")}
    </div>`;
  }

  function stat(label, value, cls = "") {
    return `<div class="stat-card">
      <span class="stat-label">${esc(label)}</span>
      <strong class="stat-value ${cls}"
        ${cls === "green" ? 'style="color:#50E35B"' : ""}>
        ${esc(value)}
      </strong>
    </div>`;
  }

  /* ================================================
     08. VIDEO CARD
  ================================================ */

  function rememberVideos(videos) {
    arr(videos).forEach(video => {
      if (video?.video_id) {
        S.videos.set(str(video.video_id), video);
      }
    });
  }

  function likeButton(type, item) {
    const id = type === "video"
      ? item.video_id : item.comment_id;

    return `<button type="button"
      class="like-button ${item.liked_by_me ? "liked" : ""}"
      data-action="like" data-kind="${type}"
      data-id="${esc(id)}"
      data-liked="${item.liked_by_me ? "true" : "false"}"
      aria-pressed="${item.liked_by_me ? "true" : "false"}"
      aria-label="좋아요">
      ${icon("heart", 17)}
      <span>${num(item.like_count)}</span>
    </button>`;
  }

  function visibilityIcon(value) {
    const isPublic = value === "PUBLIC";

    return `<span class="visibility-icon ${isPublic ? "" : "members"}"
      title="${isPublic ? "전체 공개" : "회원 공개"}">
      ${icon(isPublic ? "globe" : "lock", 13)}
    </span>`;
  }

  function videoCard(video, own = false, compactCard = false) {
    const id = esc(video.video_id);
    const type = videoType(video);
    const image = thumbnail(video);

    const duration = metadataFresh(video)
      ? durationLabel(video.duration) : "";

    return `<article class="video-card ${type}" data-type="${type}"
      ${S.memberToken && video.visibility !== "PUBLIC" ? "data-member-video" : ""}>
      <div class="video-card-header">
        <button type="button"
          class="video-nickname ${type} button-ghost"
          style="border:0;padding:0;background:transparent"
          data-action="openMember"
          data-id="${esc(video.member_id)}">
          ${memberProfile(video.member_id,video.nickname)}
        </button>
        <span class="video-type ${type}">${type==="assignment"?"과제 영상":"연습 영상"}</span>
      </div>

      <button type="button" class="video-thumbnail"
        data-action="openVideo" data-id="${id}"
        aria-label="${esc(videoTitle(video))}">

        ${image
          ? `<img src="${esc(image)}" alt=""
              loading="lazy" referrerpolicy="no-referrer">`
          : `<span class="thumbnail-placeholder">
              ${icon("play", 26)}
              ${video.youtube_url || video.is_youtube ? "YOUTUBE" : video._compactList || compactCard ? "VIDEO" : "EXTERNAL LINK"}
            </span>`}

        <span class="play-overlay">
          <span class="play-icon">${icon("play", 20)}</span>
        </span>

        ${duration
          ? `<span class="video-duration">${esc(duration)}</span>`
          : ""}
      </button>

      <div class="video-card-body"
        data-action="openVideo" data-id="${id}">
        <strong class="video-title">${esc(videoTitle(video))}</strong>

        ${video.song_title && video.song_title!==videoTitle(video)
          ? `<span class="video-song">${esc(video.song_title)}</span>`
          : ""}

        ${video.artist
          ? `<span class="video-artist">${esc(video.artist)}</span>`
          : ""}

        ${!compactCard && video.memo
          ? `<span class="video-memo">${esc(video.memo)}</span>${Array.from(str(video.memo)).length>48||str(video.memo).includes("\n")
            ?button("메모 더 보기","openVideo",idAttr(video.video_id),"video-memo-more button-small button-ghost"):""}`
          : ""}

        ${own
          ? `<div class="button-group" style="margin-top:auto">
              ${button("수정", "editVideo", idAttr(video.video_id), "button-small")}
              ${button("삭제", "deleteVideo", idAttr(video.video_id), "button-small button-danger")}
            </div>`
          : ""}
      </div>

      <div class="video-card-footer">
        <span class="video-date">${esc(dateLabel(video.created_at))}</span>
        <div class="video-meta">
          ${visibilityIcon(video.visibility)}
          ${S.readOnly ? "" : likeButton("video", video)}
          ${compactCard && Number.isSafeInteger(video.comment_count) ? `<span class="muted small" aria-label="댓글 ${video.comment_count}개">💬 ${video.comment_count}</span>` : ""}
        </div>
      </div>
    </article>`;
  }

  function videoGrid(videos, own = false, compactCard = false) {
    return videos.length
      ? `<div class="video-grid">
          ${videos.map(v => videoCard(v, own, compactCard)).join("")}
        </div>`
      : empty("등록된 영상이 없습니다.");
  }

  /* ================================================
     09. HOME
  ================================================ */

  function memberStatus(m) {
    return m.display_status ||
      m.submission_status ||
      m.completion_status ||
      (
        m.activity_status === "PAUSED"
          ? "PAUSED" : m.status || (m.completed === true ? "SUBMITTED" : "")
      ) || "UNKNOWN";
  }

  let homeSnapshot = null;
  let homeRenderedVersion = -1;
  let homeRequest = 0;
  let homeBlocks = {};

  const homeSummaryKey="jrock_home_monthly_public_v1";
  function storeHomeSummary(data) {
    const {year,month,completed_members:completed,total_members:total}=data;
    if(![year,month,completed,total].every(Number.isInteger)||completed<0||total<completed)return;
    try{
      localStorage.setItem(homeSummaryKey,JSON.stringify({period:year+"-"+String(month).padStart(2,"0"),completed,total,savedAt:Date.now()}));
    }catch(error){ /* Optional browser storage. */ }
  }

  function showHomePreview() {
    const period=today().slice(0,7);
    const month=new Date(period+"-01T00:00:00Z").toLocaleString("en",{month:"long",year:"numeric",timeZone:"UTC"}).toUpperCase();
    const summary=window.CONFIG.savedHomeSummary?.();
    app.innerHTML=`<section class="home-preview">
      <span class="eyebrow">MONTHLY CHALLENGE</span>
      <h1 class="monthly-title">${esc(month)}</h1>
      <div class="monthly-summary"><span class="muted small">월간 과제 완료 현황</span>
        <span role="status" data-edge-home-summary>${summary?`<strong data-saved-home>${summary.completed} / ${summary.total}</strong> <small class="muted"> · ${esc(summary.asOf)} 기준 · 갱신 중</small>`:"현황 확인 중…"}</span>
      </div>
      <div data-edge-home-stats></div>
    </section>`;
  }

  // Public-only, transient preview. Never populate authenticated caches or permissions.
  const memberPreviewPending = new Map();
  function memberPublicPreview(route, query) {
    if (!S.memberToken || S.adminToken || S.readOnly) return Promise.resolve(null);
    const authVersion=S.authVersion;
    const url=new URL("https://jrock-api.lixooxila.workers.dev/api/"+route);
    for(const [k,v] of Object.entries(query)) if(v!=="" && v!=null) url.searchParams.set(k,String(v));
    const key=JSON.stringify([authVersion,url.href]);
    if(memberPreviewPending.has(key))return memberPreviewPending.get(key);
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),1500);
    const task=fetch(url,{credentials:"omit",cache:"no-store",signal:controller.signal})
      .then(r=>r.ok?r.json():null).then(x=>S.authVersion===authVersion&&x?.ok===true?x:null)
      .catch(()=>null).finally(()=>{clearTimeout(timer);memberPreviewPending.delete(key);});
    memberPreviewPending.set(key,task);return task;
  }
  function publicPreviewMarkup(markup){return `<div role="status" class="muted small">공개 데이터 미리보기 · 회원 정보 갱신 중…</div><div inert>${markup}</div>`;}
  async function refreshEdgeHomePreview(version) {
    if (S.memberToken || S.adminToken || S.readOnly) return;
    const period = today().slice(0,7);
    const cache = cacheGeneration;
    const generation = readGenerations.get("home") || 0;
    const target = app.querySelector("[data-edge-home-summary]");
    if (!target) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    try {
      const response = await fetch("https://jrock-api.lixooxila.workers.dev/api/read-home?period=" + encodeURIComponent(period), {
        credentials:"omit", cache:"no-store", signal:controller.signal
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.ok !== true || data.period !== period || !Number.isSafeInteger(data.completed) ||
          !Number.isSafeInteger(data.total) || data.completed < 0 || data.total < data.completed) return;
      if (S.memberToken || S.adminToken || S.readOnly || S.page !== "home" || version !== S.pageVersion || cache !== cacheGeneration ||
          generation !== (readGenerations.get("home") || 0) || today().slice(0,7) !== period ||
          app.querySelector("[data-edge-home-summary]") !== target) return;
      target.innerHTML = `<strong>${data.completed} / ${data.total}</strong> <small class="muted"> · 갱신 중</small>`;
      const bundle=data.bundle;
      if(bundle && Array.isArray(bundle.home?.members) && Array.isArray(bundle.profiles) && revisionKeys.every(k=>typeof bundle.revisions?.[k]==="string")){
        // Only render the edge preview while the original GAS request is pending.
        // Full public cards are accepted only when the server enables the fence.
        if(!revisions){revisions=Object.fromEntries(revisionKeys.map(k=>[k,bundle.revisions[k]]));lastRevisionCheck=Date.now();installPublicProfiles(bundle.profiles);}
        const cards=bundle.recent_videos;
        if(Array.isArray(cards)&&cards.length<=12&&cards.every(v=>v.visibility==='PUBLIC'&&typeof v.video_id==='string')){
          const full={...bundle.home,recent_videos:cards};
          seedMemberFilter(bundle.filter_members);
          drawHome(full,version);homeSnapshot=full;storeHomeSummary(full);
          // Do not seed long-lived VIDEO caches from the edge snapshot.
          return true;
        }
        drawHome({...bundle.home,recent_videos:[],edgePending:true},version);
        return false;
      }
      const s=data.stats, panel=app.querySelector("[data-edge-home-stats]");
      if(panel && s && [s.on_time,s.late,s.paused,s.incomplete,s.review].every(n=>Number.isSafeInteger(n)&&n>=0) && s.on_time+s.late===data.completed && s.incomplete+s.review+data.completed===data.total){
        panel.innerHTML=`<div class="stats-grid">${stat("완료",s.on_time,"green")}${stat("지각",s.late,"late")}${stat("미완료",s.incomplete)}${stat("휴식",s.paused,"paused")}</div>`;
      }

    } catch (error) { /* GAS remains the authoritative fallback. */ }
    finally { clearTimeout(timer); }
  }

  async function refreshHome(version = S.pageVersion) {
    const request = ++homeRequest;
    const cache = cacheGeneration;
    const generation = readGenerations.get("home") || 0;
    try {
      const data = await read("home");
      if (request !== homeRequest || version !== S.pageVersion || cache !== cacheGeneration || generation !== (readGenerations.get("home") || 0)) return;
      if (!data || !Array.isArray(data.members)) {
        invalidateReads(["home"],true);
        throw new Error("HOME 응답 형식이 올바르지 않습니다.");
      }
      drawHome(data, version);
      homeSnapshot = data;
      storeHomeSummary(data);
      seedVideoPageFromHome(data);
    } catch (error) {
      if (request === homeRequest && version === S.pageVersion && (homeRenderedVersion !== version || !homeSnapshot)) throw error;
    }
  }

  async function homePage(version) {
    if(!homeSnapshot){
      showHomePreview();
      const authVersion=S.authVersion;
      if(S.memberToken&&!S.adminToken&&!S.readOnly){
        const target=app.querySelector("[data-edge-home-summary]");
        void memberPublicPreview("read-home",{period:today().slice(0,7)}).then(x=>{
          if(!x||!target?.isConnected||version!==S.pageVersion||authVersion!==S.authVersion||!Number.isSafeInteger(x.completed)||!Number.isSafeInteger(x.total))return;
          target.innerHTML=`<strong>${x.completed} / ${x.total}</strong> <small class="muted"> · 회원 정보 갱신 중</small>`;
          const cards=x.bundle?.recent_videos;
          if(Array.isArray(cards)&&cards.length<=12&&cards.every(v=>v.visibility==="PUBLIC")){
            const panel=app.querySelector("[data-edge-home-stats]");
            if(panel)panel.innerHTML=publicPreviewMarkup(videoGrid(cards,false,true));
          }
        });
        return refreshHome(version);
      }
      const complete=await refreshEdgeHomePreview(version);
      if(version!==S.pageVersion||authVersion!==S.authVersion||S.page!=="home")return;
      if(complete)return;
      return refreshHome(version);
    }
    const cached = hasCachedRead("home");
    perfPhase(cached ? "home:snapshot-hit" : "home:snapshot-stale");
    drawHome(cached ? homeSnapshot : {...homeSnapshot,recent_videos:[],members:homeSnapshot.members.map(member=>({...member,practice_count:undefined}))},version);
    if (!cached) void refreshHome(version);
  }

  function drawHome(data, version) {
    perfPhase("home:html:start");
    const fresh = homeRenderedVersion !== version;

    const members = arr(data.members).filter(
      m => m.activity_status !== "WITHDRAWN"
    );

    const videos = arr(data.recent_videos);
    rememberVideos(videos);

    const year = num(data.year) || num(today().slice(0, 4));
    const monthNumber = num(data.month) || num(today().slice(5, 7));

    const month = new Date(year, monthNumber - 1, 1)
      .toLocaleString("en", { month: "long" })
      .toUpperCase();

    const onTime = num(data.on_time_members ??
      members.filter(m => memberStatus(m) === "ON_TIME").length);

    const late = num(data.late_members ??
      members.filter(m => memberStatus(m) === "LATE").length);

    const paused = num(data.paused_members ??
      members.filter(m => memberStatus(m) === "PAUSED").length);

    const incomplete = num(data.incomplete_members ??
      members.filter(m => memberStatus(m) === "INCOMPLETE").length);

    const completed = num(data.completed_members ?? onTime + late);
    const total = num(data.total_members ?? members.length - paused);

    const rate = clamp(
      data.completion_rate ??
      (total ? completed / total * 100 : 0)
    );

    const markup = `
      <section class="home-hero" data-home-block="summary">
        <span class="eyebrow">MONTHLY CHALLENGE</span>
        <h1 class="monthly-title">${esc(month)} ${year}</h1>

        <details id="monthlyCompletion" ${S.homeCompletionOpen ? "open" : ""}>
        <summary class="monthly-summary">
          <span>
            <span class="muted small">월간 과제 완료 현황</span>
            <strong class="monthly-member-count">${completed} / ${total} MEMBERS</strong>
          </span>
          <strong class="completion-rate"
            style="color:#50E35B">${Number(rate.toFixed(1))}%</strong>
        </summary>

        <div class="progress-track">
          <div class="progress-fill"
            style="width:${rate}%;background:#50E35B"></div>
        </div>

        <div class="stats-grid">
          ${stat("완료", onTime, "green")}
          ${stat("지각", late, "late")}
          ${stat("미완료", incomplete)}
          ${stat("휴식", paused, "paused")}
        </div>
        </details>
      </section>

      <section class="panel" data-home-block="members">
        <details id="homeMembers" ${S.homeMembersOpen ? "open" : ""}>
        <summary class="home-members-summary">ACTIVITY <span class="muted small">이달의 활동 현황</span></summary>
        <div id="homeMembersBody"></div>
        <div class="home-archive-action">${button("과거 달 보기","homeArchive","","button-small button-outline")}</div>
        </details>
      </section>

      ${section("이달의 과제곡", `
        <details id="homeChallenges">
          <summary class="expand-button"
            style="display:flex;align-items:center;justify-content:center;cursor:pointer">
            과제곡 목록 보기
          </summary>

          <div id="homeChallengesBody"></div>
        </details>
      `)}

      ${section("RECENT VIDEOS", data.edgePending ? `<p class="muted" role="status">영상 확인 중…</p>` : videoGrid(videos,false,true),
        button("전체 보기", "goVideo", "", "button-small button-outline")
      ).replace("<section ", "<section data-home-videos ")}
    `;
    perfPhase("home:html:end");
    const values = {
      summary: JSON.stringify([year,monthNumber,completed,total,rate,onTime,late,incomplete,paused]),
      members: JSON.stringify(members),
      challenges: JSON.stringify([year,monthNumber,members.map(({practice_count,...member})=>member)]),
      videos: JSON.stringify([Boolean(data.edgePending),videos])
    };
    const changed = key => fresh || values[key] !== homeBlocks[key];
    perfPhase("home:dom:start");
    if (fresh) {
      app.innerHTML = markup;
    } else if (Object.keys(values).some(changed)) {
      const next = document.createElement("template");
      next.innerHTML = markup;
      for (const [key, selector] of Object.entries({
        summary:"[data-home-block=summary]", members:"[data-home-block=members]",
        challenges:".section:has(#homeChallenges)", videos:"[data-home-videos]"
      })) {
        if (!changed(key)) continue;
        const oldBlock=app.querySelector(selector), newBlock=next.content.querySelector(selector);
        const oldDetails=oldBlock.querySelector("details"), newDetails=newBlock.querySelector("details");
        if(oldDetails&&newDetails)newDetails.open=oldDetails.open;
        oldBlock.replaceWith(newBlock);
      }
    }
    perfPhase("home:dom:end");
    perfPhase("home:listeners:start");
    if (changed("summary")) $("monthlyCompletion").addEventListener("toggle", event => {
      if (event.currentTarget.isConnected) S.homeCompletionOpen = event.currentTarget.open;
    });
    const memberPanel=$("homeMembers"),challengePanel=$("homeChallenges");
    const mountMembers=()=>{if(!memberPanel.open||memberPanel.dataset.loaded)return;memberPanel.dataset.loaded="yes";$("homeMembersBody").innerHTML=`        <div class="member-grid">
          ${members.map(m => {
            const count=m.practice_count;
            const period=`data-year="${year}" data-month="${monthNumber}"`;
            const known=Number.isInteger(count)&&count>=0;
            const practiceLabel=known?`연습 ${count}개`:"연습 확인 중";
            return `<article class="member-card home-activity-card${S.memberId===str(m.member_id)?" home-activity-mine":""}">
              <button type="button" class="home-activity-profile" data-action="openMember" ${idAttr(m.member_id)} ${period}>
                ${statusMark(memberStatus(m))}${activityMemberName(m)}
              </button>
              <button type="button" class="home-practice-count" data-practice-count ${known&&count>0?`data-action="relatedVideos" data-type="practice" data-song="${esc(m.nickname)} · 이달의 연습 영상" ${idAttr(m.member_id)} ${period}`:"disabled"}>
                ${icon("play",14)}<span>${practiceLabel}</span>
              </button>
            </article>`;
          }).join("")}
        </div>
        <div style="margin-top:14px">${legend(false)}</div>
`;};
    const mountChallenges=()=>{if(!challengePanel.open||challengePanel.dataset.loaded)return;challengePanel.dataset.loaded="yes";$("homeChallengesBody").innerHTML=`          <div class="challenge-list"
            style="margin-top:10px;max-height:360px;overflow:auto">
            ${members.map(m => {
              const song = m.song_title || m.challenge?.song_title;
              const artist = m.artist || m.challenge?.artist;

              if (!song) return "";

              return `<div class="challenge-row">
                <button type="button" class="comment-action truncate"
                  data-action="openMember" ${idAttr(m.member_id)}>
                  ${memberProfile(m.member_id,m.nickname,"xs")}
                </button>

                <button type="button" class="challenge-song"
                  style="background:none;border:0;text-align:left;padding:0"
                  data-action="relatedVideos"
                  ${idAttr(m.member_id)}
                  data-year="${year}"
                  data-month="${monthNumber}"
                  data-song="${esc(song)}">
                  ${esc(song)}
                </button>

                <span class="challenge-artist">${esc(artist)}</span>
                ${statusMark(memberStatus(m))}
              </div>`;
            }).join("") || empty("등록된 과제곡이 없습니다.")}
          </div>
`;};
    if (changed("members")) {
      memberPanel.addEventListener("toggle",()=>{if(memberPanel.isConnected){S.homeMembersOpen=memberPanel.open;mountMembers();}});
      mountMembers();
    }
    if (changed("challenges")) {
      challengePanel.addEventListener("toggle",mountChallenges);
      mountChallenges();
    }
    homeRenderedVersion = version;
    homeBlocks = values;
    perfPhase("home:listeners:end");
  }

  /* ================================================
     10. VIDEO PAGE / FILTERS
  ================================================ */

  function openHomeArchive() {
    const current=today().slice(0,7);
    const [year,month]=current.split("-").map(Number);
    const latest=new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7);
    const version=showModal(modalTitle("과거 달 보기")+
      `<div class="home-archive-controls"><label>연월 <input id="homeArchivePeriod" type="month" max="${latest}" value="${latest}"></label>
      ${button("현재 달 보기","closeModal","","button-small button-outline")}</div><div id="homeArchiveBody"></div>`);
    const input=$("homeArchivePeriod"),body=$("homeArchiveBody");
    let selection=0;
    async function load() {
      const period=input.value,seq=++selection;
      if(!/^\d{4}-\d{2}$/.test(period)||period>=current){
        body.innerHTML=empty("현재 달 이전의 연월을 선택하세요.");
        return;
      }
      const [selectedYear,selectedMonth]=period.split("-").map(Number);
      if(selectedMonth<1||selectedMonth>12)return;
      body.innerHTML=loading();
      try {
        const yearly=await read("yearly",{year:selectedYear});
        if(version!==S.modalVersion||seq!==selection||!body.isConnected)return;
        const rows=list(yearly,"members").map(member=>({member,month:monthData(member,selectedMonth)}))
          .filter(({month})=>!month.before_join&&(month.had_membership||month.eligible||month.assignment_count||month.challenge_id));
        const eligible=rows.filter(({month})=>month.eligible);
        const completed=eligible.filter(({month})=>month.completed||["ON_TIME","LATE"].includes(month.submission_status));
        body.innerHTML=rows.length?
          `<p>${esc(period)} · 과제 완료 ${completed.length} / ${eligible.length}</p>
          <ul class="home-archive-list">${rows.map(({member,month})=>
            `<li>${statusMark(monthStatus(month))}<div>${activityMemberName(member)}
            ${month.song_title?`<small>${esc(month.song_title)}${month.artist?` · ${esc(month.artist)}`:""}</small>`:""}</div>
            ${month.assignment_count?button("과제 영상","relatedVideos",idAttr(member.member_id)+` data-year="${selectedYear}" data-month="${selectedMonth}"`,"button-small"):""}</li>`).join("")}</ul>`+
          legend(true):empty("선택한 달의 활동 기록이 없습니다.");
      }catch(error){if(version===S.modalVersion&&seq===selection)body.innerHTML=errorHtml(error);}
    }
    input.addEventListener("change",load);
    void load();
  }

  function yearOptions(selected, includeAll = false) {
    const current = num(today().slice(0, 4));

    const years = Array.from(
      { length: current - 1899 },
      (_, i) => current - i
    );

    return (includeAll
      ? '<option value="">전체 연도</option>'
      : "") +

      years.map(year => `<option value="${year}"
        ${num(selected) === year ? "selected" : ""}>
        ${year}
      </option>`).join("");
  }

  // 조회한 영상 목록과 페이지는 같은 탭의 현재 로그인 상태에서 재사용한다.
  const videoIndexCache = new Map();
  const videoListingCache = new Map();
  const VIDEO_SEARCH_DEBOUNCE_MS = 500;
  let videoFilters = {paged:1,compact:1};
  let videoSearchTimer = null;
  const normalizedVideoSearch = value => str(value).normalize("NFKC").trim();
  const VIDEO_INDEX_MUTATIONS = new Set([
    "addAssignment", "addPractice", "updateVideo", "deleteVideo", "saveChallenge",
    "adminCreateMember", "adminRenameMember", "adminWithdrawMember", "adminRejoinMember", "adminMoveAssignment", "adminClearCache"
  ]);

  function clearVideoIndex() {
    videoIndexCache.clear();
    videoListingCache.clear();
  }

  function videoFilterEntries(filters) {
    return Object.entries(filters).filter(([, value]) => value !== "")
      .sort(([a],[b]) => a.localeCompare(b));
  }

  function videoIndexKey(action, filters) {
    return JSON.stringify([action,videoFilterEntries(filters)]);
  }

  // Public archive only. Never send credentials or mix GAS and edge cursors.
  async function readArchivePage(query) {
    const cursor=String(query.cursor||"");
    const edgeCursor=cursor.startsWith("edge:");
    if(S.memberToken||S.adminToken||S.readOnly||(cursor&&!edgeCursor))return read("videos",query);
    const auth=S.authVersion, generation=readGenerations.get("videos")||0;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),1800);
    try {
      const url=new URL("https://jrock-api.lixooxila.workers.dev/api/read-videos");
      for(const k of ["q","type","year","month","member_id"])if(query[k])url.searchParams.set(k,String(query[k]));
      if(edgeCursor)url.searchParams.set("cursor",cursor.slice(5));
      const response=await fetch(url,{credentials:"omit",cache:"no-store",signal:controller.signal});
      if(!response.ok)throw new Error("edge unavailable");
      const result=await response.json();
      if(result?.ok!==true||!Array.isArray(result.videos)||result.videos.length>12||
        !Number.isSafeInteger(result.total)||result.total<result.videos.length||typeof result.next_cursor!=="string"||
        !result.videos.every(v=>v?.visibility==="PUBLIC"&&typeof v.video_id==="string"))throw new Error("edge response invalid");
      if(auth!==S.authVersion||generation!==(readGenerations.get("videos")||0))throw new Error("영상 정보가 변경되었습니다.");
      return {...result,next_cursor:result.next_cursor?"edge:"+result.next_cursor:""};
    }catch(error){
      if(auth!==S.authVersion||generation!==(readGenerations.get("videos")||0))throw error;
      if(edgeCursor)throw new Error("영상 목록을 갱신하려면 필터를 다시 선택해주세요.");
      return read("videos",query);
    }finally{clearTimeout(timer);}
  }

  function readVideoIndex(action, filters = {}) {
    const key = videoIndexKey(action,filters);
    const cached=videoIndexCache.get(key);
    if(useCachedRead(cached,action))return cached.request;
    if(cached){videoIndexCache.delete(key);videoListingCache.delete(key);}
    if (videoIndexCache.size >= 64) { const oldest=videoIndexCache.keys().next().value; videoIndexCache.delete(oldest); videoListingCache.delete(oldest); }
    const query=Object.fromEntries(videoFilterEntries(filters));
    if(action==="videos"&&String(query.paged)==="1"&&!query.cursor&&!videoIndexReadyForMembers())query.include_members=1;
    // Sort the final parameters as config.js does for the early request.
    const ordered=Object.fromEntries(videoFilterEntries(query));
    const request = (action==="videos"?readArchivePage(ordered):read(action,ordered)).then(result=>{
      if(videoIndexCache.get(key)?.request===request){videoIndexCache.get(key).ready=true;if(action==="videos")seedMemberFilter(result?.filter_members);}
      return result;
    }).catch(error => {
      if (videoIndexCache.get(key)?.request === request) videoIndexCache.delete(key);
      throw error;
    });
    videoIndexCache.set(key, {request,until:Date.now()+FIVE_MINUTES});
    return request;
  }

  function videoIndexReadyForMembers(){return useCachedRead(videoIndexCache.get(videoIndexKey("members",{})),"members");}
  function seedMemberFilter(rows){
    if(!Array.isArray(rows)||!rows.every(m=>typeof m?.member_id==="string"&&typeof m.nickname==="string"&&typeof m.activity_status==="string")||videoIndexReadyForMembers())return;
    videoIndexCache.set(videoIndexKey("members",{}),{request:Promise.resolve(rows),ready:true,until:Date.now()+FIVE_MINUTES});
  }
  function seedVideoPageFromHome(data) {
    seedMemberFilter(data.filter_members);
    const {video_paging:paging,recent_videos:videos}=data;
    if(!Array.isArray(videos)||!Number.isInteger(paging?.total)||paging.total<videos.length||
      typeof paging.next_cursor!=="string"||videos.length!==Math.min(12,paging.total)||
      Boolean(paging.next_cursor)!==(paging.total>12))return;
    const key=videoIndexKey("videos",{paged:1,compact:1});
    if(useCachedRead(videoIndexCache.get(key),"videos"))return;
    videoListingCache.delete(key);
    videoIndexCache.set(key,{request:Promise.resolve({videos,...paging}),ready:true,until:Date.now()+FIVE_MINUTES});
  }

  function videoIndexReady(filters) {
    const entry=videoIndexCache.get(videoIndexKey("videos",filters));
    return entry?.ready && useCachedRead(entry,"videos");
  }

  function afterPrimaryPaint(run) {
    const connection=navigator.connection;
    if(connection?.saveData||["slow-2g","2g"].includes(connection?.effectiveType))return;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(typeof requestIdleCallback==="function")requestIdleCallback(run,{timeout:300});
      else setTimeout(run,50);
    }));
  }

  function prefetchVideoFromHome(version) {
    afterPrimaryPaint(()=>{
      if(version!==S.pageVersion||S.page!=="home"||document.hidden||dialog.open||S.writing)return;
      // HOME already supplies the unfiltered first page. Do not execute a
      // remembered search/filter in the background before the user enters VIDEO.
      if(videoFilters.q||videoFilters.type||videoFilters.year||videoFilters.month||videoFilters.member_id)return;
      void readVideoIndex("videos",videoFilters).catch(()=>{});
    });
  }

  async function videoPage(version) {
    app.innerHTML = heading(
      "VIDEO", "소모임의 과제 및 연습 영상 아카이브"
    ) + `
      <div class="video-search-row"><label for="videoSearch">영상 검색</label><input id="videoSearch" type="search" maxlength="200" autocomplete="off" placeholder="곡명, 아티스트, 영상 제목, 닉네임" value="${esc(videoFilters.q||"")}"></div>
      <div class="filter-bar" id="videoFilters">
        <select id="filterType" aria-label="영상 종류">
          <option value="">전체 영상</option>
          <option value="assignment">ASSIGNMENT</option>
          <option value="practice">PRACTICE</option>
        </select>

        <select id="filterYear" aria-label="연도">
          ${yearOptions("", true)}
        </select>

        <select id="filterMonth" aria-label="월">
          <option value="">전체 월</option>
          ${Array.from({length:12}, (_, i) =>
            `<option value="${i + 1}">${i + 1}월</option>`
          ).join("")}
        </select>

        <select id="filterMember" aria-label="회원">
          <option value="">전체 회원</option>
        </select>
      </div>

      <p class="result-count" id="videoCount"></p>
      <div id="videoResults">${videoIndexReady(videoFilters)?"":loading()}</div>
    `;

    $("filterType").value = videoFilters.type || "";
    $("filterYear").value = videoFilters.year || "";
    $("filterMonth").value = videoFilters.month || "";

    await filterVideos(videoFilters);
    if(version!==S.pageVersion)return;
    readVideoIndex("members").then(result => {
      if (version !== S.pageVersion) return;
      S.members = list(result,"members");
      $("filterMember").insertAdjacentHTML("beforeend",S.members.map(m =>
        `<option value="${esc(m.member_id)}">${esc(m.nickname)}${m.activity_status === "WITHDRAWN" ? " (탈퇴)" : ""}</option>`
      ).join(""));
      $("filterMember").value = videoFilters.member_id || "";
    }).catch(error => {
      if (version === S.pageVersion) toast("회원 필터: " + error.message,"error");
    });
  }

  async function filterVideos(savedFilters) {
    const target = $("videoResults");
    if (!target) return;

    const version = ++S.filterVersion;
    const pageVersion = S.pageVersion;

    try {
      const filters = savedFilters || {
        paged:1,compact:1,q: normalizedVideoSearch($("videoSearch")?.value),
        type: $("filterType")?.value || "",
        year: $("filterYear")?.value || "",
        month: $("filterMonth")?.value || "",
        member_id: $("filterMember")?.value || ""
      };
      videoFilters = filters;
      const key = videoIndexKey("videos",filters);
      if(!videoIndexReady(filters)) target.innerHTML=loading();
      let authoritativeDone=false;
      const previewAuth=S.authVersion, previewGeneration=readGenerations.get("videos")||0;
      if(!videoIndexReady(filters)&&S.memberToken&&!S.adminToken&&!S.readOnly){
        const query=Object.fromEntries(Object.entries(filters).filter(([k])=>["q","type","year","month","member_id"].includes(k)));
        void memberPublicPreview("read-videos",query).then(x=>{
          if(authoritativeDone||!target.isConnected||version!==S.filterVersion||pageVersion!==S.pageVersion||previewAuth!==S.authVersion||previewGeneration!==(readGenerations.get("videos")||0))return;
          if(Array.isArray(x?.videos)&&x.videos.length<=12&&x.videos.every(v=>v.visibility==="PUBLIC"))target.innerHTML=publicPreviewMarkup(videoGrid(x.videos,false,true));
        });
      }
      const result = await readVideoIndex("videos", filters).finally(()=>{authoritativeDone=true;});
      const current = () => version === S.filterVersion && pageVersion === S.pageVersion;
      if (!current()) return;

      const videos = list(result, "videos").map(v=>({...v,_compactList:filters.compact===1&&!Array.isArray(result)}));
      const pageSize = 12;
      const listing = videoListingCache.get(key) || {
        videos:videos.slice(0,pageSize), shown:pageSize, cursor:result?.next_cursor, total:Number.isInteger(result?.total)?result.total:videos.length
      };
      videoListingCache.set(key,listing);
      S.videos.clear();
      rememberVideos(listing.videos);
      $("videoCount").textContent = `${result?.total ?? videos.length} VIDEOS`;
      target.innerHTML = videoGrid(listing.videos,false,true);
      if (listing.cursor || listing.shown < videos.length) {
        const more = document.createElement("button");
        more.className = "button";
        more.textContent = "영상 더 보기";
        const prefetchNext = () => {
          const cursor=listing.cursor;
          if(!cursor||navigator.connection?.saveData||["slow-2g","2g"].includes(navigator.connection?.effectiveType))return;
          const prefetch=()=>{
            if(current()&&!document.hidden&&!S.writing&&videoListingCache.get(key)===listing&&listing.cursor===cursor){
              void readVideoIndex("videos",{...filters,cursor}).catch(()=>{});
            }
          };
          if(window.requestIdleCallback)window.requestIdleCallback(prefetch,{timeout:250});
          else setTimeout(prefetch,50);
        };
        more.onclick = async () => {
          more.disabled = true;
          perfPhase("video:more:handler");
          try {
            const page = listing.cursor ? await readVideoIndex("videos", {...filters,cursor:listing.cursor}) : null;
            if (!current() || videoListingCache.get(key)!==listing) return;
            const items = page ? list(page,"videos").map(v=>({...v,_compactList:filters.compact===1&&!Array.isArray(page)})) : videos.slice(listing.shown,listing.shown+pageSize);
            listing.cursor = page?.next_cursor;
            listing.shown += items.length;
            const shownIds=new Set(listing.videos.map(video=>str(video.video_id)));
            const newItems=items.filter(video=>{const id=str(video.video_id);if(shownIds.has(id))return false;shownIds.add(id);return true;});
            listing.videos.push(...newItems);
            rememberVideos(newItems);
            perfPhase("video:more:html:start");
            const markup=newItems.map(v=>videoCard(v,false,true)).join("");
            perfPhase("video:more:html:end");
            target.querySelector(".video-grid").insertAdjacentHTML("beforeend",markup);
            perfPhase("video:more:dom");
            if (!listing.cursor && (page || listing.shown >= videos.length)) more.remove();
            else prefetchNext();
          } catch (error) {
            if (current()) toast(error.message,"error");
          } finally { more.disabled = false; }
        };
        target.append(more);
        prefetchNext();
      }
    } catch (error) {
      if (
        version === S.filterVersion &&
        pageVersion === S.pageVersion
      ) {
        target.innerHTML = errorHtml(error);
      }
    }
  }

  async function openRelated(el) {
    const title = el.dataset.song || "RELATED VIDEOS";
    const query={
      member_id:el.dataset.id,
      year:el.dataset.year,
      month:el.dataset.month,
      type:el.dataset.type==="practice"?"practice":"assignment"
    };
    const currentHome=S.page==="home"&&homeSnapshot&&hasCachedRead("home")&&
      num(homeSnapshot.year)===num(query.year)&&num(homeSnapshot.month)===num(query.month);
    let cached;
    if(currentHome&&query.type==="practice"){
      const count=homeSnapshot.members.find(row=>str(row.member_id)===query.member_id)?.practice_count;
      const matching=list(homeSnapshot,"recent_videos").filter(video=>
        str(video.member_id)===query.member_id&&videoType(video)==="practice"&&
        num(video.year)===num(query.year)&&num(video.month)===num(query.month));
      if(count>0&&new Set(matching.map(video=>str(video.video_id))).size===count)cached=matching;
    }
    if(!cached){
      // A completed exact filtered list is reusable for either assignment or practice.
      const filters={...query,paged:1,compact:1};
      const key=videoIndexKey("videos",filters);
      const listing=videoListingCache.get(key);
      if(listing&&!listing.cursor&&listing.videos.length===listing.total&&videoIndexReady(filters))cached=listing.videos;
    }
    const version=showModal(modalTitle(title)+(cached?videoGrid(cached):hasCachedRead("videos",query)?"":loading()));
    try {
      const videos=cached||list(await read("videos",query),"videos");
      if(version!==S.modalVersion)return;
      rememberVideos(videos);
      if(!cached)modalContent.innerHTML=modalTitle(title)+videoGrid(videos);
    } catch(error) {
      modalError(error,version);
    }
  }

  /* ================================================
     11. YEARLY / MEMBER DETAIL
  ================================================ */

  function monthData(data, month) {
    const months = data.months || data.monthly || [];

    if (Array.isArray(months)) {
      const explicit = months.some(m => m?.month != null);

      return explicit
        ? months.find(m => num(m?.month) === month) || {}
        : months[month - 1] || {};
    }

    return months[month] || {};
  }

  function monthStatus(item) {
    return item.display_status ||
      item.submission_status ||
      item.status ||
      (item.completed === true ? "SUBMITTED" : "UNKNOWN");
  }

  function yearlyRate(data) {
    const eligible = data.eligible_months;
    const completed = data.completed_months;
    if (validCounts(data)) {
      return eligible ? (completed / eligible * 100).toFixed(1) + "%" : "대상 없음";
    }
    const rate = data.completion_rate ?? data.rate;
    return Number.isFinite(rate) && rate >= 0 && rate <= 100
      ? rate.toFixed(1) + "%" : "산출 불가";
  }

  function validCounts(data) {
    return Number.isInteger(data.eligible_months) && data.eligible_months >= 0 &&
      Number.isInteger(data.completed_months) && data.completed_months >= 0 &&
      data.completed_months <= data.eligible_months;
  }

  function yearlyTotals(members) {
    return members.reduce((total, m) => {
      total.eligible += num(m.eligible_months);
      total.completed += num(m.completed_months);

      if (
        m.is_former_member ||
        m.activity_status === "WITHDRAWN"
      ) total.former++;

      return total;
    }, {
      eligible: 0,
      completed: 0,
      former: 0
    });
  }

  function yearlyTable(members) {
    return `<div class="yearly-scroll">
      <table class="yearly-table">
        <thead>
          <tr>
            <th>MEMBER</th>
            ${Array.from({length:12}, (_, i) =>
              `<th>${i + 1}</th>`
            ).join("")}
            <th>RATE</th>
          </tr>
        </thead>
        <tbody>
          ${members.map(m => `
            <tr>
              <td>
                <button type="button" class="yearly-member"
                  data-action="openMember"
                  ${idAttr(m.member_id)}
                  data-year="${S.year}">
                  ${memberProfile(m.member_id,m.nickname,"xs")}
                </button>

                ${m.is_former_member ||
                  m.activity_status === "WITHDRAWN"
                  ? '<div class="former-member">FORMER MEMBER</div>'
                  : ""}
              </td>

              ${Array.from({length:12}, (_, i) =>
                `<td>${statusMark(
                  monthStatus(monthData(m, i + 1))
                )}</td>`
              ).join("")}

              <td class="yearly-rate"
                style="color:#50E35B">
                ${yearlyRate(m)}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>`;
  }

  async function yearlyPage(version) {
    const data = await read("yearly", { year: S.year });

    if (version !== S.pageVersion) return;

    const members = Array.isArray(data) ? data : data?.members;
    if (!Array.isArray(members) || members.some(m => !m || typeof m !== "object" || Array.isArray(m))) {
      throw new Error("연간 통계 응답의 회원 목록을 확인할 수 없습니다.");
    }
    const totals = yearlyTotals(members);
    const rate = members.every(validCounts)
      ? yearlyRate({ completed_months: totals.completed, eligible_months: totals.eligible })
      : "산출 불가";

    app.innerHTML = heading(
      "YEARLY", "회원별 연간 과제 완료 기록",
      `<div class="year-controls">
        <select id="yearSelector" aria-label="연도">
          ${yearOptions(S.year)}
        </select>
      </div>`
    ) +

    `<div class="stats-grid">
      ${stat("회원", members.length)}
      ${stat("탈퇴 회원", totals.former)}
      ${stat("완료", totals.completed, "green")}
      ${stat("완료율", rate, "green")}
    </div>` +

    (members.length
      ? yearlyTable(members)
      : empty("해당 연도의 기록이 없습니다.")) +

    `<div style="margin-top:16px">${legend()}</div>`;
  }

  function memberYearHtml(data) {
    return `<div class="month-grid">
      ${Array.from({length:12}, (_, i) => {
        const item = monthData(data, i + 1);

        return `<div class="month-card">
          <span class="month-label">${i + 1}월</span>
          ${statusMark(monthStatus(item))}
        </div>`;
      }).join("")}
    </div>`;
  }

  async function openMember(id, year = S.year) {
    const version = showModal(loading());

    try {
      // YEARLY has the exact same public annual statistics, without the
      // protected video list. Reuse only a currently valid, same-session read.
      const yearlyKey=readKey("yearly",{year:num(year)},"read");
      const yearlyEntry=publicReads.get(yearlyKey);
      const annual=useCachedRead(yearlyEntry,"yearly")?list(yearlyEntry.data,"members").find(m=>str(m.member_id)===str(id)):null;
      const result = annual ? cloneReadData(annual) : await read("member", {member_id:id,year});

      if (version !== S.modalVersion) return;

      const data = result.yearly || result;
      const profile = result.member || result;
      const videos = arr(result.videos || data.videos);

      rememberVideos(videos);

      modalContent.innerHTML =
        `<h2 class="modal-title">${memberProfile(id,profile.nickname || data.nickname || "MEMBER","lg")}</h2><p class="muted">${year}년 활동 기록</p>` +

        `<div class="row-between">
          ${activityBadge(profile.activity_status || data.activity_status)}
          <select id="memberYearSelector"
            data-member-id="${esc(id)}"
            aria-label="회원 기록 연도">
            ${yearOptions(year)}
          </select>
        </div>` +

        `<div class="stats-grid">
          ${stat("완료율", yearlyRate(data), "green")}
          ${stat("완료 월", num(data.completed_months))}
        </div>` +

        memberYearHtml(data) +

        `<details class="modal-section" id="memberVideos"><summary>${annual?"영상 보기":`영상 ${videos.length}개`}</summary><div></div></details>`;
      const detail=$('memberVideos');
      const fill=async()=>{
        if(!detail.open||detail.dataset.loaded)return;
        detail.dataset.loaded="pending";
        const body=detail.querySelector('div');
        try{
          let items=videos;
          if(annual){
            body.innerHTML=loading();
            const latest=await read("member",{member_id:id,year});
            if(version!==S.modalVersion||!detail.isConnected)return;
            items=arr(latest.videos||latest.yearly?.videos);
            rememberVideos(items);
            detail.querySelector('summary').textContent=`영상 ${items.length}개`;
          }
          body.innerHTML=videoGrid(items);detail.dataset.loaded="yes";
        }catch(error){if(version===S.modalVersion&&detail.isConnected){delete detail.dataset.loaded;body.innerHTML=errorHtml(error);}}
      };
      detail.addEventListener('toggle',()=>void fill());
    } catch (error) {
      modalError(error, version);
    }
  }

  /* ================================================
     12. MY PAGE
  ================================================ */

  function scheduleHtml(items) {
    return arr(items).length
      ? `<div class="scheduled-changes">
          ${items.map(item => `
            <div class="schedule-item">
              <span>${esc(item.effective_date)}</span>
              ${activityBadge(item.activity_status || item.status)}
            </div>
          `).join("")}
        </div>`
      : "";
  }

  function periodKey(p) {
    return `${num(p.year)}-${String(num(p.month)).padStart(2, "0")}`;
  }

  function currentPeriod() {
    return S.periods.find(
      p => periodKey(p) === today().slice(0, 7)
    ) || S.periods[0] || null;
  }

  function selectedPeriod(value) {
    return S.periods.find(p => periodKey(p) === value);
  }

  async function openProfileManager(quick=false){
    if(!S.memberToken||S.readOnly)return;
    const version=showModal(modalTitle(quick?"프로필 빠른 변경":"프로필 관리")+'<div id="profileEditor">'+loading()+'</div>');
    const root=$("profileEditor");
    const authVersion=S.authVersion;
    const request=scopedMemberRequest();
    try{
      await GrowthView.profileEditor(root,async(action,args)=>{
        if(action!=="growthSave")return request(action,args);
        if(S.writing||version!==S.modalVersion||authVersion!==S.authVersion)throw new Error("현재 저장할 수 없습니다.");
        S.writing=true;
        try{return await request(action,args);}finally{S.writing=false;setTimeout(flushRevisionRefresh,0);}
      },{quick,nickname:S.nickname});
    }catch(error){if(version===S.modalVersion)modalError(error,version);}
  }

  const myPageSummaryQuery=()=>({year:S.year,section:"summary",activity_summary:true});
  function warmMyPageSummary(event) {
    if(!S.memberToken||S.readOnly||S.writing||S.revalidating||document.hidden||navigator.connection?.saveData||
      ["slow-2g","2g"].includes(navigator.connection?.effectiveType)||S.page==="mypage")return;
    const link=event.target.closest?.('[data-page="mypage"]');
    if(!link)return;
    void member("myPage",myPageSummaryQuery()).catch(()=>{});
  }

  async function myPage(version) {
    if (!S.memberToken) {
      app.innerHTML = heading("MY PAGE") + `<div class="login-required">${icon("lock",28)}<p>로그인 후 이용할 수 있습니다.</p>${button("LOGIN","login","","button-primary")}</div>`;
      return;
    }
    const authVersion=S.authVersion;
    const active=()=>version===S.pageVersion&&authVersion===S.authVersion&&S.page==="mypage";
    // Lightweight summary first; expensive growth detail and video list never block it.
    const data=await member("myPage",myPageSummaryQuery());
    if(!active())return;
    let current=data,canSubmit=false,canReadRank=false,ownType=S.myOwnType||"assignments",summaryRefreshVersion=0;
    let growthSummary=null,rankPromiseVersion=0;
    S.ownVideos.clear();
    app.innerHTML=heading("MY PAGE","나의 음악 활동 기록")+`
      <div class="mypage-p0">
        <section class="profile-card" id="myProfileHeader"></section>
        <section class="panel my-growth-summary" id="myGrowthSummary"><h2>레벨 · XP</h2><div id="myLevelInfo">${loading("성장 정보를 불러오는 중입니다.")}</div><div id="myRankInfo"></div><a href="#achievements" class="small">업적 도감 · 전체 순위</a></section>
        <div id="myQuickActions" class="my-quick-actions"></div>
        <section class="panel" id="myMonthlyActivity"><h2>이달의 활동</h2><div id="myMonthlyActivityBody"></div></section>
        <details class="panel my-current-song my-accordion" id="myCurrentSong"><summary>현재 연습곡</summary><div id="myCurrentSongBody"></div></details>
        <details class="panel" data-my-lazy="videos"><summary>내 영상 관리</summary><div class="button-group my-video-tabs" role="group" aria-label="내 영상 종류">${button("과제","ownVideoType",'data-type="assignments" aria-pressed="true"')}${button("연습","ownVideoType",'data-type="practice" aria-pressed="false"')}${button("전체","ownVideoType",'data-type="all" aria-pressed="false"')}</div><div data-my-content></div></details>
        <section class="panel my-collection" id="myCollection"><h2>나의 컬렉션</h2><p class="muted small">내가 획득한 보상 · 개수를 눌러 펼치기</p><div id="myCollectionBody"></div></section>
        <details class="panel" data-my-lazy="calendar"><summary>활동 달력</summary><div id="growthCalendar" data-my-content></div></details>
        <details class="panel" data-my-lazy="yearly"><summary>연간 활동 기록</summary><div data-my-content></div></details>
        ${S.readOnly?"":'<details class="panel" data-my-lazy="goals"><summary>나의 목표</summary><div data-my-content></div></details>'}
      </div>`;
    const collectionView=GrowthView.mountOwnedCollection($("myCollectionBody"),scopedMemberRequest(),{initialTab:S.myCollectionTab||"",onTab:tab=>{S.myCollectionTab=tab;}});
    function renderSummary(next){
      current=next;
      const profile=next.member||next,activity=next.activity_status||profile.activity_status;
      if(activity==="WITHDRAWN"&&!S.readOnly){S.readOnly=true;sessionStorage.setItem("jrock_read_only","1");updateNavigation();renderHeader();}
      canReadRank=!S.readOnly&&["ACTIVE","PAUSED"].includes(activity);
      canSubmit=next.can_submit===true&&activity!=="PAUSED"&&activity!=="WITHDRAWN"&&!S.readOnly;
      S.canSubmit=canSubmit;
      const periods=Array.isArray(next.assignment_periods)?next.assignment_periods:arr(next.assignment_periods?.periods);
      const challenge=next.current_challenge||null;
      S.periods=periods.map(p=>({...p,challenge:p.challenge||(periodKey(p)===today().slice(0,7)?challenge:null)}));
      const headerProfile=memberProfile(profile.member_id||S.memberId,profile.nickname||S.nickname,"lg");
      $("myProfileHeader").innerHTML=`<div class="profile-info">${S.readOnly?headerProfile:`<button class="profile-edit-trigger" type="button" data-action="quickProfile" aria-label="프로필 빠른 변경">${headerProfile}<span class="small muted">프로필 변경</span></button>`}${activityBadge(activity)}</div>${S.readOnly?"":`<div class="my-profile-actions">${button("프로필 관리","profileManage","","button-outline")}${button("회원 관리","accountManage","","button-outline")}${next.member_admin===true?button("관리자 메뉴","goAdmin","","button-outline"):""}</div>`}`;
      const monthly=next.activity_summary;
      const statusNames={ON_TIME:"완료",LATE:"지각",INCOMPLETE:"미완료",PAUSED:"휴식",REVIEW:"확인 필요",UNKNOWN:"확인 필요"};
      $("myMonthlyActivityBody").innerHTML=`<div class="my-month-grid"><div><span>과제 제출</span><strong>${monthly?esc(statusNames[monthly.assignment_status]||"—"):"—"}</strong></div><div><span>연습 영상</span><strong>${monthly?num(monthly.practice_count)+"개":"—"}</strong></div><div><span>활동일</span><strong>${monthly?num(monthly.activity_days)+"일":"—"}</strong></div></div>`;
      $("myQuickActions").innerHTML=S.readOnly?"":`${button("영상 등록","videoRegister","","button-primary")}${button("연습곡 설정","challengeForm",canSubmit?'title="이달의 과제곡 설정"':'disabled aria-disabled="true"',"")}`;
      $("myCurrentSongBody").innerHTML=`<span class="eyebrow">이달의 과제곡</span><h2>${esc(challenge?.song_title||"과제곡 미등록")}</h2>${challenge?.artist?`<p class="muted">${esc(challenge.artist)}</p>`:""}${!canSubmit&&!S.readOnly?'<p class="muted small">현재 과제 등록이 제한되어 있습니다.</p>':""}`;
      S.openAccountManage=()=>{if(active()&&!S.readOnly)showModal(modalTitle("회원 관리")+`<div class="account-menu">${button("PIN 변경","changePin")}${button("휴식 관리","activity")}${button("로그아웃","logout","","button-outline")}</div>${scheduleHtml(current.scheduled_changes)}`);};
      if(!canReadRank)$("myRankInfo").innerHTML="";
    }
    renderSummary(data);
    $("myCurrentSong").addEventListener("toggle",()=>{if($("myCurrentSong")?.open)for(const panel of app.querySelectorAll("[data-my-lazy][open]"))panel.open=false;});
    function displayLevel(info){
      if(!active())return;
      growthSummary=info;
      if(info?.collection_counts)collectionView.setCounts(info.collection_counts);
      const root=$("myLevelInfo");
      if(info?.pending){root.innerHTML='<p class="muted">성장 집계 준비 중</p>';return;}
      const xp=num(info?.xp),level=num(info?.level),cost=Number(info?.level_cost);
      const legacyCost=num(info?.next)-num(info?.floor),legacyProgress=xp-num(info?.floor);
      const max=info?.v2?cost:legacyCost,progress=info?.v2?num(info.level_xp):legacyProgress;
      root.innerHTML=`<div class="my-level-line"><strong>Lv. ${level}</strong><span>${xp.toLocaleString("ko-KR")} XP</span></div>${Number.isFinite(max)&&max>0?`<progress aria-label="레벨 경험치" max="${max}" value="${Math.max(0,Math.min(progress,max))}"></progress><p class="small muted">다음 레벨까지 ${Math.max(0,max-progress)} XP</p>`:""}`;
    }
    async function loadGrowthSummary(){
      const loadVersion=++rankPromiseVersion;
      const current=()=>active()&&loadVersion===rankPromiseVersion;
      const level=member("growth",{summary:true,collection_counts:true}).then(info=>{
        if(!current())return;
        displayLevel(info);
        if(info?.read_only)$("myRankInfo").replaceChildren();
      }).catch(error=>{
        if(current())$("myLevelInfo").innerHTML=`<p class="muted">${esc(error.message)}</p>${button("다시 시도","retryMyGrowth","","button-small")}`;
      });
      const ranks=async()=>{
        if(!canReadRank)return;
        const root=$("myRankInfo");
        root.innerHTML='<div class="my-rank-pair"><div><span class="muted small">XP 순위</span><strong data-rank="xp">조회 중</strong></div><div><span class="muted small">업적 순위</span><strong data-rank="achievements">조회 중</strong></div></div>';
        const metrics=["xp","achievements"];
        const showRank=(metric,rows)=>{
          const slot=root.querySelector(`[data-rank="${metric}"]`);
          if(!current()||!slot)return;
          const own=Array.isArray(rows)?rows.find(r=>r.mine===true):null;
          slot.textContent=own&&num(own.rank)>0?`${num(own.rank)}위`:rows?.pending?"집계 준비 중":"—";
        };
        if(data.rank_summary===true){
          try{
            const result=await member("growthRanks",{metric:"summary",scope:"mine"});
            for(const metric of metrics)showRank(metric,result.pending?result:result[metric]);
          }catch(error){
            if(current())for(const slot of root.querySelectorAll("[data-rank]"))slot.textContent="조회 실패";
          }
          return;
        }
        // Older servers can still supply the two individual ranks.
        await Promise.all(metrics.map(async metric=>{
          try{showRank(metric,await member("growthRanks",{metric,scope:"mine"}));}
          catch{const slot=root.querySelector(`[data-rank="${metric}"]`);if(current()&&slot)slot.textContent="조회 실패";}
        }));
      };
      await Promise.all([level,ranks()]);
    }
    const loaders=new Map();
    function rememberOwn(items){for(const v of items)S.ownVideos.set(str(v.video_id),v);rememberVideos(items);}
    const ownVideoQuery=()=>({year:S.year,section:"videos"});
    const fetchOwn=async()=>arr((await member("myPage",ownVideoQuery())).videos);
    async function ownItems(type){
      const items=await fetchOwn();
      if(type==="all")return items;
      const videoKind=type==="practice"?"practice":"assignment";
      return items.filter(video=>videoType(video)===videoKind);
    }
    for(const panel of app.querySelectorAll("[data-my-lazy]")){
      const kind=panel.dataset.myLazy,root=panel.querySelector("[data-my-content]");
      let loadVersion=0;
      const run=async(force=false)=>{
        if(!active()||!panel.isConnected||!panel.open||(!force&&panel.dataset.loaded))return;
        const request=++loadVersion,selected=ownType;
        panel.dataset.loaded="pending";
        if(kind!=="videos"||!hasCachedRead("myPage",ownVideoQuery(),"member"))root.innerHTML=loading();
        const currentRequest=()=>active()&&panel.isConnected&&request===loadVersion;
        try{
          if(kind==="goals"){
            const inner=document.createElement("div");root.replaceChildren(inner);
            await GrowthView.mountPersonalDetails(inner,scopedMemberRequest(),today());if(!currentRequest())return;
          }else if(kind==="yearly"){
            const extra=await member("myPage",{year:S.year,section:"yearly"});if(!currentRequest())return;
            root.innerHTML=`<select id="yearSelector" aria-label="연도">${yearOptions(S.year)}</select>`+memberYearHtml(extra.yearly||extra);
          }else if(kind==="calendar"){
            const data=await member("myPage",{section:"calendar"});if(!currentRequest())return;
            GrowthView.calendar(root,arr(data.videos),today());
          }else{
            const items=await ownItems(selected);if(!currentRequest())return;
            rememberOwn(items);
              const ordered=[...items].sort((a,b)=>str(b.created_at).localeCompare(str(a.created_at)));
              let shown=12;
              root.innerHTML=videoGrid(ordered.slice(0,shown),!S.readOnly);
              if(ordered.length>shown){const more=document.createElement("button");more.className="button";more.textContent="영상 더 보기";more.type="button";more.onclick=()=>{if(!currentRequest())return;root.querySelector(".video-grid").insertAdjacentHTML("beforeend",ordered.slice(shown,shown+12).map(v=>videoCard(v,!S.readOnly)).join(""));shown+=12;if(shown>=ordered.length)more.remove();};root.append(more);}
          }
          if(currentRequest())panel.dataset.loaded="yes";
        }catch(error){if(currentRequest()){root.innerHTML=`<p class="notice error">${esc(error.message)}</p><button type="button" class="button" data-retry-detail>다시 시도</button>`;root.querySelector("[data-retry-detail]").onclick=()=>void run(true);delete panel.dataset.loaded;}}
      };
      loaders.set(kind,{panel,run,invalidate:()=>{loadVersion++;delete panel.dataset.loaded;}});
      if(kind==="videos"){
        const summary=panel.querySelector("summary");
        const warm=()=>{
          if(!active()||panel.open||S.writing||S.revalidating||navigator.connection?.saveData)return;
          void fetchOwn().catch(()=>{});
        };
        summary.addEventListener("pointerdown",warm,{passive:true});
        summary.addEventListener("focusin",warm);
      }
      panel.addEventListener("toggle",()=>{if(panel.open){for(const other of app.querySelectorAll(".mypage-p0 > details[open]"))if(other!==panel)other.open=false;}void run();});
    }
    S.selectOwnVideoType=type=>{
      if(!active()||!["assignments","practice","all"].includes(type))return;
      ownType=type;S.myOwnType=type;
      for(const button of app.querySelectorAll(".my-video-tabs button"))button.setAttribute("aria-pressed",String(button.dataset.type===type));
      const loader=loaders.get("videos");loader.invalidate();return loader.run(true);
    };
    for(const button of app.querySelectorAll(".my-video-tabs button"))button.setAttribute("aria-pressed",String(button.dataset.type===ownType));
    S.retryMyGrowth=()=>{invalidateReads(["growth","growthRanks"]);return loadGrowthSummary();};
    S.refreshMyGrowth=async()=>{await loadGrowthSummary();if(active())await collectionView.refresh();};
    // Partial refresh: keep expanded sections and scroll position, only fetch visible affected data.
    S.refreshMyPage=async(action)=>{
      if(!active())return;
      const refreshVersion=++summaryRefreshVersion;
      const latest=()=>active()&&summaryRefreshVersion===refreshVersion;
      const refreshSummary=["saveChallenge","myPause","myResume","addAssignment","addPractice","updateVideo","deleteVideo","remoteData"].includes(action);
      if(refreshSummary){try{const next=await member("myPage",{year:S.year,section:"summary",activity_summary:true});if(latest())renderSummary(next);}catch(error){if(latest())toast("요약 갱신 실패: "+error.message,"error");}}
      if(!latest())return;
      const changedVideos=["addAssignment","addPractice","updateVideo","deleteVideo","remoteData"].includes(action);
      const affected=changedVideos?["videos","calendar","yearly","stats"]:["yearly"];
      if(changedVideos)S.ownVideos.clear();
      const tasks=[];
      for(const [kind,loader] of loaders){if(!affected.includes(kind))continue;loader.invalidate();if(loader.panel.open)tasks.push(loader.run(true));}
      if(changedVideos||action==="myPause"||action==="myResume"){tasks.push(loadGrowthSummary());tasks.push(collectionView.refresh());}
      await Promise.allSettled(tasks);
    };
    // Summary response and primary buttons are already visible at this point.
    void loadGrowthSummary();
    const summaryListener=event=>{if(active()&&event.detail?.v2){displayLevel(event.detail);if(event.detail.profile_changed)collectionView.updateProfile(event.detail.profile);}};
    window.addEventListener("jrock-growth-saved",summaryListener);
    // Remove listener on navigation (callback registered per page, no retained private data).
    S.cleanupMyPage=()=>window.removeEventListener("jrock-growth-saved",summaryListener);
  }

  function periodField() {
    return selectField(
      "과제 대상 월",
      "period",
      S.periods.map(p => ({
        value: periodKey(p),
        label: `${p.year}년 ${p.month}월${
          periodKey(p) < today().slice(0, 7)
            ? " · 지각 제출" : ""
        }`
      })),
      currentPeriod() ? periodKey(currentPeriod()) : ""
    );
  }

  function openChallengeForm() {
    const p = currentPeriod();

    if (!p) {
      toast("등록 가능한 과제 기간이 없습니다.", "error");
      return;
    }

    showModal(
      modalTitle("CHALLENGE", "과제곡을 설정하거나 수정합니다.") +
      form("saveChallenge",
        periodField() +
        field("곡명", "song_title", p.challenge?.song_title, {
          required: true, max: 200
        }) +
        field("아티스트", "artist", p.challenge?.artist, {
          required: true, max: 100
        })
      )
    );
  }

  function openAssignmentForm() {
    const p = currentPeriod();

    if (!p) {
      toast("등록 가능한 과제 기간이 없습니다.", "error");
      return;
    }

    showModal(
      modalTitle("ASSIGNMENT", "과제 영상 등록") +
      form("addAssignment",
        periodField() +
        `<div class="notice" id="assignmentChallenge">
          ${esc(p.challenge?.song_title || "과제곡을 먼저 설정해주세요.")}
        </div>` +
        videoFields()
      )
    );
  }

  function openPracticeForm() {
    showModal(
      modalTitle("PRACTICE", "연습 영상 등록") +
      form("addPractice",
        field("곡명", "song_title", "", {max:200}) +
        field("아티스트", "artist", "", {max:100}) +
        videoFields()
      )
    );
  }

  function openEditVideo(id) {
    const video = S.ownVideos.get(id);

    if (!video) {
      toast("수정 가능한 영상이 아닙니다.", "error");
      return;
    }

    showModal(
      modalTitle("EDIT VIDEO") +
      form("updateVideo",
        hidden("video_id", id) +
        hidden("type", videoType(video)) +
        (videoType(video) === "practice"
          ? field("곡명", "song_title", video.song_title, {max:200}) +
            field("아티스트", "artist", video.artist, {max:100})
          : "") +
        videoFields(video)
      )
    );
  }

  async function deleteVideo(id) {
    const video = S.ownVideos.get(id);
    if (!video || !confirm("이 영상을 삭제할까요?")) return;

    await member("deleteVideo", {
      video_id: id,
      type: videoType(video)
    });

    closeModal();
    toast("영상이 삭제되었습니다.", "success");
    if(S.page==="mypage"&&S.refreshMyPage)await S.refreshMyPage("deleteVideo");else await render();
  }

  /* ================================================
     13. ACTIVITY MANAGEMENT
  ================================================ */

  async function openActivity() {
    const version = showModal(loading());

    try {
      const data = await member("myActivity");

      if (version !== S.modalVersion) return;

      modalContent.innerHTML =
        modalTitle("ACTIVITY", "휴식 및 복귀 관리") +
        activityBadge(data.activity_status) +
        scheduleHtml(data.scheduled_changes) +

        `<div class="modal-section">
          <h3 class="modal-section-title">휴식 예약</h3>

          <p class="muted small" style="margin-bottom:14px">
            휴식 기간에도 로그인, 연습 영상 등록,
            댓글 및 좋아요를 이용할 수 있습니다.
            월간 과제 등록은 제한됩니다.
          </p>

          ${form("myPause",
            field("휴식 시작일", "start_date", today(), {
              type:"date", required:true, min:today()
            }) +
            field("복귀 예정일", "return_date", "", {
              type:"date",
              help:"미입력 시 직접 복귀할 때까지 휴식 상태를 유지합니다."
            }),
            "휴식 설정"
          )}
        </div>

        <div class="modal-section">
          ${button("즉시 복귀 / 예약 취소", "myResume", "", "button-primary")}
        </div>`;
    } catch (error) {
      modalError(error, version);
    }
  }

  /* ================================================
     14. VIDEO DETAIL
  ================================================ */

  async function edgePublicDetail(route,query,fallback){
    if(S.memberToken||S.adminToken||S.readOnly)return fallback();
    const auth=S.authVersion,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1500);
    try{const url=new URL("https://jrock-api.lixooxila.workers.dev/api/"+route);for(const [k,v] of Object.entries(query))url.searchParams.set(k,String(v));
      const r=await fetch(url,{credentials:"omit",cache:"no-store",signal:controller.signal});if(!r.ok)throw Error("edge unavailable");const x=await r.json();
      if(x.ok!==true||(route==="read-video"?(x.video?.visibility!=="PUBLIC"||x.video.video_id!==query.video_id):(x.video_id!==query.video_id||!Array.isArray(x.comments))))throw Error("edge invalid");
      if(auth!==S.authVersion)throw Error("auth changed");return route==="read-video"?x.video:x;
    }catch(e){if(auth!==S.authVersion)throw e;return fallback();}finally{clearTimeout(timer);}
  }
  let publicVideoIntent=null;
  function warmPublicVideo(id) {
    const version=S.authVersion, generation=readGenerations.get("video")||0;
    const current=publicVideoIntent;
    if(current?.id===id&&current.version===version&&current.generation===generation&&Date.now()-current.started<2000)return current.promise;
    const promise=edgePublicDetail("read-video",{video_id:id},()=>api("video",{video_id:id,compact:1},"public"));
    const intent={id,version,generation,started:Date.now(),promise};
    publicVideoIntent=intent;
    void promise.then(()=>{if(publicVideoIntent===intent)publicVideoIntent=null;},()=>{if(publicVideoIntent===intent)publicVideoIntent=null;});
    return promise;
  }

  // Do not start a GAS execution merely because the pointer crosses a card.
  // A primary mouse press is a stronger signal; the subsequent click shares
  // its in-flight verification. Touch/keyboard open normally on click.
  document.addEventListener("pointerdown",event=>{
    const trigger=event.target.closest?.('[data-action="openVideo"]');
    if(!trigger||event.button!==0||event.pointerType!=="mouse"||document.hidden||
       navigator.connection?.saveData||S.videos.get(trigger.dataset.id)?.visibility!=="PUBLIC")return;
    void warmPublicVideo(trigger.dataset.id).catch(()=>{});
  });

  function videoDetailMarkup(video,checked) {
    const ytId=checked?youtubeId(video.youtube_url):"";
    const external=checked?safeUrl(video.external_url):"";
    const youtube=checked?safeUrl(video.youtube_url):"";
    return `        <div class="video-detail-header">
          <span class="eyebrow">${videoType(video).toUpperCase()}</span>
          <h2 class="video-detail-title">${esc(videoTitle(video))}</h2>

          <div class="video-detail-meta">
            ${memberProfile(video.member_id,video.nickname,"md")}
            <span>${esc(dateLabel(video.created_at))}</span>
            ${visibilityIcon(video.visibility)}
          </div>
        </div>

        ${!checked&&thumbnail(video)?`<div class="video-player"><img src="${esc(thumbnail(video))}" alt="" referrerpolicy="no-referrer"></div>`:""}

        ${ytId
          ? `<div class="video-player">
              <button type="button" class="video-play-preview" data-action="playVideo" data-id="${esc(ytId)}" aria-label="영상 재생">
                ${thumbnail(video) ? `<img src="${esc(thumbnail(video))}" alt="" referrerpolicy="no-referrer">` : ""}
                <span>▶ 영상 재생</span>
              </button>
            </div>`
          : ""}

        ${youtube
          ? `<a class="external-link"
              href="${esc(youtube)}"
              target="_blank" rel="noopener noreferrer">
              ${icon("link")} YouTube에서 보기
            </a>`
          : ""}

        ${external
          ? `<a class="external-link"
              href="${esc(external)}"
              target="_blank" rel="noopener noreferrer">
              ${icon("link")} 외부 게시물 보기
            </a>`
          : ""}

        ${video.song_title
          ? `<p style="margin-top:14px">
              <strong>${esc(video.song_title)}</strong>
              <span class="muted">${esc(video.artist)}</span>
            </p>`
          : ""}

        ${video.memo
          ? `<div class="video-detail-memo">${esc(video.memo)}</div>`
          : ""}

        <div class="video-detail-actions">
          ${S.readOnly ? "" : likeButton("video", video)}
          ${checked?"":'<span role="status" class="muted small">재생 링크 확인 중…</span>'}
        </div>`;
  }

  function mountVideoDetail(id,video,focusComment) {
    S.videoId=str(id);
    modalContent.innerHTML=`<div class="video-detail"><div data-video-content>${video?videoDetailMarkup(video,false):'<div class="video-detail-header"><h2 class="video-detail-title">영상 상세</h2></div>'}</div>
      ${S.readOnly?"":`<section class="comments-section" id="commentsSection">
        <details id="commentDetails" ${focusComment?"open":""}>
          <summary>${S.memberToken?"댓글 보기 · 작성":"댓글 보기"}</summary><div id="commentBody"></div>
        </details></section>`}
      </div>`;
    const detail=$("commentDetails");
    if(!detail)return;
    const open=()=>{
      if(!detail.open||detail.dataset.loaded)return;
      detail.dataset.loaded="pending";
      $("commentBody").innerHTML=loading("댓글을 불러오는 중입니다.");
      void loadComments(focusComment);
    };
    detail.querySelector("summary").addEventListener("pointerdown",event=>{
      if(event.button!==0||detail.open||detail.dataset.loaded||document.hidden||navigator.connection?.saveData)return;
      void readVideoComments(commentListQuery(S.videoId,focusComment)).catch(()=>{});
    },{passive:true});
    detail.addEventListener("toggle",open);
    if(focusComment)open();
  }

  async function openVideo(id, focusComment = "") {
    const cached=S.videos.get(str(id));
    const knownPublic=cached?.visibility==="PUBLIC";
    const commentFirst=Boolean(focusComment)&&!S.readOnly;
    const version=showModal(knownPublic||commentFirst?"":loading());
    const videoGeneration=readGenerations.get("video")||0;
    if(knownPublic||commentFirst)mountVideoDetail(id,knownPublic?cached:null,focusComment);
    let authoritativeDone=false;
    try{
      const query={video_id:id};
      let result;
      if(knownPublic&&S.memberToken&&!S.adminToken&&!S.readOnly){
        const authVersion=S.authVersion;
        void memberPublicPreview("read-video",query).then(x=>{
          if(authoritativeDone||version!==S.modalVersion||authVersion!==S.authVersion||videoGeneration!==(readGenerations.get("video")||0)||x?.video?.visibility!=="PUBLIC"||x.video.video_id!==str(id))return;
          const target=modalContent.querySelector("[data-video-content]");
          if(target)target.innerHTML=publicPreviewMarkup(videoDetailMarkup(x.video,false));
        });
      }
      if(knownPublic){
        try{
          result=S.memberToken?await read("video",query):await warmPublicVideo(str(id));
          publicVideoIntent=null;
        }catch(error){
          if(version!==S.modalVersion||!S.memberToken||error.message!=="영상을 찾을 수 없습니다.")throw error;
          result=await read("video",query);
        }
      }else result=await read("video",query);
      authoritativeDone=true;
      if(version!==S.modalVersion)return;
      if(videoGeneration!==(readGenerations.get("video")||0))throw new Error("영상 정보가 변경되었습니다. 다시 열어주세요.");
      const video=result.video||result;
      if(!video?.video_id)throw new Error("영상을 찾을 수 없습니다.");
      if(knownPublic&&video.visibility==="PUBLIC"){
        video.like_count=video.like_count??cached.like_count;
        if(!S.memberToken)video.liked_by_me=false;
      }
      rememberVideos([video]);
      if(!modalContent.querySelector("[data-video-content]"))mountVideoDetail(id,null,focusComment);
      modalContent.querySelector("[data-video-content]").innerHTML=videoDetailMarkup(video,true);
    }catch(error){authoritativeDone=true;modalError(error,version);}
  }

  /* ================================================
     15. COMMENTS / REPLIES
  ================================================ */

  function findComment(id) {
    for (const comment of S.comments) {
      if (str(comment.comment_id) === id) return comment;

      const reply = arr(comment.replies).find(
        item => str(item.comment_id) === id
      );

      if (reply) return reply;
    }

    return null;
  }

  function regexEscape(value) {
    return str(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function hasMention(content, nickname) {
    if (!nickname) return false;

    return new RegExp(
      `(?:^|\\s)@${regexEscape(nickname)}(?![\\p{L}\\p{N}_])`,
      "u"
    ).test(str(content));
  }

  function mentionText(content, mentions) {
    const names = arr(mentions)
      .map(m => str(m.nickname))
      .filter(Boolean)
      .sort((a,b) => b.length - a.length);

    if (!names.length) return esc(content);

    const pattern = names.map(regexEscape).join("|");

    const regex = new RegExp(
      `(^|\\s)(@(?:${pattern}))(?![\\p{L}\\p{N}_])`,
      "gu"
    );

    let output = "";
    let offset = 0;

    for (const match of str(content).matchAll(regex)) {
      output += esc(str(content).slice(offset, match.index));
      output += esc(match[1]);
      output += `<span class="mention">${esc(match[2])}</span>`;
      offset = match.index + match[0].length;
    }

    return output + esc(str(content).slice(offset));
  }

  function commentHtml(comment, reply = false, expand = true) {
    const id = esc(comment.comment_id);
    const deleted = Boolean(comment.is_deleted);

    return `<article
      class="comment-item ${reply ? "comment-reply" : ""} ${deleted ? "is-deleted" : ""}"
      data-comment-id="${id}">

      <div class="comment-head">
        <strong class="comment-author">
          ${deleted ? esc(comment.nickname || "삭제된 회원") : memberProfile(comment.member_id,comment.nickname,"xs")}
        </strong>
        <span class="comment-date">
          ${esc(dateLabel(comment.created_at))}
        </span>
        ${comment.is_edited
          ? '<span class="comment-edited">수정됨</span>'
          : ""}
      </div>

      <div class="comment-content">
        ${deleted
          ? "삭제된 댓글입니다."
          : mentionText(comment.content, comment.mentions)}
      </div>

      ${deleted ? "" : `
        <div class="comment-actions">
          ${S.memberToken?likeButton("comment", comment):""}

          ${!reply && comment.can_reply
            ? button("답글", "replyComment", idAttr(comment.comment_id), "button-small button-ghost")
            : ""}

          ${comment.can_edit
            ? button("수정", "editComment", idAttr(comment.comment_id), "button-small button-ghost")
            : ""}

          ${comment.can_delete
            ? button("삭제", "deleteComment", idAttr(comment.comment_id), "button-small button-ghost")
            : ""}
        </div>
      `}

      ${!reply && (num(comment.reply_count)||arr(comment.replies).length) ? `<details class="comment-reply-details" data-reply-parent="${id}" ${arr(comment.replies).length ? `${expand?'open ':''}data-loaded="yes"` : ''}><summary>답글 ${num(comment.reply_count)||arr(comment.replies).length}개</summary><div class="comment-replies">${arr(comment.replies).map(item=>commentHtml(item,true)).join("")}</div></details>`:""}
    </article>`;
  }

  function composerHtml() {
    return `<form class="comment-composer"
      id="commentForm" data-form="comment">

      <div id="composerContext" hidden></div>

      <textarea id="commentInput" name="content"
        data-max="500" required
        placeholder="댓글을 작성하세요. @닉네임으로 회원을 멘션할 수 있습니다."
        aria-label="댓글 내용"></textarea>

      <div class="mention-suggestions"
        id="mentionSuggestions" hidden></div>

      <div class="mention-chips" id="mentionChips"></div>

      <div class="composer-footer">
        <span class="char-count" id="commentLength">0 / 500</span>
        <button type="submit"
          class="button button-primary button-small"
          id="commentSubmit">댓글 등록</button>
      </div>

      <div class="form-error" data-form-error></div>
    </form>`;
  }

  function captureCommentDraft() {
    const input = $("commentInput");
    if (!input) return null;

    return {
      videoId: S.videoId,
      content: input.value,
      replyId: S.replyId,
      editId: S.editId,
      parentId: findComment(S.editId)?.parent_id || "",
      mentions: Array.from(S.mentions.entries())
    };
  }

  function restoreCommentDraft(draft) {
    if (
      !draft ||
      draft.videoId !== S.videoId ||
      !$("commentInput")
    ) return;

    $("commentInput").value = draft.content;

    S.replyId = findComment(draft.replyId)
      ? draft.replyId : "";

    S.editId = findComment(draft.editId)?.can_edit
      ? draft.editId : "";

    S.mentions = new Map(draft.mentions);
    updateComposer();
  }

  function bindReplyDetails(root,version,videoId) {
    for(const panel of root.querySelectorAll("[data-reply-parent]"))panel.addEventListener("toggle",()=>{
      if(panel.open&&!panel.dataset.loaded)void loadReplyDetails(panel,version,videoId);
    });
  }
  function commentListQuery(videoId,focusComment) {
    return {video_id:videoId,roots_only:focusComment?0:1, ...(!focusComment?{bundle_replies:1}:{})};
  }

  function readVideoComments(query) {
    if(S.memberToken)return member("getComments",query);
    return edgePublicDetail("read-comments",query,()=>api("publicComments",query,"public"));
  }

  async function loadReplyDetails(panel,version,videoId) {
    if(panel.dataset.loaded)return;
    panel.dataset.loaded="pending";const root=panel.querySelector(".comment-replies");root.innerHTML=loading();
    const generation=readGenerations.get(S.memberToken?"getComments":"publicComments")||0;
    try{
      const data=await readVideoComments({video_id:videoId,parent_id:panel.dataset.replyParent});
      if(version!==S.modalVersion||videoId!==S.videoId||!panel.isConnected)return;
      if(generation!==(readGenerations.get(S.memberToken?"getComments":"publicComments")||0)){delete panel.dataset.loaded;void loadReplyDetails(panel,version,videoId);return;}
      const thread=list(data,"comments").find(c=>str(c.comment_id)===panel.dataset.replyParent);
      const original=S.comments.find(c=>str(c.comment_id)===panel.dataset.replyParent);
      if(original)original.replies=arr(thread?.replies);
      root.innerHTML=arr(thread?.replies).map(c=>commentHtml(c,true)).join("")||empty("답글이 없습니다.");panel.dataset.loaded="yes";
    }catch(error){if(panel.isConnected){root.innerHTML=errorHtml(error);delete panel.dataset.loaded;}}
  }
  async function refreshCommentThread(parentId,forceOpen=false){
    const version=S.modalVersion,videoId=S.videoId,target=$("commentBody");if(!target)return;
    const data=await member("getComments",{video_id:videoId,parent_id:parentId});
    if(version!==S.modalVersion||videoId!==S.videoId||!target.isConnected)return;
    const article=Array.from(target.querySelectorAll(".comment-list > [data-comment-id]")).find(el=>el.dataset.commentId===parentId);
    const next=list(data,"comments").find(c=>str(c.comment_id)===parentId);
    const index=S.comments.findIndex(c=>str(c.comment_id)===parentId);
    if(!article||index<0){await loadComments("",true);return;}
    if(!next){article.remove();S.comments.splice(index,1);}
    else{
      const open=forceOpen||article.querySelector("[data-reply-parent]")?.open;
      const value=open?next:{...next,replies:[]};S.comments[index]=value;
      const wrapper=document.createElement("div");wrapper.innerHTML=commentHtml(value);const replacement=wrapper.firstElementChild;article.replaceWith(replacement);bindReplyDetails(replacement,version,videoId);
    }
    const count=target.querySelector(".comment-count");if(count)count.textContent=num(data.comment_count);
    if(!S.comments.length)target.querySelector(".comment-list").innerHTML=empty("첫 번째 댓글을 작성해보세요.");
  }
  async function loadComments(focusComment = "", preserveDraft = false) {
    const version = S.modalVersion;
    const videoId = S.videoId;

    if (!videoId || S.readOnly) return;

    const generation=readGenerations.get(S.memberToken?"getComments":"publicComments")||0;
    const draft = preserveDraft ? captureCommentDraft() : null;
    const openParents=Array.from($("commentBody")?.querySelectorAll("[data-reply-parent][open]")||[],el=>el.dataset.replyParent);

    let authoritativeDone=false;
    const previewAuth=S.authVersion;
    if(S.memberToken&&!S.adminToken&&!S.readOnly&&!preserveDraft&&!$("commentInput")&&S.videos.get(str(videoId))?.visibility==="PUBLIC"){
      void memberPublicPreview("read-comments",commentListQuery(videoId,focusComment)).then(x=>{
        if(authoritativeDone||version!==S.modalVersion||videoId!==S.videoId||previewAuth!==S.authVersion||generation!==(readGenerations.get("getComments")||0)||x?.video_id!==videoId||!Array.isArray(x.comments)||$("commentInput"))return;
        const target=$("commentBody");
        if(target)target.innerHTML=publicPreviewMarkup(x.comments.map(c=>commentHtml(c)).join("")||empty("댓글이 없습니다."));
      });
    }
    try {
      const data = await readVideoComments(commentListQuery(videoId,focusComment)).finally(()=>{authoritativeDone=true;});

      if (
        version !== S.modalVersion ||
        videoId !== S.videoId
      ) return;

      if(generation!==(readGenerations.get(S.memberToken?"getComments":"publicComments")||0)){const details=$("commentDetails");if(details)delete details.dataset.loaded;return;}
      S.comments = list(data, "comments");

      const target = $("commentBody");
      if (!target) return;

      target.innerHTML = `
        <div class="comments-header">
          <h3 class="comments-title">COMMENTS</h3>
          <span class="comment-count">${num(data.comment_count)}</span>
        </div>

        ${S.memberToken?composerHtml():'<p class="muted small">로그인하면 댓글을 작성할 수 있습니다.</p>'}

        <div class="comment-list">
          ${S.comments.length
            ? S.comments.map(c => commentHtml(c,false,openParents.includes(str(c.comment_id))||Boolean(focusComment&&arr(c.replies).some(reply=>str(reply.comment_id)===focusComment)))).join("")
            : empty(S.memberToken?"첫 번째 댓글을 작성해보세요.":"댓글이 없습니다.")}
        </div>`;

      $("commentDetails").dataset.loaded="yes";
      bindReplyDetails(target,version,videoId);
      // Keep an edited reply available across a refresh without fetching every thread.
      if(draft?.editId&&!findComment(draft.editId)&&draft.parentId){
        const panel=Array.from(target.querySelectorAll("[data-reply-parent]")).find(el=>el.dataset.replyParent===draft.parentId);
        if(panel){panel.open=true;await loadReplyDetails(panel,version,videoId);}
      }
      restoreCommentDraft(draft);
      for(const panel of target.querySelectorAll("[data-reply-parent]"))if(openParents.includes(panel.dataset.replyParent))panel.open=true;

      if (focusComment) {
        const item = Array.from(
          target.querySelectorAll("[data-comment-id]")
        ).find(el => el.dataset.commentId === focusComment);

        if (item) {
          item.classList.add("highlight");
          item.scrollIntoView({
            block: "center", behavior: "smooth"
          });
        }
      }

    } catch (error) {
      if (version === S.modalVersion && $("commentBody")) {
        if($("commentInput")){toast("댓글 갱신 실패 · 작성 내용을 유지했습니다. " + error.message,"error");return;}
        S.comments=[];delete $("commentDetails").dataset.loaded;
        $("commentBody").innerHTML=`<div class="notice error">${esc(error.message)}</div><button class="button" type="button" data-comments-retry>다시 시도</button>`;
        $("commentBody").querySelector("[data-comments-retry]").onclick=()=>void loadComments(focusComment);
      }
    }
  }

  function updateComposer() {
    const input = $("commentInput");
    const context = $("composerContext");

    if (!input || !context) return;

    const target = findComment(S.editId || S.replyId);

    context.hidden = !target;
    context.className = "composer-context";

    context.innerHTML = target
      ? `<span>${memberProfile(target.member_id,target.nickname,"xs")} ${
          S.editId ? "댓글 수정" : "님에게 답글"
        }</span>
        ${button("취소", "cancelComment", "", "button-small button-ghost")}`
      : "";

    $("commentSubmit").textContent = S.editId
      ? "수정 완료"
      : S.replyId ? "답글 등록" : "댓글 등록";

    $("commentLength").textContent =
      `${Array.from(input.value).length} / 500`;

    $("mentionChips").innerHTML = Array.from(
      S.mentions.values()
    ).map(m => `
      <span class="mention-chip">
        @${esc(m.nickname)}
        <button type="button" class="comment-action"
          data-action="removeMention" ${idAttr(m.member_id)}>×</button>
      </span>
    `).join("");
  }

  function replyComment(id) {
    if (S.writing) return;

    const comment = findComment(id);
    if (!comment || !comment.can_reply) return;

    if (S.editId && $("commentInput")?.value &&
        !confirm("현재 댓글 수정을 취소할까요?")) return;

    if (S.editId) {
      $("commentInput").value = "";
      S.mentions.clear();
    }

    S.replyId = id;
    S.editId = "";
    updateComposer();
    $("commentInput")?.focus();
  }

  function editComment(id) {
    if (S.writing) return;

    const comment = findComment(id);
    if (!comment || !comment.can_edit) return;

    if ($("commentInput")?.value &&
        S.editId !== id &&
        !confirm("현재 작성 중인 내용을 변경할까요?")) return;

    S.editId = id;
    S.replyId = "";
    S.mentions.clear();

    arr(comment.mentions).forEach(m => {
      S.mentions.set(str(m.member_id), m);
    });

    $("commentInput").value = str(comment.content);
    updateComposer();
    $("commentInput").focus();
  }

  function cancelComment() {
    if (S.writing) return;

    S.replyId = "";
    S.editId = "";
    S.mentions.clear();

    if ($("commentInput")) $("commentInput").value = "";

    hideMentions();
    updateComposer();
  }

  async function submitComment(data) {
    const content = str(data.content).trim();

    if (!content) throw new Error("댓글을 입력해주세요.");

    if (Array.from(content).length > 500) {
      throw new Error("댓글은 500자 이내로 입력해주세요.");
    }

    const version = S.modalVersion;
    const videoId = S.videoId;

    const mentionedIds = Array.from(S.mentions.values())
      .filter(m => hasMention(content, m.nickname))
      .map(m => str(m.member_id))
      .slice(0, 10);

    const payload = {
      video_id: videoId,
      content,
      mentioned_member_ids: mentionedIds
    };

    const creating=!S.editId;
    const parentToRefresh=S.editId?(findComment(S.editId)?.parent_id||S.editId):S.replyId;
    const reopen=Boolean(S.replyId||findComment(S.editId)?.parent_id);
    let result;

    if (S.editId) {
      payload.comment_id = S.editId;
      result = await member("updateComment", payload);
    } else {
      payload.parent_id = S.replyId;
      result = await member("addComment", payload);
    }

    if (
      version !== S.modalVersion ||
      videoId !== S.videoId
    ) return;

    S.replyId = "";
    S.editId = "";
    S.mentions.clear();

    if($("commentInput"))$("commentInput").value="";
    updateComposer();
    try{
      const saved=result?.comment;
      const target=$("commentBody");
      const root=target?.querySelector(".comment-list");
      const parent=parentToRefresh?S.comments.find(c=>str(c.comment_id)===str(parentToRefresh)):null;
      const article=parent?Array.from(root?.children||[]).find(el=>el.dataset.commentId===str(parent.comment_id)):null;
      const completeParent=parent&&num(parent.reply_count)===arr(parent.replies).length;
      const canPatch=creating&&saved&&str(saved.video_id)===videoId&&str(saved.comment_id)===str(result.comment_id)&&root&&Number.isInteger(result.comment_count)&&result.comment_count===num(target.querySelector(".comment-count")?.textContent)+1&&(!parentToRefresh||(completeParent&&article));
      if(canPatch){
        if(parent){
          parent.replies=[...arr(parent.replies),saved];parent.reply_count=parent.replies.length;
          const wrapper=document.createElement("div");wrapper.innerHTML=commentHtml(parent,false,true);const replacement=wrapper.firstElementChild;article.replaceWith(replacement);bindReplyDetails(replacement,version,videoId);
        }else{
          if(!S.comments.length)root.innerHTML="";
          S.comments.push(saved);root.insertAdjacentHTML("beforeend",commentHtml(saved));
        }
        const count=target.querySelector(".comment-count");if(count)count.textContent=result.comment_count;
      }else if(parentToRefresh)await refreshCommentThread(parentToRefresh,reopen);else await loadComments();
    }
    catch(error){toast("댓글 저장 완료 · 목록 갱신 실패: "+error.message,"error");}

    if (result?.community_sync === false) {
      toast(
        result.community_warning ||
        "댓글은 저장되었으나 알림 연동에 실패했습니다.",
        "error"
      );
    } else {
      toast("댓글이 저장되었습니다.", "success");
    }
  }

  async function deleteComment(id) {
    const comment = findComment(id);

    if (!comment || !comment.can_delete) return;
    if (!confirm("댓글을 삭제할까요?")) return;

    const version = S.modalVersion;

    await member("deleteComment", { comment_id: id });

    if (version === S.modalVersion) {
      try{await refreshCommentThread(str(comment.parent_id||comment.comment_id),Boolean(comment.parent_id));}
      catch(error){toast("삭제 완료 · 목록 갱신 실패: "+error.message,"error");}
    }

    toast("댓글이 삭제되었습니다.", "success");
  }

  /* ================================================
     16. MENTIONS
  ================================================ */

  function hideMentions() {
    clearTimeout(S.mentionTimer);
    S.mentionVersion++;

    const target = $("mentionSuggestions");

    if (target) {
      target.hidden = true;
      target.innerHTML = "";
    }
  }

  function searchMentions() {
    const input = $("commentInput");

    if (!input || !S.memberToken || S.writing) return;

    const cursor = input.selectionStart;
    const before = input.value.slice(0, cursor);
    const match = before.match(/(?:^|\s)@([^@\n]{0,30})$/u);

    hideMentions();
    if (!match) return;

    const query = match[1];
    const version = S.mentionVersion;
    const modalVersion = S.modalVersion;

    S.mentionRange = {
      start: cursor - query.length - 1,
      end: cursor,
      text: "@" + query
    };

    S.mentionTimer = setTimeout(async () => {
      try {
        const result = await member("searchMentionMembers", { query });

        if (
          version !== S.mentionVersion ||
          modalVersion !== S.modalVersion
        ) return;

        const target = $("mentionSuggestions");
        if (!target) return;

        S.mentionResults = list(result, "members").slice(0, 10);

        target.innerHTML = S.mentionResults.map((m, i) => `
          <button type="button" class="mention-option"
            data-action="selectMention" data-index="${i}">
            @${esc(m.nickname)}
          </button>
        `).join("");

        target.hidden = !S.mentionResults.length;
      } catch {
        if (version === S.mentionVersion) hideMentions();
      }
    }, 250);
  }

  function selectMention(index) {
    if (S.writing) return;

    const selected = S.mentionResults[index];
    const input = $("commentInput");
    const range = S.mentionRange;

    if (!selected || !input || !range) return;

    if (input.value.slice(range.start, range.end) !== range.text) {
      hideMentions();
      return;
    }

    if (
      S.mentions.size >= 10 &&
      !S.mentions.has(str(selected.member_id))
    ) {
      toast("멘션은 최대 10명까지 가능합니다.", "error");
      return;
    }

    const text = `@${selected.nickname} `;

    const next = input.value.slice(0, range.start) +
      text + input.value.slice(range.end);

    if (Array.from(next).length > 500) {
      toast("댓글은 500자 이내로 입력해주세요.", "error");
      return;
    }

    input.setRangeText(text, range.start, range.end, "end");

    S.mentions.set(str(selected.member_id), selected);

    hideMentions();
    updateComposer();
    input.focus();
  }

  /* ================================================
     17. LIKES
  ================================================ */

  function matchingLikeButtons(type, id) {
    return Array.from(
      document.querySelectorAll('[data-action="like"]')
    ).filter(el =>
      el.dataset.kind === type &&
      el.dataset.id === id
    );
  }

  function patchCachedVideoLike(id,state,count){
    const visit=(node,publicOnly=false)=>{
      if(!node||typeof node!=="object")return;
      if(!Array.isArray(node)&&str(node.video_id)===id){node.like_count=count;node.liked_by_me=publicOnly?false:state;}
      for(const value of Object.values(node))if(value&&typeof value==="object")visit(value,publicOnly);
    };
    for(const [key,entry] of publicReads)visit(entry.data,JSON.parse(key)[1]==="public");
    for(const listing of videoListingCache.values())visit(listing.videos);
    const version=S.authVersion;
    for(const entry of videoIndexCache.values())entry.request.then(value=>{if(version===S.authVersion)visit(value);}).catch(()=>{});
  }

  async function changeLike(el) {
    if (!S.memberToken) {
      openLogin();
      return;
    }

    const type = el.dataset.kind;
    const id = el.dataset.id;
    const key = `${type}:${id}`;

    if (S.likeLocks.has(key)) return;

    S.likeLocks.add(key);

    matchingLikeButtons(type, id).forEach(b => {
      b.disabled = true;
    });

    const authVersion = S.authVersion;
    const liked = el.dataset.liked !== "true";
    const previous={state:!liked,count:num(el.querySelector("span")?.textContent)};
    const apply=(state,count)=>matchingLikeButtons(type,id).forEach(b=>{b.dataset.liked=String(state);b.classList.toggle("liked",state);b.setAttribute("aria-pressed",String(state));const label=b.querySelector("span");if(label)label.textContent=count;});
    apply(liked,Math.max(0,previous.count+(liked?1:-1)));
    try {
      const result = await member(
        type === "video" ? "setVideoLike" : "setCommentLike",
        {
          liked,
          [type === "video" ? "video_id" : "comment_id"]: id
        }
      );

      if (authVersion !== S.authVersion) return;

      const state = result.liked_by_me === true;
      const count = num(result.like_count);

      matchingLikeButtons(type, id).forEach(b => {
        b.dataset.liked = String(state);
        b.classList.toggle("liked", state);
        b.setAttribute("aria-pressed", String(state));

        const label = b.querySelector("span");
        if (label) label.textContent = count;
      });

      const items = type === "video"
        ? [S.videos.get(id), S.ownVideos.get(id)]
        : [findComment(id)];

      items.filter(Boolean).forEach(item => {
        item.liked_by_me = state;
        item.like_count = count;
      });
      if(type==="video")patchCachedVideoLike(id,state,count);

    } catch(error) {
      if(authVersion===S.authVersion)apply(previous.state,previous.count);
      throw error;
    } finally {
      if (authVersion === S.authVersion) {
        S.likeLocks.delete(key);

        matchingLikeButtons(type, id).forEach(b => {
          b.disabled = false;
        });
      }
    }
  }

  /* ================================================
     18. NOTIFICATIONS
  ================================================ */

  const NOTIFICATION_LABELS = {
    VIDEO_COMMENT: "내 영상에 댓글을 남겼습니다.",
    COMMENT_REPLY: "내 댓글에 답글을 남겼습니다.",
    VIDEO_LIKE: "내 영상에 좋아요를 눌렀습니다.",
    GROWTH: "나의 업적과 활동 기록을 확인하세요.",
    COMMENT_LIKE: "내 댓글에 좋아요를 눌렀습니다.",
    MENTION: "나를 멘션했습니다."
  };

  function setUnread(value) {
    S.unread = Math.max(0, num(value));

    const badge = $("unreadBadge");

    if (badge) {
      badge.hidden = !S.unread;
      badge.textContent = S.unread > 99 ? "99+" : S.unread;
    }
  }

  let notificationListPending=null;
  let notificationListVersion=0;
  async function pollNotifications() {
    if (!S.memberToken || S.readOnly || S.polling || document.hidden || notificationListPending===S.authVersion) return;

    S.polling = true;

    const version = S.authVersion, listVersion=notificationListVersion;

    try {
      const data = await member("getUnreadNotificationCount");

      if (version !== S.authVersion || listVersion!==notificationListVersion) return;

      setUnread(
        typeof data === "number"
          ? data : data?.unread_count ?? data?.count
      );
    } catch {
      // 인증 오류는 API 공통 처리에서 세션을 정리한다.
      // 일시적인 네트워크 오류는 다음 주기에 재시도한다.
    } finally {
      S.polling = false;
    }
  }

  function notificationHtml(item) {
    const type = str(item.type);
    const isRead = item.is_read || Boolean(item.read_at);

    return `<button type="button"
      class="notification-item ${isRead ? "" : "unread"}"
      data-action="openNotification" data-kind="${esc(type)}"
      ${idAttr(item.notification_id)}
      data-video="${esc(item.video_id)}"
      data-comment="${esc(item.comment_id)}">

      <span class="notification-icon">
        ${icon(type.includes("LIKE") ? "heart" : "comment")}
      </span>

      <span class="notification-content">
        <span class="notification-message">
          ${type === "GROWTH" ? "새 성장 기록 ·" : esc(item.actor_nickname || "이전 회원")+"님이"}
          ${esc(NOTIFICATION_LABELS[type] || "새로운 활동을 남겼습니다.")}
        </span>

        <span class="notification-date">
          ${esc(dateLabel(item.created_at))}
        </span>
      </span>

      ${isRead ? "" : '<span class="unread-dot"></span>'}
    </button>`;
  }

  async function openNotifications() {
    const version = showModal(
      modalTitle("NOTIFICATIONS") + loading()
    );
    const listVersion=++notificationListVersion;
    notificationListPending=S.authVersion;

    try {
      const result = await member("getNotifications", { offset: 0 });

      if (version !== S.modalVersion) return;

      setUnread(result.unread_count);
      S.notificationOffset = num(result.next_offset);

      modalContent.innerHTML =
        modalTitle("NOTIFICATIONS", `읽지 않은 알림 ${S.unread}개`) +

        `<div class="row-between">
          <span class="muted small">
            ${num(result.total_count)} NOTIFICATIONS
          </span>
          ${button("모두 읽음", "readAllNotifications", "", "button-small")}
        </div>

        <div class="notification-list" id="notificationList">
          ${arr(result.notifications).map(notificationHtml).join("")
            || empty("새로운 알림이 없습니다.")}
        </div>

        <div id="notificationMore" class="pagination">
          ${result.has_more
            ? button("더 보기", "moreNotifications") : ""}
        </div>`;
    } catch (error) {
      modalError(error, version);
    } finally {
      if(listVersion===notificationListVersion)notificationListPending=null;
    }
  }

  async function moreNotifications() {
    const version = S.modalVersion;

    const result = await member("getNotifications", {
      offset: S.notificationOffset
    });

    if (version !== S.modalVersion) return;

    $("notificationList")?.insertAdjacentHTML(
      "beforeend",
      arr(result.notifications).map(notificationHtml).join("")
    );

    S.notificationOffset = num(result.next_offset);

    if ($("notificationMore")) {
      $("notificationMore").innerHTML = result.has_more
        ? button("더 보기", "moreNotifications") : "";
    }
  }

  function openNotification(el) {
    const authVersion=S.authVersion;
    if(el.classList.contains("unread")){
      void member("readNotification",{notification_id:el.dataset.id}).then(()=>{
        if(authVersion===S.authVersion)void pollNotifications();
      }).catch(()=>{
        if(authVersion===S.authVersion)toast("알림 읽음 상태를 저장하지 못했습니다.","error");
      });
    }

    if(el.dataset.kind==="GROWTH"){closeModal();navigate("achievements");return;}
    return openVideo(el.dataset.video,el.dataset.comment||"");
  }

  /* ================================================
     19. ADMIN PAGE
  ================================================ */

  function adminLoginHtml() {
    return heading("ADMIN", "관리자 전용 페이지") +
      `<div class="panel auth-panel">
        ${form("adminLogin",
          field("관리자 비밀번호", "password", "", {
            type: "password",
            required: true,
            autocomplete: "current-password"
          }),
          "관리자 로그인"
        )}
      </div>`;
  }

  let delegatedAdminView=false;
  async function adminPage(version) {
    if (!S.adminToken&&(!S.memberToken||S.readOnly)) {
      app.innerHTML = adminLoginHtml();
      return;
    }

    let access;
    try{access=await admin("adminSession");}
    catch(error){
      if(version===S.pageVersion&&!S.adminToken)app.innerHTML=adminLoginHtml();
      else if(version===S.pageVersion)throw error;
      return;
    }
    if(version!==S.pageVersion)return;
    delegatedAdminView=access.delegated===true;
    if(delegatedAdminView&&S.adminTab==="growth")S.adminTab="members";

    app.innerHTML = heading(
      "ADMIN",
      SITE_NAME + " 관리",
      access.delegated?button("별도 관리자 로그인","ownerAdminLogin","","button-small"):button("LOGOUT","adminLogout","","button-small")
    ) +

    `<div class="admin-tabs">
      ${[
        ["members","회원 관리"],
        ["videos","영상 관리"],
        ["comments","댓글 관리"],
        ["audit","작업 이력"],
        ["growth","성장 집계 검사"]
      ].filter(([key])=>!delegatedAdminView||key!=="growth").map(([key,label]) =>
        button(label, "adminTab",
          `data-tab="${key}"`,
          S.adminTab === key ? "button-primary" : ""
        )
      ).join("")}

      ${delegatedAdminView?"":button("캐시 초기화", "adminClearCache", "", "button-outline")}
    </div>

    <div id="adminContent">${loading()}</div>`;

    await loadAdminTab();
  }

  async function loadAdminTab() {
    const version = S.pageVersion;
    const request = ++S.adminVersion;
    const tab = S.adminTab;
    const target = $("adminContent");

    if (!target) return;

    target.innerHTML = loading();

    const valid = () =>
      version === S.pageVersion &&
      request === S.adminVersion &&
      tab === S.adminTab;

    try {
      if (tab === "members") {
        const result = await admin("adminMembers");

        if (!valid()) return;

        S.adminMembers = list(result, "members");
        target.innerHTML = adminMembersHtml();

      } else if (tab === "videos") {
        const result = await admin("adminVideos");

        if (!valid()) return;

        target.innerHTML = adminVideosHtml(list(result, "videos"));

      } else if (tab === "comments") {
        target.innerHTML = `
          <div class="admin-panel">
            <form data-form="adminSearchComments" class="form">
              ${field("댓글 검색", "query", "", {
                placeholder:"닉네임, 댓글 내용, 영상 제목",
                max:100
              })}
              <button class="button button-primary" type="submit">검색</button>
            </form>
          </div>
          <div id="adminCommentResults">${empty("댓글을 검색하면 결과가 표시됩니다.")}</div>`;

      } else if (tab === "growth") {
        const preview=await admin("adminGrowthPreview");
        if(!valid())return;
        if(!Array.isArray(preview?.missing_tables)||!Array.isArray(preview?.members))
          throw new Error("성장 데이터 사전 검사 API 버전을 확인해 주세요.");
        target.innerHTML='<h2>성장 데이터 사전 검사</h2><p>기준일 '+esc(preview.cutoff)+'</p>'+
          (preview.missing_tables.length?'<p>초기화 대기 시트 · '+esc(preview.missing_tables.join(", "))+'</p>':"")+
          (preview.members.length?preview.members.map(m=>'<p>'+esc(m.nickname)+' · '+
            (m.issue?esc(m.issue):'유효 영상 '+num(m.videos)+'건')+' · '+num(m.xp)+' XP · 대기 '+num(m.pending)+
            '건 · 실패 '+num(m.failed)+'건</p>').join(''):empty("검사할 회원이 없습니다."));
      } else if (tab === "audit") {
        target.innerHTML = `<div id="auditResults">${loading()}</div>`;
        await loadAudit(0);
      }

    } catch (error) {
      if (valid()) target.innerHTML = errorHtml(error);
    }
  }

  /* ================================================
     20. ADMIN MEMBERS
  ================================================ */

  function adminMembersHtml() {
    return `<div class="section-header">
      <h2 class="section-title">MEMBERS</h2>
      ${delegatedAdminView?"":button("회원 추가", "adminCreateMember", "", "button-primary")}
    </div>

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th>닉네임</th>
            <th>계정 상태</th>
            <th>활동 상태</th>
            <th>관리</th>
          </tr>
        </thead>
        <tbody>
          ${S.adminMembers.map(m => {
            const attr = idAttr(m.member_id);
            const account = m.account_status || m.status;
            const withdrawn = m.activity_status === "WITHDRAWN";

            return `<tr>
              <td class="admin-member-name">${memberProfile(m.member_id,m.nickname,"xs")}</td>
              <td>
                <span class="account-status ${esc(str(account).toLowerCase())}">
                  ${esc(({PENDING:"가입 대기",PENDING_WITHDRAWN:"재가입 대기",ACTIVE:"가입 완료",INACTIVE:"탈퇴"})[account]||account)}
                </span>
              </td>
              <td>${activityBadge(m.activity_status)}</td>
              <td>
                <div class="admin-actions">
                  ${button("닉네임 수정", "adminRenameMember", attr)}

                  ${withdrawn
                    ? (delegatedAdminView?"":button("재가입", "adminRejoinMember", attr) + button("열람용 PIN 재설정", "adminResetPin", attr) +
                      (account === "PENDING_WITHDRAWN" ? button("초대코드", "adminIssueInvite", attr) : ""))
                    : `
                      ${delegatedAdminView?"":button("PIN 초기화", "adminResetPin", attr)}
                      ${!delegatedAdminView&&account === "PENDING"
                        ? button("초대코드", "adminIssueInvite", attr)
                        : ""}
                      ${button("휴식", "adminPauseMember", attr)}
                      ${button("복귀", "adminResumeMember", attr)}
                      ${delegatedAdminView?"":button("탈퇴", "adminWithdrawMember", attr, "button-danger")}
                    `}

                  ${button("이력", "adminActivityHistory", attr)}
                </div>
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>`;
  }

  function adminMember(id) {
    return S.adminMembers.find(m => str(m.member_id) === id);
  }

  function openAdminCreate() {
    showModal(
      modalTitle("CREATE MEMBER", "초기 PIN: 000000") +
      form("adminCreateMember",
        field("닉네임", "nickname", "", {
          required:true, max:30
        }),
        "회원 생성"
      )
    );
  }

  function openAdminRename(id) {
    const m = adminMember(id);
    if (!m) return;

    showModal(
      modalTitle("RENAME MEMBER") +
      form("adminRenameMember",
        hidden("member_id", id) +
        field("닉네임", "nickname", m.nickname, {
          required:true, max:30
        })
      )
    );
  }

  function openAdminPause(id) {
    const m = adminMember(id);
    if (!m) return;

    showModal(
      modalTitle("PAUSE MEMBER", m.nickname) +
      form("adminPauseMember",
        hidden("member_id", id) +
        field("시작일", "start_date", today(), {
          type:"date", required:true, min:today()
        }) +
        field("복귀일", "return_date", "", {type:"date"}) +
        field("사유", "reason", "", {max:200})
      )
    );
  }

  function openAdminWithdraw(id) {
    const m = adminMember(id);
    if (!m) return;

    showModal(
      modalTitle("WITHDRAW MEMBER", m.nickname) +
      `<div class="notice warning">
        로그인은 제한되지만 기존 영상 및 과거 활동 기록은 보존됩니다.
      </div>` +
      form("adminWithdrawMember",
        hidden("member_id", id) +
        field("탈퇴 사유", "reason", "", {max:200}),
        "탈퇴 처리"
      )
    );
  }

  function showInvite(result) {
    const code = str(result.invite_code);

    showModal(
      modalTitle("MEMBER INVITE", result.nickname || "") +

      `<div class="invite-result">
        <p class="muted small">초대코드</p>

        ${code
          ? `<strong class="invite-code">${esc(code)}</strong>`
          : '<p>초대코드를 별도로 발급해주세요.</p>'}

        <p class="small muted">
          ${result.expires_at
            ? `만료일: ${esc(dateLabel(result.expires_at))}`
            : ""}
        </p>

        ${code
          ? button("개인 초대 링크 복사", "copyInvite",
              `data-code="${esc(code)}" data-name="${esc(result.nickname)}" data-fragment="${esc(result.invite_fragment||"")}"`,
              "button-primary")
          : ""}
      </div>

      <p class="notice" style="margin-top:14px">
        개인 초대 링크를 해당 회원에게만 전달하세요. 회원은 링크를 열어 새 PIN을 설정합니다. 수동 초대코드 입력도 가능합니다.
      </p>`
    );
  }

  async function issueInviteAfter(result, id) {
    if (result.invite_code) return result;

    try {
      const invite = await admin("adminIssueInvite", {
        member_id: id || result.member_id
      });

      return { ...result, ...invite };
    } catch {
      toast("회원 처리는 완료되었습니다. 초대코드를 별도로 발급해주세요.");
      return result;
    }
  }

  async function adminHistory(id) {
    const version = showModal(loading());

    try {
      const result = await admin("adminActivityHistory", {
        member_id: id
      });

      if (version !== S.modalVersion) return;

      const items = Array.isArray(result)
        ? result
        : arr(result.history || result.records);

      modalContent.innerHTML =
        modalTitle("ACTIVITY HISTORY", adminMember(id)?.nickname || "") +

        (items.length
          ? items.map(item => `
            <div class="history-item">
              <span class="history-date">${esc(item.effective_date)}</span>
              <div class="row-between">
                ${activityBadge(item.activity_status || item.status)}
                <span class="muted small">${esc(item.record_status)}</span>
              </div>
              <p class="small">${esc(item.reason)}</p>
            </div>
          `).join("")
          : empty("활동 이력이 없습니다."));
    } catch (error) {
      modalError(error, version);
    }
  }

  /* ================================================
     21. ADMIN VIDEOS
  ================================================ */

  function adminVideosHtml(videos) {
    return `<div class="section-header">
      <h2 class="section-title">VIDEOS</h2>
      <span class="result-count">${videos.length} VIDEOS</span>
    </div>

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th>회원</th>
            <th>영상</th>
            <th>대상 월</th>
            <th>공개 범위</th>
            <th>관리</th>
          </tr>
        </thead>
        <tbody>
          ${videos.map(v => `
            <tr>
              <td>${memberProfile(v.member_id,v.nickname,"xs")}</td>
              <td>
                <strong>${esc(videoTitle(v))}</strong>
                <div class="muted small">${videoType(v)}</div>
              </td>
              <td>${num(v.year)}.${num(v.month)}</td>
              <td>${v.visibility === "PUBLIC" ? "전체 공개" : "회원 공개"}</td>
              <td>
                ${videoType(v) === "assignment"
                  ? button("대상 월 수정", "adminMoveAssignment",
                      `${idAttr(v.video_id)} data-year="${num(v.year)}" data-month="${num(v.month)}"`,
                      "button-small")
                  : "—"}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>`;
  }

  function openAdminMove(el) {
    showModal(
      modalTitle("MOVE ASSIGNMENT", "실제 등록일은 변경하지 않습니다.") +

      form("adminMoveAssignment",
        hidden("video_id", el.dataset.id) +

        `<div class="field">
          <label>대상 연도
            <input name="year" type="number"
              min="1900" max="${num(today().slice(0,4))}"
              value="${num(el.dataset.year)}" required>
          </label>
        </div>` +

        selectField("대상 월", "month",
          Array.from({length:12}, (_,i) => ({
            value:i+1, label:`${i+1}월`
          })),
          el.dataset.month
        ) +

        field("수정 사유", "reason", "", {
          required:true, max:200
        })
      )
    );
  }

  /* ================================================
     22. ADMIN COMMENTS / AUDIT
  ================================================ */

  async function loadAdminComments(query, offset = 0) {
    const version = S.pageVersion;
    const request = ++S.adminVersion;

    const result = await admin("adminComments", {
      query, offset
    });

    if (
      version !== S.pageVersion ||
      request !== S.adminVersion ||
      S.adminTab !== "comments"
    ) return;

    const target = $("adminCommentResults");
    if (!target) return;

    const items = arr(result.comments);

    if (!items.length && offset > 0) {
      return loadAdminComments(query, Math.max(0, offset - 50));
    }

    target.innerHTML = `
      <p class="result-count" style="margin-bottom:12px">
        검색 결과 ${num(result.total_count)}개
      </p>

      <div class="admin-comment-list">
        ${items.map(c => `
          <article class="admin-comment">
            <div class="row-between">
              <strong>${memberProfile(c.member_id,c.nickname,"xs")}</strong>
              <span class="muted small">${esc(dateLabel(c.created_at))}</span>
            </div>

            <p class="admin-comment-video">
              ${memberProfile(c.video_member_id,c.video_nickname,"xs")} · ${esc(c.video_title)}
            </p>

            <p class="admin-comment-content">${esc(c.content)}</p>

            <div class="row-between">
              <span class="muted small">
                ${c.is_reply ? "대댓글" : "댓글"} · 좋아요 ${num(c.like_count)}
              </span>

              ${button("삭제", "adminDeleteComment",
                `${idAttr(c.comment_id)} data-query="${esc(query)}" data-offset="${offset}"`,
                "button-small button-danger")}
            </div>
          </article>
        `).join("") || empty("검색 결과가 없습니다.")}
      </div>

      <div class="pagination">
        ${offset > 0
          ? button("이전", "adminCommentPage",
              `data-query="${esc(query)}" data-offset="${Math.max(0, offset - 50)}"`)
          : ""}

        ${result.has_more
          ? button("다음", "adminCommentPage",
              `data-query="${esc(query)}" data-offset="${num(result.next_offset)}"`)
          : ""}
      </div>`;
  }

  function auditValue(value) {
    if (value == null || value === "") return "—";

    return typeof value === "object"
      ? JSON.stringify(value, null, 2)
      : str(value);
  }

  function auditHtml(result, offset) {
    const items = Array.isArray(result)
      ? result
      : arr(
          result.records ||
          result.items ||
          result.history ||
          result.logs ||
          result.audit
        );

    return `<div class="admin-panel">
      <div class="section-header">
        <h2 class="section-title">AUDIT HISTORY</h2>
        <span class="muted small">${num(result.total_count ?? items.length)} RECORDS</span>
      </div>

      ${items.map(item => `
        <div class="audit-item">
          <span class="audit-date">
            ${esc(item.created_at || item.timestamp)}
          </span>

          <strong>${esc(item.action || item.type)}</strong>

          <span class="small">
            ${esc(item.nickname || item.member_id || item.target_id)}
          </span>

          <p class="muted small">
            ${esc(item.reason || item.detail || "")}
          </p>

          ${item.before_value != null || item.after_value != null
            ? `<details style="margin-top:8px">
                <summary class="small">변경 상세 보기</summary>
                <p class="muted small">변경 전</p>
                <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(auditValue(item.before_value))}</pre>
                <p class="muted small">변경 후</p>
                <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(auditValue(item.after_value))}</pre>
              </details>`
            : ""}
        </div>
      `).join("") || empty("작업 이력이 없습니다.")}

      <div class="pagination">
        ${offset > 0
          ? button("이전", "adminAuditPage",
              `data-offset="${Math.max(0, offset - 50)}"`)
          : ""}

        ${result.has_more
          ? button("다음", "adminAuditPage",
              `data-offset="${num(result.next_offset)}"`)
          : ""}
      </div>
    </div>`;
  }

  async function loadAudit(offset = 0) {
    const version = S.pageVersion;
    const request = ++S.adminVersion;

    const result = await admin("adminAuditHistory", { offset });

    if (
      version !== S.pageVersion ||
      request !== S.adminVersion ||
      S.adminTab !== "audit"
    ) return;

    S.adminOffset = offset;

    if ($("auditResults")) {
      $("auditResults").innerHTML = auditHtml(result, offset);
    }
  }

  /* ================================================
     23. FORM SUBMISSION ROUTER
  ================================================ */

  async function submitForm(element) {
    if (S.writing || S.revalidating) return;

    const action = element.dataset.form;
    const data = Object.fromEntries(new FormData(element).entries());
    const errorTarget = element.querySelector("[data-form-error]");

    if (errorTarget) errorTarget.textContent = "";

    const version = S.modalVersion;
    const pageVersion = S.pageVersion;
    const authVersion = S.authVersion;

    S.writing = true;
    hideMentions();

    const controls = Array.from(element.elements)
      .filter(el => !el.disabled);

    controls.forEach(el => { el.disabled = true; });

    try {
      validateForm(data, element);

      if (data.period) {
        const p = selectedPeriod(data.period);

        if (!p) {
          throw new Error("등록 가능한 과제 기간을 확인해주세요.");
        }

        data.year = num(p.year);
        data.month = num(p.month);
        delete data.period;
      }

      delete data.pin_confirm;
      delete data.new_pin_confirm;

      switch (action) {
        case "login": {
          const result = await auth("login", data);

          if (!result.token) {
            throw new Error("로그인 토큰을 받지 못했습니다.");
          }

          setMemberSession(result);
          toast("로그인되었습니다.", "success");

          await render();
          pollNotifications();
          return;
        }

        case "register":
          await auth("register", data);
          openLogin(data.nickname);
          toast("PIN 설정이 완료되었습니다.", "success");
          return;

        case "changePin":
          await member("changePin", data);
          clearMemberSession();
          await render();
          openLogin();
          toast("PIN이 변경되었습니다. 다시 로그인해주세요.");
          return;

        case "comment":
          await submitComment(data);
          return;

        case "adminLogin": {
          const result = await auth("adminLogin", data);

          if (!result.token) {
            throw new Error("관리자 인증에 실패했습니다.");
          }

          setAdminSession(result.token);
          await render();
          return;
        }

        case "adminSearchComments":
          await loadAdminComments(data.query || "", 0);
          return;

        case "adminCreateMember": {
          const result = await admin(action, data);

          const invite = await issueInviteAfter({
            nickname: data.nickname,
            ...result
          });

          if (
            pageVersion === S.pageVersion &&
            authVersion === S.authVersion
          ) {
            await loadAdminTab();
            showInvite(invite);
          }

          return;
        }

        case "adminRenameMember":
        case "adminPauseMember":
        case "adminWithdrawMember":
        case "adminMoveAssignment":

          await admin(action, data);

          if (version === S.modalVersion) closeModal();

          toast("관리자 작업이 완료되었습니다.", "success");

          if (pageVersion === S.pageVersion) await render();
          return;

        case "saveChallenge":
        case "addAssignment":
        case "addPractice":
        case "updateVideo":
        case "myPause": {
          const result = await member(action, data);

          if (version === S.modalVersion) closeModal();

          toast(
            result?.metadata_sync_pending
              ? "저장 완료. 영상 정보는 추후 갱신될 수 있습니다."
              : "저장되었습니다.",
            "success"
          );

          const refresh=()=>{
            if(pageVersion!==S.pageVersion||authVersion!==S.authVersion)return;
            return S.page==="mypage"&&S.refreshMyPage ? S.refreshMyPage(action) : render();
          };
          if(["addAssignment","addPractice","updateVideo"].includes(action)){
            void Promise.resolve().then(refresh).catch(()=>{
              if(pageVersion===S.pageVersion&&authVersion===S.authVersion)toast("저장 완료 · 화면 갱신 실패","error");
            });
          }else await refresh();
          return;
        }

        default:
          throw new Error("지원하지 않는 요청입니다.");
      }

    } catch (error) {
      if (errorTarget?.isConnected) {
        errorTarget.textContent = error.message;
      }

      toast(error.message, "error");

    } finally {
      S.writing = false;

      controls.forEach(el => {
        el.disabled = false;
      });
    }
  }

  /* ================================================
     24. CLICK ACTION ROUTER
  ================================================ */

  async function handleAction(el) {
    const action = el.dataset.action;
    const id = el.dataset.id || "";

    switch (action) {
      case "playVideo": {
        if (!/^[A-Za-z0-9_-]{11}$/.test(id) || !el.closest(".video-player")) return;
        const frame=document.createElement("iframe");
        frame.src="https://www.youtube-nocookie.com/embed/"+id+"?autoplay=1";
        frame.title="YouTube 영상";
        frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        frame.referrerPolicy="strict-origin-when-cross-origin"; frame.allowFullscreen=true;
        el.replaceWith(frame); return;
      }
      case "refresh":
        invalidateReads();
        clearVideoIndex();
        closeModal();
        return render();

      case "closeModal":
        return closeModal();

      case "goMyPage":
        return navigate("mypage");

      case "goVideo":
        return navigate("video");

      case "login":
        return openLogin();

      case "register":
        return openRegister();

      case "logout":
        return logout();

      case "changePin":
        return openChangePin();

      case "openVideo":
        return openVideo(id);

      case "goAdmin":
        return navigate("admin");

      case "homeArchive":
        return openHomeArchive();

      case "openMember":
        return openMember(id, num(el.dataset.year) || S.year);

      case "relatedVideos":
        return openRelated(el);

      case "profileManage":
        return openProfileManager(false);
      case "quickProfile":
        return openProfileManager(true);
      case "accountManage":
        return S.openAccountManage?.();
      case "videoRegister":
        return showModal(modalTitle("영상 등록","등록할 영상 종류를 선택해주세요.")+`<div class="my-quick-actions">${button("과제 영상","assignmentForm",S.canSubmit?"":"disabled aria-disabled=\"true\"","button-primary")}${button("연습 영상","practiceForm","","button-primary")}</div>`);
      case "ownVideoType":
        return S.selectOwnVideoType?.(el.dataset.type);
      case "retryMyGrowth":
        return S.retryMyGrowth?.();
      case "challengeForm":
        if(!S.canSubmit)return;
        return openChallengeForm();

      case "assignmentForm":
        if(!S.canSubmit||S.readOnly)return;
        return openAssignmentForm();

      case "practiceForm":
        if(S.readOnly)return;
        return openPracticeForm();

      case "editVideo":
        return openEditVideo(id);

      case "deleteVideo":
        return deleteVideo(id);

      case "activity":
        return openActivity();

      case "myResume":
        if (confirm("즉시 복귀하고 예정된 휴식을 취소할까요?")) {
          await member("myResume");
          closeModal();
          toast("활동 상태가 변경되었습니다.", "success");
          return S.page==="mypage"&&S.refreshMyPage?S.refreshMyPage("myResume"):render();
        }
        return;

      case "like":
        return changeLike(el);

      case "replyComment":
        return replyComment(id);

      case "editComment":
        return editComment(id);

      case "cancelComment":
        return cancelComment();

      case "deleteComment":
        return deleteComment(id);

      case "selectMention":
        return selectMention(num(el.dataset.index));

      case "removeMention":
        S.mentions.delete(id);
        return updateComposer();

      case "notifications":
        return openNotifications();

      case "moreNotifications":
        return moreNotifications();

      case "openNotification":
        return openNotification(el);

      case "readAllNotifications":
        await member("readAllNotifications");
        setUnread(0);
        return openNotifications();

      case "ownerAdminLogin":
        app.innerHTML=adminLoginHtml();
        return;

      case "adminLogout":
        try {
          await admin("adminLogout");
        } finally {
          clearAdminSession();
          await render();
        }
        return;

      case "adminTab":
        S.adminTab = el.dataset.tab;
        for(const tab of app.querySelectorAll('[data-action="adminTab"]'))tab.classList.toggle("button-primary",tab.dataset.tab===S.adminTab);
        return loadAdminTab();

      case "adminCreateMember":
        return openAdminCreate();

      case "adminRenameMember":
        return openAdminRename(id);

      case "adminPauseMember":
        return openAdminPause(id);

      case "adminWithdrawMember":
        return openAdminWithdraw(id);

      case "adminActivityHistory":
        return adminHistory(id);

      case "adminResetPin": {
        if (!confirm("PIN을 초기화하고 기존 로그인 세션을 종료할까요?")) return;

        const nickname = adminMember(id)?.nickname;

        const result = await admin("adminResetPin", {
          member_id: id
        });

        await loadAdminTab();

        return showInvite({
          nickname,
          ...result
        });
      }

      case "adminIssueInvite": {
        const nickname = adminMember(id)?.nickname;

        const result = await admin("adminIssueInvite", {
          member_id: id
        });

        return showInvite({
          nickname,
          ...result
        });
      }

      case "adminRejoinMember": {
        if (!confirm("기존 회원 기록을 유지한 채 재가입 처리할까요?")) return;

        const nickname = adminMember(id)?.nickname;

        const result = await admin("adminRejoinMember", {
          member_id: id
        });

        const invite = await issueInviteAfter({
          nickname,
          ...result
        }, id);

        await loadAdminTab();
        return showInvite(invite);
      }

      case "adminResumeMember":
        if (!confirm("회원의 활동 상태를 복귀 처리할까요?")) return;

        await admin("adminResumeMember", {
          member_id: id
        });

        toast("복귀 처리되었습니다.", "success");
        return loadAdminTab();

      case "adminMoveAssignment":
        return openAdminMove(el);

      case "adminDeleteComment":
        if (!confirm("관리자 권한으로 댓글을 삭제할까요?")) return;

        await admin("adminDeleteComment", {
          comment_id: id
        });

        toast("댓글이 삭제되었습니다.", "success");

        return loadAdminComments(
          el.dataset.query || "",
          num(el.dataset.offset)
        );

      case "adminCommentPage":
        return loadAdminComments(
          el.dataset.query || "",
          num(el.dataset.offset)
        );

      case "adminAuditPage":
        return loadAudit(num(el.dataset.offset));

      case "adminClearCache":
        if (!confirm("서버 데이터 캐시를 초기화할까요?")) return;

        await admin("adminClearCache");
        toast("캐시 초기화 완료", "success");
        return render();

      case "copyInvite": {
        const expected=inviteLink(el.dataset.name,el.dataset.code);
        const fragment=el.dataset.fragment||"";
        const url=fragment&&location.origin+location.pathname+fragment===expected?location.origin+location.pathname+fragment:expected;
        try { await navigator.clipboard.writeText(url); toast("개인 초대 링크를 복사했습니다.", "success"); }
        catch { const box=document.createElement("input");box.type="text";box.readOnly=true;box.value=url;box.setAttribute("aria-label","개인 초대 링크");el.after(box);box.select();toast("링크를 직접 복사해주세요."); }
        return;
      }

      default:
        return;
    }
  }

  /* ================================================
     25. PAGE ROUTER
  ================================================ */

  function inviteLink(nickname,code) {
    return location.origin+location.pathname+"#invite="+encodeURIComponent(str(code))+"&nickname="+encodeURIComponent(str(nickname));
  }
  function consumeInviteFragment() {
    if(!location.hash.startsWith("#invite="))return false;
    const params=new URLSearchParams(location.hash.slice(1));
    const code=params.get("invite")||"",nickname=params.get("nickname")||"";
    history.replaceState(history.state,"",location.pathname+location.search+"#home");
    if(!/^[A-Za-z0-9]{16}$/.test(code)||!nickname.trim()||nickname.length>30){toast("초대 링크를 확인해주세요.","error");openRegister();return true;}
    if(S.memberToken||S.adminToken){toast("초대 링크는 로그아웃한 상태 또는 별도 브라우저에서 열어주세요.");return true;}
    openRegister({invite_code:code,nickname});return true;
  }
  function navigate(page) {
    if (location.hash === `#${page}`) return render();

    location.hash = page;
  }

  function currentPage() {
    const value = location.hash.slice(1);

    return ["home", "mypage", "video", "yearly", "achievements", "admin"]
      .includes(value) ? value : "home";
  }

  function updateNavigation() {
    document.querySelectorAll("[data-page]").forEach(el => {
      el.hidden = S.readOnly && !["mypage","achievements"].includes(el.dataset.page);
      const active = el.dataset.page === S.page;

      el.classList.toggle("active", active);

      if (active) {
        el.setAttribute("aria-current", "page");
      } else {
        el.removeAttribute("aria-current");
      }
    });
  }

  const pageState=new Map();let renderedPage="",renderedAuth=-1;
  function detailKey(el){return el.id?"id:"+el.id:el.dataset.myLazy?"my:"+el.dataset.myLazy:"";}
  function capturePageState(){
    if(!renderedPage||renderedAuth!==S.authVersion)return;
    const open={};for(const el of app.querySelectorAll("details")){const key=detailKey(el);if(key)open[key]=el.open;}
    pageState.set(renderedPage,{scroll:window.scrollY||0,open});
  }
  function restorePageState(page,version){
    const state=pageState.get(page);if(!state)return;
    for(const el of app.querySelectorAll("details")){const key=detailKey(el);if(key&&Object.hasOwn(state.open,key))el.open=state.open[key];}
    if(version===S.pageVersion)window.scrollTo(0,state.scroll);
  }
  function routeCached(page){
    if(page==="home")return Boolean(homeSnapshot)||hasCachedRead("home");
    if(page==="yearly")return hasCachedRead("yearly",{year:S.year});
    if(page==="video")return videoIndexReady(videoFilters);
    if(page==="mypage")return !S.memberToken||hasCachedRead("myPage",{year:S.year,section:"summary",activity_summary:true},"member");
    return page==="achievements"&&pageState.has(page);
  }
  async function render() {
    capturePageState();renderedPage="";
    const version = ++S.pageVersion;
    clearTimeout(videoSearchTimer);
    S.cleanupMyPage?.();S.cleanupMyPage=null;
    S.refreshMyPage=null;S.refreshMyGrowth=null;S.openAccountManage=null;S.selectOwnVideoType=null;S.retryMyGrowth=null;
    S.filterVersion++;
    S.adminVersion++;
    S.videos.clear();
    S.ownVideos.clear();

    S.page = currentPage();
    perfPhase("route:start:"+S.page);
    if (S.readOnly && !["mypage","achievements","admin"].includes(S.page)) {
      navigate("mypage");
      return;
    }

    updateNavigation();
    renderHeader();

    app.setAttribute("aria-busy", "true");
    if(S.page!=="home"&&!routeCached(S.page)){
      perfPhase("route:skeleton:"+S.page);
      app.innerHTML = heading(S.page.toUpperCase()) +
        '<div class="page-skeleton" aria-hidden="true"></div>';
    }

    document.title = `${SITE_NAME} · ${S.page.toUpperCase()}`;

    try {
      switch (S.page) {
        case "home":
          await homePage(version);
          // Avoid speculative GAS video reads on anonymous HOME.
          if(version===S.pageVersion && S.memberToken && !S.readOnly)prefetchVideoFromHome(version);
          break;
        case "mypage":
          await myPage(version);
          break;
        case "video":
          await videoPage(version);
          break;
        case "achievements": {
          app.innerHTML = heading("업적 도감") + '<div id="publicGrowthBook"></div>';
          await GrowthView.publicCatalog($("publicGrowthBook"),metric=>api("publicGrowthRanks",{metric},"public"),()=>api("publicAchievementCatalog",{},"public"),{
            publicRead:(action,args)=>api(action,args,"public"),
            ownership:S.memberToken?()=>member("growth",{section:"ownedPublic"}):null,
            personal:S.memberToken&&!S.readOnly?()=>member("growth",{section:"progress"}):null
          });
          break;
        }
        case "yearly":
          await yearlyPage(version);
          break;
        case "admin":
          await adminPage(version);
          break;
      }
      if(version===S.pageVersion){renderedPage=S.page;renderedAuth=S.authVersion;restorePageState(S.page,version);}

    } catch (error) {
      if (version !== S.pageVersion) return;

      app.innerHTML = errorHtml(error);

      if (S.memberToken && S.page !== "admin") {
        app.insertAdjacentHTML("beforeend",
          `<div class="button-group" style="justify-content:center">
            ${button("다시 로그인", "login")}
            ${button("로그아웃", "logout")}
          </div>`
        );
      }

      if (S.page === "admin" && S.adminToken) {
        app.insertAdjacentHTML("beforeend",
          button("관리자 로그아웃", "adminLogout")
        );
      }

    } finally {
      if (version === S.pageVersion) {
        app.setAttribute("aria-busy", "false");
      }
    }
  }

  /* ================================================
     26. VISIBILITY / SESSION REVALIDATION
  ================================================ */

  let lastResumeCheck = 0;
  let lastResumeAuth = -1;
  async function revalidateVisiblePage() {
    if (document.hidden || S.revalidating || S.writing ||
        (!S.memberToken && !S.adminToken)) return;

    if (lastResumeAuth === S.authVersion && Date.now()-lastResumeCheck < 1500) return;
    lastResumeAuth = S.authVersion; lastResumeCheck = Date.now();
    S.revalidating = true;
    const authVersion = S.authVersion;
    const pageVersion = S.pageVersion;
    const page = currentPage();
    const modalVersion = S.modalVersion;
    const visibleDialog = dialog.open;
    const hidePrivatePage = page === "mypage" || page === "admin";
    const authForm = modalContent.querySelector("form[data-form]")?.dataset.form;
    const hidePrivateDialog = visibleDialog && !["login","register","changePin","adminLogin"].includes(authForm);

    app.inert = hidePrivatePage;
    if (hidePrivateDialog) modalContent.inert = true;
    app.classList.add("video-session-check");
    if (hidePrivatePage) app.classList.add("private-session-check");
    if (hidePrivateDialog) modalContent.classList.add("private-session-check");

    try {
      if (S.memberToken) {
        perfPhase("session:resume:start");
        await member("sessionCheck");
        perfPhase("session:resume:end");
      }
      if ((S.adminToken||S.memberToken) && page === "admin"){try{await admin("adminSession");}catch(error){if(S.adminToken)throw error;await render();}}
      if (authVersion === S.authVersion && pageVersion === S.pageVersion) { pollNotifications(); scheduleProfiles();void checkDataRevisions(); }
    } catch (error) {
      if (authVersion === S.authVersion && pageVersion === S.pageVersion) {
        // 일시적인 복귀 실패는 기존 화면과 작성 내용을 보존한다.
        toast("연결 확인 실패 · 다시 시도할 수 있습니다.", "error");
      }
    } finally {
      app.inert = false;
      app.classList.remove("video-session-check","private-session-check");
      modalContent.inert = false;
      modalContent.classList.remove("private-session-check");
      S.revalidating = false;
      setTimeout(flushRevisionRefresh,0);
    }
  }

  /* ================================================
     27. EVENT LISTENERS
  ================================================ */

  document.addEventListener("click", async event => {
    const el = event.target.closest("[data-action]");

    if (!el) return;

    perfPhase("click:handler");
    event.preventDefault();

    if (
      el.dataset.busy === "true" ||
      S.writing ||
      (S.revalidating && (S.page === "mypage" || S.page === "admin" || dialog.open))
    ) return;

    el.dataset.busy = "true";

    const isButton = el instanceof HTMLButtonElement;

    if (isButton) el.disabled = true;

    try {
      await handleAction(el);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      delete el.dataset.busy;

      if (isButton) el.disabled = false;
    }
  });

  document.addEventListener("submit", event => {
    const element = event.target.closest("form[data-form]");

    if (!element) return;

    event.preventDefault();
    submitForm(element);
  });

  document.addEventListener("change", event => {
    const el = event.target;

    if ([
      "filterType",
      "filterYear",
      "filterMonth",
      "filterMember"
    ].includes(el.id)) {
      clearTimeout(videoSearchTimer); filterVideos();
      return;
    }

    if (el.id === "yearSelector") {
      S.year = num(el.value);
      const panel = el.closest("[data-my-lazy=yearly]");
      if (panel) { delete panel.dataset.loaded; panel.dispatchEvent(new Event("toggle")); return; }
      render();
      return;
    }

    if (el.id === "memberYearSelector") {
      openMember(el.dataset.memberId, num(el.value));
      return;
    }

    if (el.name === "period") {
      const p = selectedPeriod(el.value);
      const parent = el.closest("form");

      if (!parent || !p) return;

      if (parent.dataset.form === "saveChallenge") {
        parent.elements.song_title.value =
          p.challenge?.song_title || "";

        parent.elements.artist.value =
          p.challenge?.artist || "";
      }

      if ($("assignmentChallenge")) {
        $("assignmentChallenge").textContent =
          p.challenge?.song_title ||
          "과제곡을 먼저 설정해주세요.";
      }
    }
  });

  document.addEventListener("input", event => {
    const el = event.target;

    if (event.isComposing) return;
    if(el.id==="videoSearch"){
      clearTimeout(videoSearchTimer);S.filterVersion++;
      videoFilters={...videoFilters,q:normalizedVideoSearch(el.value)};
      const version=S.pageVersion;videoSearchTimer=setTimeout(()=>{if(version===S.pageVersion&&S.page==="video")void filterVideos();},VIDEO_SEARCH_DEBOUNCE_MS);
      return;
    }

    if (el.matches("[data-max]")) {
      const max = num(el.dataset.max);
      const chars = Array.from(el.value);

      if (chars.length > max) {
        el.value = chars.slice(0, max).join("");
      }

      const count = el.closest(".field")
        ?.querySelector(".char-count");

      if (count) {
        count.textContent =
          `${Array.from(el.value).length} / ${max}`;
      }
    }

    if (el.id === "commentInput") {
      S.mentions.forEach((m, id) => {
        if (!hasMention(el.value, m.nickname)) {
          S.mentions.delete(id);
        }
      });

      updateComposer();
      searchMentions();
    }
  });

  document.addEventListener("keydown", event => {
    if(event.target.id!=="videoSearch"||event.key!=="Enter"||event.isComposing||event.keyCode===229||event.repeat)return;
    event.preventDefault();
    clearTimeout(videoSearchTimer);
    void filterVideos();
  });

  document.addEventListener("compositionend", event => {
    if (event.target.matches("[data-max], #videoSearch")) {
      event.target.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    }
  });

  window.addEventListener("hashchange", () => {
    closeModal();
    capturePageState();
    const destination=currentPage();
    renderedPage="";
    if(!pageState.has(destination))window.scrollTo(0, 0);
    consumeInviteFragment();
    render();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      revalidateVisiblePage();
      void checkDataRevisions();
    }
  });

  window.addEventListener("pageshow", event => {
    if (event.persisted){revalidateVisiblePage();void checkDataRevisions();}
  });

  setInterval(() => {
    if (!document.hidden) pollNotifications();
  }, 60000);
  setInterval(()=>{
    if(document.hidden)return;
    if(S.memberToken&&!S.writing)void member("sessionCheck").catch(()=>{});
    void checkDataRevisions();
    flushRevisionRefresh();
  },FIVE_MINUTES);

  /* ================================================
     28. INITIALIZE
  ================================================ */

  function initialize() {
    for (const link of document.querySelectorAll("link[data-font-stylesheet]")) link.rel = "stylesheet";
    if (!API_URL) {
      app.innerHTML = errorHtml(
        new Error("config.js 연결 설정을 확인해주세요.")
      );

      app.setAttribute("aria-busy", "false");
      return;
    }

    consumeInviteFragment();
    document.addEventListener("pointerdown",warmMyPageSummary,{passive:true});
    document.addEventListener("focusin",warmMyPageSummary);
    renderHeader();
    void render().then(()=>{
      void checkDataRevisions();
      pollNotifications();
      scheduleProfiles();
    });
    // The direct route has consumed its request synchronously; discard any unmatched entry.
    delete window.CONFIG.takeMemberEntry;
    if(typeof MutationObserver!=="undefined"){
      new MutationObserver(records=>{
        if(records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches?.("[data-member-profile]")||n.querySelector?.("[data-member-profile]")))))scheduleProfiles();
      }).observe(document.body,{childList:true,subtree:true});
    }
    window.addEventListener("jrock-growth-saved",event=>{if(event.detail?.profile_changed&&!acceptPublicProfile(event.detail.public_profile,event.detail.profile?.icon))void refreshPublicProfiles(true);});
  }

  initialize();

})();

/* ==================================================
   END OF APP.JS
   직일동 J-rock 소모임
   Version 1.3.1-P0R2
================================================== */
