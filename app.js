
/* ==================================================
   직일동 J-rock 소모임
   app.js
   Version 1.2.5
   STEP 34-2-D-2
================================================== */

"use strict";

(() => {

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

  function today() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }

  function dateLabel(value) {
    if (!value) return "";

    const d = new Date(value);

    return Number.isFinite(d.getTime())
      ? new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Seoul",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(d).replace(/-/g, ".")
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

  async function api(action, data = {}, mode = "read") {
    if (!API_URL) {
      throw new Error("config.js의 API_URL을 확인해주세요.");
    }

    const authVersion = S.authVersion;
    const useGet = mode === "read" && !S.memberToken;

    const token = mode === "admin"
      ? S.adminToken
      : mode === "auth"
        ? ""
        : S.memberToken;

    if (
      ["member", "admin"].includes(mode) &&
      !token
    ) {
      throw new Error("로그인이 필요합니다.");
    }

    const signal = mode === "read" ? globalThis.AbortSignal?.timeout?.(45000) : undefined;
    let response;

    if (useGet) {
      const url = new URL(API_URL);
      url.searchParams.set("action", action);

      Object.entries(data).forEach(([key, value]) => {
        if (value !== "" && value != null) {
          url.searchParams.set(key, value);
        }
      });

      response = await fetch(url.href, {
        signal,
        method: "GET",
        cache: "no-store",
        credentials: "omit"
      });
    } else {
      response = await fetch(API_URL, {
        signal,
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=UTF-8"
        },
        body: JSON.stringify({ action, token, data }),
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

      if (token && mode !== "auth" && isSessionError(message)) {
        expireSession(mode === "admin" ? "admin" : "member");
      }

      throw new Error(message);
    }

    if (mode !== "read" && VIDEO_INDEX_MUTATIONS.has(action)) clearVideoIndex();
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

  /* ================================================
     03. AUTHENTICATION
  ================================================ */

  function clearPrivateData() {
    S.authVersion++;
    S.pageVersion++;
    S.modalVersion++;
    S.filterVersion++;
    S.adminVersion++;
    S.mentionVersion++;

    S.videos.clear();
    clearVideoIndex();
    videoFilters = {paged:1};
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
        <span class="header-nickname">${esc(S.nickname)}</span>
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

  function visibilityField(value = "MEMBERS") {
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
      throw new Error("복귀일은 활동 중단일 이후여야 합니다.");
    }
  }

  /* ================================================
     06. LOGIN / REGISTER
  ================================================ */

  function openLogin() {
    showModal(`<div class="auth-panel">
      ${modalTitle("LOGIN", SITE_NAME)}
      ${form("login",
        field("닉네임", "nickname", "", {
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

  function openRegister() {
    showModal(`<div class="auth-panel">
      ${modalTitle("REGISTER", "관리자가 발급한 초대코드를 입력해주세요.")}
      ${form("register",
        field("닉네임", "nickname", "", {
          required: true, max: 30
        }) +
        field("초대코드", "invite_code", "", {
          required: true, autocomplete: "off",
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
    ON_TIME: ["check", "정상 완료", "#50E35B"],
    LATE: ["check", "지각 완료", "#E7A66B"],
    INCOMPLETE: ["x", "미완료", "#626262"],
    PAUSED: ["moon", "활동 중단", "#9A8CD4"],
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
      style="color:${item[2]};background:#171717"
      title="${item[1]}" aria-label="${item[1]}">
      ${icon(item[0], 18)}
    </span>`;
  }

  function activityBadge(value) {
    const labels = {
      ACTIVE: "활동 중",
      PAUSED: "활동 중단",
      WITHDRAWN: "탈퇴"
    };

    return `<span class="activity-status ${esc(str(value).toLowerCase())}">
      ${esc(labels[value] || value || "확인 필요")}
    </span>`;
  }

  function legend() {
    return `<div class="status-legend">
      ${["ON_TIME", "LATE", "INCOMPLETE", "PAUSED", "NOT_MEMBER"]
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

  function videoCard(video, own = false) {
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
          ${esc(video.nickname || "회원")}
        </button>
        <span class="video-type ${type}">${type.toUpperCase()}</span>
      </div>

      <button type="button" class="video-thumbnail"
        data-action="openVideo" data-id="${id}"
        aria-label="${esc(videoTitle(video))}">

        ${image
          ? `<img src="${esc(image)}" alt=""
              loading="lazy" referrerpolicy="no-referrer">`
          : `<span class="thumbnail-placeholder">
              ${icon("play", 26)}
              ${video.youtube_url ? "YOUTUBE" : "EXTERNAL LINK"}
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

        ${video.song_title
          ? `<span class="video-song">${esc(video.song_title)}</span>`
          : ""}

        ${video.artist
          ? `<span class="video-artist">${esc(video.artist)}</span>`
          : ""}

        ${video.memo
          ? `<span class="video-memo">${esc(shortText(video.memo))}</span>`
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
        </div>
      </div>
    </article>`;
  }

  function videoGrid(videos, own = false) {
    return videos.length
      ? `<div class="video-grid">
          ${videos.map(v => videoCard(v, own)).join("")}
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

  async function homePage(version) {
    const data = await read("home");

    if (version !== S.pageVersion) return;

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

    app.innerHTML = `
      <section class="home-hero">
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
          ${stat("정상 완료", onTime, "green")}
          ${stat("지각 완료", late, "late")}
          ${stat("미완료", incomplete)}
          ${stat("활동 중단", paused, "paused")}
        </div>
        </details>
      </section>

      ${section("MEMBERS", `
        <div class="member-grid">
          ${members.map(m => `
            <button type="button" class="member-card"
              data-action="openMember" ${idAttr(m.member_id)}>
              ${statusMark(memberStatus(m))}
              <span class="member-name">${esc(m.nickname)}</span>
            </button>
          `).join("")}
        </div>
        <div style="margin-top:14px">${legend()}</div>
      `)}

      ${section("CHALLENGE SONGS", `
        <details>
          <summary class="expand-button"
            style="display:flex;align-items:center;justify-content:center;cursor:pointer">
            과제 곡 목록 보기
          </summary>

          <div class="challenge-list"
            style="margin-top:10px;max-height:360px;overflow:auto">
            ${members.map(m => {
              const song = m.song_title || m.challenge?.song_title;
              const artist = m.artist || m.challenge?.artist;

              if (!song) return "";

              return `<div class="challenge-row">
                <button type="button" class="comment-action truncate"
                  data-action="openMember" ${idAttr(m.member_id)}>
                  ${esc(m.nickname)}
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
            }).join("") || empty("등록된 과제 곡이 없습니다.")}
          </div>
        </details>
      `)}

      ${section("RECENT VIDEOS", videoGrid(videos),
        button("전체 보기", "goVideo", "", "button-small button-outline")
      )}
    `;
    $("monthlyCompletion").addEventListener("toggle", event => {
      if (event.currentTarget.isConnected) S.homeCompletionOpen = event.currentTarget.open;
    });
  }

  /* ================================================
     10. VIDEO PAGE / FILTERS
  ================================================ */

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
  let videoFilters = {paged:1};
  const VIDEO_INDEX_MUTATIONS = new Set([
    "addAssignment", "addPractice", "updateVideo", "deleteVideo", "saveChallenge", "setVideoLike",
    "myPause", "myResume", "adminCreateMember", "adminRenameMember", "adminPauseMember",
    "adminResumeMember", "adminWithdrawMember", "adminRejoinMember", "adminMoveAssignment", "adminClearCache"
  ]);

  function clearVideoIndex() {
    videoIndexCache.clear();
    videoListingCache.clear();
  }

  function videoIndexKey(action, filters) {
    return JSON.stringify([action,Object.entries(filters).filter(([, value]) => value !== "")]);
  }

  function readVideoIndex(action, filters = {}) {
    const key = videoIndexKey(action,filters);
    if (videoIndexCache.has(key)) return videoIndexCache.get(key);
    const request = read(action, filters).catch(error => {
      if (videoIndexCache.get(key) === request) videoIndexCache.delete(key);
      throw error;
    });
    videoIndexCache.set(key, request);
    return request;
  }

  async function videoPage(version) {
    const members = readVideoIndex("members");

    app.innerHTML = heading(
      "VIDEO", "소모임의 과제 및 연습 영상 아카이브"
    ) + `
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
      <div id="videoResults">${loading()}</div>
    `;

    $("filterType").value = videoFilters.type || "";
    $("filterYear").value = videoFilters.year || "";
    $("filterMonth").value = videoFilters.month || "";

    members.then(result => {
      if (version !== S.pageVersion) return;
      S.members = list(result,"members");
      $("filterMember").insertAdjacentHTML("beforeend",S.members.map(m =>
        `<option value="${esc(m.member_id)}">${esc(m.nickname)}${m.activity_status === "WITHDRAWN" ? " (탈퇴)" : ""}</option>`
      ).join(""));
      $("filterMember").value = videoFilters.member_id || "";
    }).catch(error => {
      if (version === S.pageVersion) toast("회원 필터: " + error.message,"error");
    });
    await filterVideos(videoFilters);
  }

  async function filterVideos(savedFilters) {
    const target = $("videoResults");
    if (!target) return;

    const version = ++S.filterVersion;
    const pageVersion = S.pageVersion;

    target.innerHTML = loading();

    try {
      const filters = savedFilters || {
        paged:1,
        type: $("filterType")?.value || "",
        year: $("filterYear")?.value || "",
        month: $("filterMonth")?.value || "",
        member_id: $("filterMember")?.value || ""
      };
      videoFilters = filters;
      const key = videoIndexKey("videos",filters);
      const result = await readVideoIndex("videos", filters);
      const current = () => version === S.filterVersion && pageVersion === S.pageVersion;
      if (!current()) return;

      const videos = list(result, "videos");
      const pageSize = 12;
      const listing = videoListingCache.get(key) || {
        videos:videos.slice(0,pageSize), shown:pageSize, cursor:result?.next_cursor
      };
      videoListingCache.set(key,listing);
      S.videos.clear();
      rememberVideos(listing.videos);
      $("videoCount").textContent = `${result?.total ?? videos.length} VIDEOS`;
      target.innerHTML = videoGrid(listing.videos);
      if (listing.cursor || listing.shown < videos.length) {
        const more = document.createElement("button");
        more.className = "button";
        more.textContent = "영상 더 보기";
        more.onclick = async () => {
          more.disabled = true;
          try {
            const page = listing.cursor ? await readVideoIndex("videos", {...filters,cursor:listing.cursor}) : null;
            if (!current()) return;
            const items = page ? list(page,"videos") : videos.slice(listing.shown,listing.shown+pageSize);
            listing.cursor = page?.next_cursor;
            listing.shown += items.length;
            const newItems = items.filter(video => !S.videos.has(str(video.video_id)));
            listing.videos.push(...newItems);
            rememberVideos(newItems);
            target.querySelector(".video-grid").insertAdjacentHTML("beforeend",
              newItems.map(v=>videoCard(v,false)).join(""));
            if (!listing.cursor && (page || listing.shown >= videos.length)) more.remove();
          } catch (error) {
            if (current()) toast(error.message,"error");
          } finally { more.disabled = false; }
        };
        target.append(more);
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
    const version = showModal(modalTitle(title) + loading());

    try {
      const result = await read("videos", {
        member_id: el.dataset.id,
        year: el.dataset.year,
        month: el.dataset.month,
        type: "assignment"
      });

      if (version !== S.modalVersion) return;

      const videos = list(result, "videos");
      rememberVideos(videos);

      modalContent.innerHTML =
        modalTitle(title) + videoGrid(videos);
    } catch (error) {
      modalError(error, version);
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
                  ${esc(m.nickname)}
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
      const result = await read("member", {
        member_id: id, year
      });

      if (version !== S.modalVersion) return;

      const data = result.yearly || result;
      const profile = result.member || result;
      const videos = arr(result.videos || data.videos);

      rememberVideos(videos);

      modalContent.innerHTML =
        modalTitle(
          profile.nickname || data.nickname || "MEMBER",
          `${year}년 활동 기록`
        ) +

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

        `<div class="modal-section">
          <h3 class="modal-section-title">VIDEOS</h3>
          ${videoGrid(videos)}
        </div>`;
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

  async function myPage(version) {
    if (!S.memberToken) {
      app.innerHTML = heading("MY PAGE") +
        `<div class="login-required">
          ${icon("lock", 28)}
          <p>로그인 후 이용할 수 있습니다.</p>
          ${button("LOGIN", "login", "", "button-primary")}
        </div>`;
      return;
    }

    const data = await member("myPage", { year: S.year });

    if (version !== S.pageVersion) return;

    const profile = data.member || data;
    const activity = data.activity_status || profile.activity_status;
    if (activity === "WITHDRAWN" && !S.readOnly) {
      S.readOnly = true;
      sessionStorage.setItem("jrock_read_only", "1");
      updateNavigation();
      renderHeader();
    }
    const canReadRank = !S.readOnly && ["ACTIVE", "PAUSED"].includes(activity);

    const periods = Array.isArray(data.assignment_periods)
      ? data.assignment_periods
      : arr(data.assignment_periods?.periods);

    const canSubmit = data.can_submit === true &&
      activity !== "PAUSED" &&
      activity !== "WITHDRAWN";

    const challenge = data.current_challenge || null;

    S.periods = periods.map(p => ({
      ...p,
      challenge: p.challenge ||
        (
          periodKey(p) === today().slice(0, 7)
            ? challenge : null
        )
    }));

    const videos = arr(data.videos || data.yearly?.videos);

    S.ownVideos.clear();

    videos.forEach(video => {
      S.ownVideos.set(str(video.video_id), video);
    });

    rememberVideos(videos);

    app.innerHTML = heading("MY PAGE", "나의 음악 활동 기록") +

      `<div class="profile-card">
        <div class="profile-info">
          <h2 class="profile-name">
            ${esc(profile.nickname || S.nickname)}
          </h2>
          ${activityBadge(activity)}
        </div>

        <div class="button-group" ${S.readOnly ? 'hidden' : ''}>
          ${button("PIN 변경", "changePin", "", "button-small")}
          ${button("활동 관리", "activity", "", "button-small")}
        </div>
      </div>

      ${canReadRank ? '<section class="panel my-rank-summary"><h2>내 순위 · 누적 경험치</h2><div data-my-rank></div></section>' : ""}
      <div class="my-overview">
      <div class="my-overview-left">
      ${scheduleHtml(data.scheduled_changes)}
      <div class="mypage-grid">
        <section class="challenge-card">
          <span class="eyebrow">MONTHLY CHALLENGE</span>
          <h2 class="section-title">이번 달 과제</h2>

          <div class="current-challenge">
            <div class="current-challenge-title">
              ${esc(challenge?.song_title || "과제 곡 미등록")}
            </div>
            <div class="current-challenge-artist">
              ${esc(challenge?.artist || "")}
            </div>
          </div>

          ${canSubmit
            ? `<div class="button-group">
                ${button("과제 곡 설정", "challengeForm")}
                ${button("과제 영상 등록", "assignmentForm", "", "button-primary")}
              </div>`
            : '<div class="notice">현재 과제 등록이 제한되어 있습니다.</div>'}
        </section>

        <section class="practice-panel">
          <span class="eyebrow">PRACTICE ARCHIVE</span>
          <h2 class="section-title">연습 영상</h2>
          <p class="muted small" style="margin:12px 0">
            연습 과정과 자유곡 영상을 기록하세요.
          </p>
          ${S.readOnly ? "" : button("연습 영상 등록", "practiceForm", "", "button-primary")}
        </section>
      </div>

      </div><div class="my-overview-right"><section id="growthCalendar" class="panel"></section><div id="growthProfile"></div></div></div>
      <div style="margin-top:28px">
        ${section("YEARLY RECORD",
          memberYearHtml(data.yearly || data),
          `<select id="yearSelector" aria-label="연도">
            ${yearOptions(S.year)}
          </select>`
        )}

        ${section("MY ASSIGNMENTS",
          videoGrid(videos.filter(v => videoType(v) === "assignment"), !S.readOnly)
        )}

        ${section("MY PRACTICE",
          videoGrid(videos.filter(v => videoType(v) === "practice"), !S.readOnly)
        )}
      </div>`;
    GrowthView.calendar($("growthCalendar"), videos, today());
    if (canReadRank) GrowthView.mountMyRank(app.querySelector("[data-my-rank]"), read);
    const growthRoot = $("growthProfile");
    GrowthView.dashboard(growthRoot, member, today()).catch(error => {
      if (growthRoot.isConnected) growthRoot.textContent = error.message;
    });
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
      modalTitle("CHALLENGE", "과제 곡을 설정하거나 수정합니다.") +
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
          ${esc(p.challenge?.song_title || "과제 곡을 먼저 설정해주세요.")}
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
    await render();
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
        modalTitle("ACTIVITY", "활동 중단 및 복귀 관리") +
        activityBadge(data.activity_status) +
        scheduleHtml(data.scheduled_changes) +

        `<div class="modal-section">
          <h3 class="modal-section-title">활동 중단 예약</h3>

          <p class="muted small" style="margin-bottom:14px">
            활동 중단 기간에도 로그인, 연습 영상 등록,
            댓글 및 좋아요를 이용할 수 있습니다.
            월간 과제 등록은 제한됩니다.
          </p>

          ${form("myPause",
            field("활동 중단 시작일", "start_date", today(), {
              type:"date", required:true, min:today()
            }) +
            field("복귀 예정일", "return_date", "", {
              type:"date",
              help:"미입력 시 직접 복귀할 때까지 활동을 중단합니다."
            }),
            "활동 중단 설정"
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

  async function openVideo(id, focusComment = "") {
    const version = showModal(loading());

    try {
      const result = await read("video", { video_id: id });

      if (version !== S.modalVersion) return;

      const video = result.video || result;

      if (!video?.video_id) {
        throw new Error("영상을 찾을 수 없습니다.");
      }

      rememberVideos([video]);
      S.videoId = str(video.video_id);

      const ytId = youtubeId(video.youtube_url);
      const external = safeUrl(video.external_url);
      const youtube = safeUrl(video.youtube_url);

      modalContent.innerHTML = `<div class="video-detail">
        <div class="video-detail-header">
          <span class="eyebrow">${videoType(video).toUpperCase()}</span>
          <h2 class="video-detail-title">${esc(videoTitle(video))}</h2>

          <div class="video-detail-meta">
            <span>${esc(video.nickname)}</span>
            <span>${esc(dateLabel(video.created_at))}</span>
            ${visibilityIcon(video.visibility)}
          </div>
        </div>

        ${ytId
          ? `<div class="video-player">
              <iframe
                src="https://www.youtube-nocookie.com/embed/${ytId}"
                title="YouTube 영상"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerpolicy="strict-origin-when-cross-origin"
                allowfullscreen>
              </iframe>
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
        </div>

        ${S.readOnly ? "" : `<section class="comments-section" id="commentsSection">
          ${S.memberToken
            ? loading("댓글을 불러오는 중입니다.")
            : `<h3 class="comments-title">COMMENTS</h3>
                <div class="comment-login-required">
                  <p>댓글은 로그인 회원만 열람할 수 있습니다.</p>
                  ${button("로그인", "login", "", "button-small")}
                </div>`}
        </section>`}
      </div>`;

      if (S.memberToken && !S.readOnly) await loadComments(focusComment);

    } catch (error) {
      modalError(error, version);
    }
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

  function commentHtml(comment, reply = false) {
    const id = esc(comment.comment_id);
    const deleted = Boolean(comment.is_deleted);

    return `<article
      class="comment-item ${reply ? "comment-reply" : ""} ${deleted ? "is-deleted" : ""}"
      data-comment-id="${id}">

      <div class="comment-head">
        <strong class="comment-author">
          ${esc(comment.nickname || "회원")}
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
          ${likeButton("comment", comment)}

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

      ${arr(comment.replies).length
        ? `<div class="comment-replies">
            ${comment.replies.map(item => commentHtml(item, true)).join("")}
          </div>`
        : ""}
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

  async function loadComments(focusComment = "", preserveDraft = false) {
    const version = S.modalVersion;
    const videoId = S.videoId;

    if (!S.memberToken || !videoId) return;

    const draft = preserveDraft ? captureCommentDraft() : null;

    try {
      const data = await member("getComments", {
        video_id: videoId
      });

      if (
        version !== S.modalVersion ||
        videoId !== S.videoId
      ) return;

      S.comments = list(data, "comments");

      const target = $("commentsSection");
      if (!target) return;

      target.innerHTML = `
        <div class="comments-header">
          <h3 class="comments-title">COMMENTS</h3>
          <span class="comment-count">${num(data.comment_count)}</span>
        </div>

        ${composerHtml()}

        <div class="comment-list">
          ${S.comments.length
            ? S.comments.map(c => commentHtml(c)).join("")
            : empty("첫 번째 댓글을 작성해보세요.")}
        </div>`;

      restoreCommentDraft(draft);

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
      if (version === S.modalVersion && $("commentsSection")) {
        S.comments = [];

        $("commentsSection").innerHTML = `
          <div class="notice error">${esc(error.message)}</div>`;

        if (draft?.content) {
          const recovery = document.createElement("textarea");
          recovery.value = draft.content;
          recovery.readOnly = true;
          recovery.setAttribute("aria-label", "저장되지 않은 댓글");
          $("commentsSection").append(recovery);
        }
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
      ? `<span>${esc(target.nickname)} ${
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

    await loadComments();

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
      await loadComments("", true);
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

  async function pollNotifications() {
    if (!S.memberToken || S.readOnly || S.polling || document.hidden) return;

    S.polling = true;

    const version = S.authVersion;

    try {
      const data = await member("getUnreadNotificationCount");

      if (version !== S.authVersion) return;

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
          ${type === "GROWTH" ? "새 성장 기록 ·" : "<strong>"+esc(item.actor_nickname || "회원")+"</strong>님이"}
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

  async function openNotification(el) {
    const version = S.modalVersion;

    await member("readNotification", {
      notification_id: el.dataset.id
    });

    if (version !== S.modalVersion) return;

    if(el.dataset.kind==="GROWTH"){closeModal();navigate("achievements");return;}
    await openVideo(
      el.dataset.video,
      el.dataset.comment || ""
    );

    pollNotifications();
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

  async function adminPage(version) {
    if (!S.adminToken) {
      app.innerHTML = adminLoginHtml();
      return;
    }

    await admin("adminSession");

    if (version !== S.pageVersion) return;

    app.innerHTML = heading(
      "ADMIN",
      SITE_NAME + " 관리",
      button("LOGOUT", "adminLogout", "", "button-small")
    ) +

    `<div class="admin-tabs">
      ${[
        ["members","회원 관리"],
        ["videos","영상 관리"],
        ["comments","댓글 관리"],
        ["audit","작업 이력"],
        ["growth","성장 집계 검사"]
      ].map(([key,label]) =>
        button(label, "adminTab",
          `data-tab="${key}"`,
          S.adminTab === key ? "button-primary" : ""
        )
      ).join("")}

      ${button("캐시 초기화", "adminClearCache", "", "button-outline")}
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
          <div id="adminCommentResults">${loading()}</div>`;

        await loadAdminComments("", 0);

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
      ${button("회원 추가", "adminCreateMember", "", "button-primary")}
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
              <td class="admin-member-name">${esc(m.nickname)}</td>
              <td>
                <span class="account-status ${esc(str(account).toLowerCase())}">
                  ${esc(account)}
                </span>
              </td>
              <td>${activityBadge(m.activity_status)}</td>
              <td>
                <div class="admin-actions">
                  ${button("닉네임 수정", "adminRenameMember", attr)}

                  ${withdrawn
                    ? button("재가입", "adminRejoinMember", attr) + button("열람용 PIN 재설정", "adminResetPin", attr) +
                      (account === "PENDING_WITHDRAWN" ? button("초대코드", "adminIssueInvite", attr) : "")
                    : `
                      ${button("PIN 초기화", "adminResetPin", attr)}
                      ${account === "PENDING"
                        ? button("초대코드", "adminIssueInvite", attr)
                        : ""}
                      ${button("활동 중단", "adminPauseMember", attr)}
                      ${button("복귀", "adminResumeMember", attr)}
                      ${button("탈퇴", "adminWithdrawMember", attr, "button-danger")}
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
        <p class="muted small">초기 PIN</p>
        <strong class="pin-code">000000</strong>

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
          ? button("초대정보 복사", "copyInvite",
              `data-code="${esc(code)}" data-name="${esc(result.nickname)}"`,
              "button-primary")
          : ""}
      </div>

      <p class="notice" style="margin-top:14px">
        회원은 최초 PIN 설정 메뉴에서 닉네임과 초대코드를 입력한 후
        자신의 PIN을 설정해야 합니다.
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
              <td>${esc(v.nickname)}</td>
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
              <strong>${esc(c.nickname)}</strong>
              <span class="muted small">${esc(dateLabel(c.created_at))}</span>
            </div>

            <p class="admin-comment-video">
              ${esc(c.video_nickname)} · ${esc(c.video_title)}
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
          openLogin();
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

          if (pageVersion === S.pageVersion) await render();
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
      case "refresh":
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

      case "openMember":
        return openMember(id, num(el.dataset.year) || S.year);

      case "relatedVideos":
        return openRelated(el);

      case "challengeForm":
        return openChallengeForm();

      case "assignmentForm":
        return openAssignmentForm();

      case "practiceForm":
        return openPracticeForm();

      case "editVideo":
        return openEditVideo(id);

      case "deleteVideo":
        return deleteVideo(id);

      case "activity":
        return openActivity();

      case "myResume":
        if (confirm("즉시 복귀하고 예정된 활동 중단을 취소할까요?")) {
          await member("myResume");
          closeModal();
          toast("활동 상태가 변경되었습니다.", "success");
          return render();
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
        return render();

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
        const text = [
          SITE_NAME,
          `닉네임: ${el.dataset.name || ""}`,
          "초기 PIN: 000000",
          `초대코드: ${el.dataset.code}`,
          "최초 PIN 설정 메뉴에서 새로운 PIN을 설정해주세요.",
          location.origin + location.pathname
        ].join("\n");

        await navigator.clipboard.writeText(text);
        toast("초대정보를 복사했습니다.", "success");
        return;
      }

      default:
        return;
    }
  }

  /* ================================================
     25. PAGE ROUTER
  ================================================ */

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

  async function render() {
    const version = ++S.pageVersion;

    S.filterVersion++;
    S.adminVersion++;
    S.videos.clear();
    S.ownVideos.clear();

    S.page = currentPage();
    if (S.readOnly && !["mypage","achievements","admin"].includes(S.page)) {
      navigate("mypage");
      return;
    }

    updateNavigation();
    renderHeader();

    app.setAttribute("aria-busy", "true");
    app.innerHTML = loading(S.page.toUpperCase() + " 불러오는 중") +
      '<div class="page-skeleton" aria-hidden="true"></div>';

    document.title = `${SITE_NAME} · ${S.page.toUpperCase()}`;

    try {
      switch (S.page) {
        case "home":
          await homePage(version);
          break;
        case "mypage":
          await myPage(version);
          break;
        case "video":
          await videoPage(version);
          break;
        case "achievements":
          app.innerHTML = heading("업적") + '<div id="growthBook"></div>';
          if (S.memberToken) await GrowthView.dashboard($("growthBook"), member, today(), true);
          else await GrowthView.publicCatalog($("growthBook"));
          break;
        case "yearly":
          await yearlyPage(version);
          break;
        case "admin":
          await adminPage(version);
          break;
      }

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

  function captureFormDraft() {
    const element = modalContent.querySelector("form[data-form]");

    if (!element) return null;

    const action = element.dataset.form;

    if ([
      "login", "register", "changePin", "adminLogin"
    ].includes(action)) return null;

    const values = {};

    Array.from(element.elements).forEach(el => {
      if (
        el.name &&
        el.type !== "password" &&
        el.type !== "submit" &&
        el.type !== "button"
      ) {
        values[el.name] = el.value;
      }
    });

    return {
      action,
      values,
      comment: action === "comment"
        ? captureCommentDraft() : null
    };
  }

  function restoreFormDraft(draft) {
    if (!draft) return;

    const element = modalContent.querySelector("form[data-form]");

    if (!element || element.dataset.form !== draft.action) return;

    Object.entries(draft.values).forEach(([name, value]) => {
      const input = element.elements.namedItem(name);

      if (input && input.type !== "hidden") {
        input.value = value;

        if (input.matches("[data-max]")) {
          const count = input.closest(".field")
            ?.querySelector(".char-count");

          if (count) {
            count.textContent =
              `${Array.from(value).length} / ${input.dataset.max}`;
          }
        }
      }
    });

    if (draft.comment) restoreCommentDraft(draft.comment);
  }

  function captureFilters() {
    const result = {};

    ["filterType", "filterYear", "filterMonth", "filterMember"]
      .forEach(id => {
        if ($(id)) result[id] = $(id).value;
      });

    return result;
  }

  async function restoreFilters(filters) {
    if (S.page !== "video") return;

    let changed = false;

    Object.entries(filters).forEach(([id, value]) => {
      const el = $(id);

      if (
        el &&
        Array.from(el.options).some(option => option.value === value)
      ) {
        if (el.value !== value) changed = true;
        el.value = value;
      }
    });

    if (changed) await filterVideos();
  }

  async function reopenDraft(draft) {
    if (!draft) return;

    const id = draft.values.video_id ||
      draft.values.member_id || "";

    switch (draft.action) {
      case "saveChallenge":
        openChallengeForm();
        break;
      case "addAssignment":
        openAssignmentForm();
        break;
      case "addPractice":
        openPracticeForm();
        break;
      case "updateVideo":
        if (S.ownVideos.has(id)) openEditVideo(id);
        break;
      case "myPause":
        await openActivity();
        break;
      case "adminCreateMember":
        openAdminCreate();
        break;
      case "adminRenameMember":
        openAdminRename(id);
        break;
      case "adminPauseMember":
        openAdminPause(id);
        break;
      case "adminWithdrawMember":
        openAdminWithdraw(id);
        break;
      case "adminMoveAssignment":
        openAdminMove({
          dataset: {
            id,
            year: draft.values.year,
            month: draft.values.month
          }
        });
        break;
      default:
        return;
    }

    restoreFormDraft(draft);
  }

  async function revalidateVisiblePage() {
    if (
      document.hidden ||
      S.revalidating ||
      S.writing
    ) return;

    if (!S.memberToken && !S.adminToken) return;

    S.revalidating = true;

    const authVersion = S.authVersion;
    const page = currentPage();
    const draft = captureFormDraft();
    const filters = captureFilters();
    const videoId = S.videoId;
    const scrollY = window.scrollY;
    const visibleVideo = page === "video" && !dialog.open && $("videoResults");
    const videoControls = visibleVideo ? [$("videoFilters"),visibleVideo] : [];

    try {
      if (visibleVideo) {
        videoControls.forEach(el => { el.inert = true; });
        visibleVideo.classList.add("video-session-check");
      } else {
        closeModal();
        app.innerHTML = loading("접근 권한을 확인하는 중입니다.");
      }

      if (S.memberToken && !S.readOnly) {
        await member("myActivity");
      }

      if (S.adminToken && page === "admin") {
        await admin("adminSession");
      }

      if (
        authVersion !== S.authVersion ||
        page !== currentPage()
      ) return;

      if (visibleVideo?.isConnected) {
        pollNotifications();
        return;
      }

      await render();

      if (
        authVersion !== S.authVersion ||
        page !== currentPage()
      ) return;

      await restoreFilters(filters);

      if (
        authVersion !== S.authVersion ||
        page !== currentPage()
      ) return;

      if (videoId) {
        await openVideo(videoId);

        if (
          authVersion === S.authVersion &&
          S.videoId === videoId
        ) {
          restoreCommentDraft(draft?.comment);
        }

      } else if (draft) {
        await reopenDraft(draft);
      }

      window.scrollTo(0, scrollY);
      pollNotifications();

    } catch (error) {
      if (authVersion === S.authVersion) {
        closeModal();
        app.innerHTML = errorHtml(error);
      }
    } finally {
      if (visibleVideo) visibleVideo.classList.remove("video-session-check");
      videoControls.forEach(el => { el.inert = false; });
      S.revalidating = false;
    }
  }

  /* ================================================
     27. EVENT LISTENERS
  ================================================ */

  document.addEventListener("click", async event => {
    const el = event.target.closest("[data-action]");

    if (!el) return;

    event.preventDefault();

    if (
      el.dataset.busy === "true" ||
      S.writing ||
      S.revalidating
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
      filterVideos();
      return;
    }

    if (el.id === "yearSelector") {
      S.year = num(el.value);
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
          "과제 곡을 먼저 설정해주세요.";
      }
    }
  });

  document.addEventListener("input", event => {
    const el = event.target;

    if (event.isComposing) return;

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

  document.addEventListener("compositionend", event => {
    if (event.target.matches("[data-max]")) {
      event.target.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    }
  });

  window.addEventListener("hashchange", () => {
    closeModal();
    window.scrollTo(0, 0);
    render();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      revalidateVisiblePage();
    }
  });

  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      if (S.memberToken || S.adminToken) {
        revalidateVisiblePage();
      } else {
        closeModal();
        render();
      }
    }
  });

  setInterval(() => {
    if (!document.hidden) pollNotifications();
  }, 60000);

  /* ================================================
     28. INITIALIZE
  ================================================ */

  function initialize() {
    if (!API_URL) {
      app.innerHTML = errorHtml(
        new Error("config.js 연결 설정을 확인해주세요.")
      );

      app.setAttribute("aria-busy", "false");
      return;
    }

    renderHeader();
    render();
    pollNotifications();
  }

  initialize();

})();

/* ==================================================
   END OF APP.JS
   직일동 J-rock 소모임
   Version 1.2.5
================================================== */
