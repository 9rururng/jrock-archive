
'use strict';

// J-ROCK ARCHIVE V1.2
// Main / Community / Admin

const $ = id => document.getElementById(id);
const app = $('app');
const dialog = $('dialog');
const modalContent = $('modalContent');

const S = {
  memberToken: sessionStorage.getItem('jrock_token') || '',
  adminToken: sessionStorage.getItem('jrock_admin_token') || '',
  pageVersion: 0,
  modalVersion: 0,
  authVersion: 0,
  filterVersion: 0,
  year: 0,
  videos: new Map(),
  ownVideos: [],
  periods: [],
  adminMembers: [],
  comments: [],
  videoId: '',
  replyId: '',
  editId: '',
  mentions: new Map(),
  mentionVersion: 0,
  mentionTimer: null,
  unread: 0,
  offset: 0,
  polling: false,
  writing: false,
  toastTimer: null
};

const STATUS = {
  ON_TIME: ['정상 제출', '✓'],
  LATE: ['지각 제출', '✓'],
  INCOMPLETE: ['미제출', '×'],
  PAUSED: ['활동 중단', '☾'],
  FUTURE: ['집계 제외', '−'],
  NOT_MEMBER: ['집계 제외', '−'],
  UNKNOWN: ['집계 제외', '−'],
  REVIEW: ['확인 필요', '?'],
  ACTIVE: ['활동 중', '✓'],
  PENDING: ['가입 대기', '−'],
  WITHDRAWN: ['탈퇴', '−']
};

// ==================================================
// 1. UTILITIES
// ==================================================

function esc(v) {
  return String(v ?? '').replace(
    /[&<>"']/g,
    c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c])
  );
}

function arr(v) {
  return Array.isArray(v) ? v : [];
}

function period() {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
  }).formatToParts(new Date());

  const get = key =>
    Number(p.find(x => x.type === key).value);

  return {
    year: get('year'),
    month: get('month'),
    day: get('day')
  };
}

function today() {
  const p = period();

  return [
    p.year,
    String(p.month).padStart(2, '0'),
    String(p.day).padStart(2, '0')
  ].join('-');
}

function ym(y, m) {
  return `${y}.${String(m).padStart(2, '0')}`;
}

function date(v) {
  return String(v || '').slice(0, 10);
}

function short(v, n = 20) {
  const chars = Array.from(String(v || ''));

  return chars.length > n
    ? chars.slice(0, n).join('') + '…'
    : chars.join('');
}

function safeUrl(v) {
  try {
    const u = new URL(v);

    return ['https:', 'http:'].includes(u.protocol)
      ? u.href : '';
  } catch {
    return '';
  }
}

function status(v) {
  return Object.prototype.hasOwnProperty.call(STATUS, v)
    ? v : 'UNKNOWN';
}

function itemStatus(v) {
  return status(
    v.display_status ||
    v.submission_status ||
    (v.completed ? 'ON_TIME' : 'INCOMPLETE')
  );
}

function mark(v) {
  const k = status(v);

  return `
    <span class="challenge-mark status-${k}"
          title="${esc(STATUS[k][0])}">
      ${esc(STATUS[k][1])}
    </span>
  `;
}

function empty(v) {
  return `<p class="empty">${esc(v)}</p>`;
}

function toast(v) {
  clearTimeout(S.toastTimer);

  $('toast').textContent = String(v);
  $('toast').hidden = false;

  S.toastTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 3500);
}

function attrs(data = {}) {
  return Object.entries(data).map(
    ([k, v]) => `data-${k}="${esc(v)}"`
  ).join(' ');
}

function btn(label, action, data = {}, cls = 'link') {
  return `
    <button type="button"
            class="${esc(cls)}"
            data-action="${esc(action)}"
            ${attrs(data)}>
      ${esc(label)}
    </button>
  `;
}

function field(name, label, options = '') {
  return `
    <label>
      ${esc(label)}
      <input name="${esc(name)}" ${options}>
    </label>
  `;
}

function hidden(name, value) {
  return `
    <input type="hidden"
           name="${esc(name)}"
           value="${esc(value)}">
  `;
}

function pin(name, label) {
  return field(
    name,
    label,
    'type="password" inputmode="numeric" ' +
    'pattern="[0-9]{6}" maxlength="6" required'
  );
}

function form(action, content, label = '저장') {
  return `
    <form data-form="${esc(action)}">
      ${content}
      <button type="submit" class="primary">
        ${esc(label)}
      </button>
      <p class="error" role="alert"></p>
    </form>
  `;
}

function stats(items) {
  return `
    <div class="stats">
      ${items.map(([label, value]) => `
        <div class="stat">
          <small>${esc(label)}</small>
          <div class="number">${esc(value ?? 0)}</div>
        </div>
      `).join('')}
    </div>
  `;
}

function icon(name) {
  const paths = {
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'
  };

  return `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      ${paths[name] || ''}
    </svg>
  `;
}

// ==================================================
// 2. API
// ==================================================

async function api(action, data = {}, mode = 'read') {
  if (!window.CONFIG?.API_URL) {
    throw new Error('API 주소가 설정되지 않았습니다.');
  }

  const url = new URL(window.CONFIG.API_URL);
  const authVersion = S.authVersion;

  const admin = mode === 'admin';
  const token = admin ? S.adminToken : S.memberToken;

  const post = mode !== 'read' || Boolean(token);

  if (
    (mode === 'member' && !S.memberToken) ||
    (mode === 'admin' && !S.adminToken)
  ) {
    throw new Error('로그인이 필요합니다.');
  }

  const options = {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'follow',
    referrerPolicy: 'no-referrer'
  };

  if (post) {
    options.method = 'POST';

    options.headers = {
      'Content-Type': 'text/plain;charset=UTF-8'
    };

    options.body = JSON.stringify({
      action,
      token: mode === 'auth' ? '' : token,
      data
    });
  } else {
    url.searchParams.set('action', action);

    Object.entries(data).forEach(([k, v]) => {
      if (v !== '' && v != null) {
        url.searchParams.set(k, String(v));
      }
    });
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    throw new Error('서버 연결에 실패했습니다.');
  }

  const result = await response.json();

  if (authVersion !== S.authVersion) {
    throw new Error('로그인 상태가 변경되었습니다.');
  }

  if (!result.success) {
    throw new Error(result.message || '요청 실패');
  }

  return result.data;
}

const read = (a, d = {}) => api(a, d, 'read');
const member = (a, d = {}) => api(a, d, 'member');
const admin = (a, d = {}) => api(a, d, 'admin');

// ==================================================
// 3. AUTHENTICATION
// ==================================================

function setToken(type, value) {
  const key = type === 'admin'
    ? 'adminToken' : 'memberToken';

  const storage = type === 'admin'
    ? 'jrock_admin_token' : 'jrock_token';

  S[key] = String(value || '');

  if (S[key]) {
    sessionStorage.setItem(storage, S[key]);
  } else {
    sessionStorage.removeItem(storage);
  }

  S.authVersion++;
  S.pageVersion++;
  S.filterVersion++;

  S.videos.clear();
  S.ownVideos = [];
  S.adminMembers = [];
  S.unread = 0;

  closeModal();
  app.innerHTML = '';
  renderHeader();
}

async function logout(type) {
  try {
    if (type === 'admin') {
      await admin('adminLogout');
    } else {
      await member('logout');
    }
  } catch {
    toast('서버 로그아웃 확인 실패');
  } finally {
    setToken(type, '');
    await render();
  }
}

function renderHeader() {
  $('headerActions').innerHTML = S.memberToken
    ? `
      <button type="button"
              class="notification-button"
              data-action="notifications"
              aria-label="알림">
        ${icon('bell')}
        <span id="notificationBadge"
              class="notification-badge"
              ${S.unread ? '' : 'hidden'}>
          ${S.unread > 99 ? '99+' : S.unread}
        </span>
      </button>

      ${btn('LOGOUT', 'logout')}
    `
    : '<a href="#mypage" class="muted">LOGIN</a>';
}

// ==================================================
// 4. MODAL
// ==================================================

function resetCommunity() {
  S.videoId = '';
  S.comments = [];
  S.replyId = '';
  S.editId = '';
  S.mentions.clear();
  S.mentionVersion++;

  clearTimeout(S.mentionTimer);
}

function closeModal() {
  S.modalVersion++;
  resetCommunity();

  if (dialog.open) dialog.close();

  modalContent.innerHTML = '';
}

function showModal(html) {
  S.modalVersion++;
  resetCommunity();

  modalContent.innerHTML = html;

  if (!dialog.open) dialog.showModal();

  dialog.scrollTop = 0;

  return S.modalVersion;
}

async function loadModal(loader) {
  const version = showModal(
    '<p class="loading">불러오는 중…</p>'
  );

  try {
    const html = await loader();

    if (
      version !== S.modalVersion ||
      !dialog.open
    ) return false;

    modalContent.innerHTML = html;
    dialog.scrollTop = 0;

    return true;
  } catch (e) {
    if (version === S.modalVersion) {
      modalContent.innerHTML =
        `<p class="error">${esc(e.message)}</p>`;
    }

    return false;
  }
}

// ==================================================
// 5. VIDEO CARDS
// ==================================================

function youtubeId(v) {
  try {
    const u = new URL(v);
    let id = '';

    if (u.hostname === 'youtu.be') {
      id = u.pathname.slice(1);
    } else if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      id = u.searchParams.get('v') ||
        u.pathname.split('/')[2] || '';
    }

    return /^[\w-]{11}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

function thumbnail(v) {
  const id = youtubeId(v.youtube_url);
  let url = safeUrl(v.thumbnail_url);

  if (
    url &&
    !/(^|\.)ytimg\.com$/.test(new URL(url).hostname)
  ) url = '';

  if (!url && id) {
    url = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }

  return url
    ? `<img src="${esc(url)}"
            alt="영상 썸네일"
            loading="lazy"
            referrerpolicy="no-referrer">`
    : '<span>▶ 외부 영상</span>';
}

function videoTitle(v) {
  return v.youtube_title ||
    v.song_title ||
    v.title ||
    short(v.memo, 40) ||
    '영상 보기';
}

function likeButton(type, id, count, liked) {
  return `
    <button type="button"
            class="community-like ${liked ? 'is-liked' : ''}"
            data-action="like"
            data-type="${esc(type)}"
            data-id="${esc(id)}"
            data-liked="${liked ? 'true' : 'false'}"
            aria-pressed="${liked ? 'true' : 'false'}"
            aria-label="좋아요">
      ${icon('heart')}
      <span>${esc(Number(count) || 0)}</span>
    </button>
  `;
}

function cards(list, own = false) {
  if (!arr(list).length) {
    return empty('등록된 영상이 없습니다.');
  }

  return `
    <div class="grid">
      ${arr(list).map(v => {
        const id = String(v.video_id);
        const assignment = v.type === 'assignment';

        S.videos.set(id, v);

        return `
          <article class="video ${assignment
            ? 'assignment' : 'practice'}">

            <div class="bar">
              ${btn(v.nickname || '회원', 'member', {
                id: v.member_id
              })}

              <span class="video-type">
                ${assignment ? 'ASSIGNMENT' : 'PRACTICE'}
              </span>
            </div>

            <button type="button"
                    class="thumb"
                    data-action="video"
                    data-id="${esc(id)}">
              ${thumbnail(v)}
            </button>

            <div class="info">
              ${btn(videoTitle(v), 'video', {
                id
              }, 'link video-title')}

              <div class="video-meta">
                ${esc(v.artist || '')}
                ${esc(date(v.created_at))}
              </div>

              ${v.memo
                ? `<div class="video-memo">
                    ${esc(short(v.memo))}
                   </div>`
                : ''}

              <div class="visibility-label">
                ${v.visibility === 'PUBLIC'
                  ? '◎ 전체 공개'
                  : '🔒 회원 공개'}
              </div>

              <div class="video-actions">
                ${likeButton(
                  'video', id,
                  v.like_count, v.liked_by_me
                )}

                ${btn('상세', 'video', {id})}

                ${own
                  ? btn('수정', 'editVideo', {id}) +
                    btn('삭제', 'deleteVideo', {
                      id, type: v.type
                    })
                  : ''}
              </div>
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

// ==================================================
// 6. HOME
// ==================================================

function challengeBoard(d) {
  const total = Number(
    d.active_members ?? d.total_members ?? 0
  );

  const done = Number(d.completed_members || 0);

  const rate = Math.max(0, Math.min(100,
    Number(d.completion_rate ??
      (total ? done / total * 100 : 0)) || 0
  ));

  const members = arr(d.members);

  return `
    <section class="panel challenge-board">

      <div class="line">
        <div class="challenge-count">
          ${esc(String(done).padStart(2, '0'))}
          <span>/ ${esc(total)}</span>
        </div>

        <div class="challenge-percent">
          ${esc(rate)}%
          <div><small>COMPLETED</small></div>
        </div>
      </div>

      <div class="challenge-progress"
           role="progressbar"
           aria-valuemin="0"
           aria-valuemax="100"
           aria-valuenow="${rate}">
        <span style="width:${rate}%"></span>
      </div>

      <div class="challenge-grid">
        ${members.map(m => `
          <button type="button"
                  class="challenge-tile"
                  data-action="member"
                  data-id="${esc(m.member_id)}">
            ${mark(itemStatus(m))}
            <span class="challenge-name">
              ${esc(m.nickname)}
            </span>
          </button>
        `).join('')}
      </div>

      <div class="challenge-legend">
        ${['ON_TIME','LATE','INCOMPLETE','PAUSED']
          .map(k => `
            <span>${mark(k)} ${STATUS[k][0]}</span>
          `).join('')}
      </div>

      <details class="challenge-details">
        <summary>회원별 과제곡 상세 현황</summary>

        <div class="challenge-rows">
          ${members.map(m => `
            <div class="challenge-row">
              <div>
                ${btn(m.nickname, 'member', {
                  id: m.member_id
                })}

                <div class="challenge-song">
                  ${m.song_title
                    ? btn(
                        [m.song_title, m.artist]
                          .filter(Boolean).join(' · '),
                        'related',
                        {id: m.member_id}
                      )
                    : '과제곡 미등록'}
                </div>
              </div>

              ${mark(itemStatus(m))}
            </div>
          `).join('')}
        </div>
      </details>
    </section>
  `;
}

async function homePage() {
  const d = await read('home');

  return `
    <small>MONTHLY CHALLENGE</small>
    <h1>${esc(ym(d.year, d.month))}</h1>

    ${challengeBoard(d)}

    <h2>RECENT VIDEOS</h2>
    ${cards(d.recent_videos)}
  `;
}

// ==================================================
// 7. VIDEO PAGE
// ==================================================

async function videoPage() {
  const members = await read('members');

  return `
    <h1>VIDEO</h1>

    <div class="filters" id="videoFilters">
      <select id="videoType" aria-label="영상 종류">
        <option value="all">전체 영상</option>
        <option value="assignment">과제</option>
        <option value="practice">연습</option>
      </select>

      <select id="videoPeriod" aria-label="조회 기간">
        <option value="all">전체 기간</option>
        <option value="month">이번 달</option>
        <option value="year">올해</option>
      </select>

      <select id="videoMember" aria-label="회원">
        <option value="">전체 회원</option>

        ${arr(members).map(m => `
          <option value="${esc(m.member_id)}">
            ${esc(m.nickname)}
          </option>
        `).join('')}
      </select>
    </div>

    <div id="videoResults"></div>
  `;
}

async function filterVideos() {
  const target = $('videoResults');

  if (!target) return;

  const version = ++S.filterVersion;
  const pageVersion = S.pageVersion;
  const p = period();
  const range = $('videoPeriod').value;

  target.innerHTML =
    '<p class="loading">불러오는 중…</p>';

  try {
    const result = await read('videos', {
      type: $('videoType').value,
      member_id: $('videoMember').value,
      year: range === 'all' ? '' : p.year,
      month: range === 'month' ? p.month : ''
    });

    if (
      version === S.filterVersion &&
      pageVersion === S.pageVersion &&
      target.isConnected
    ) {
      target.innerHTML = cards(result);
    }
  } catch (e) {
    if (
      version === S.filterVersion &&
      target.isConnected
    ) {
      target.textContent = e.message;
    }
  }
}

// ==================================================
// 8. YEARLY / MEMBER
// ==================================================

function months(list) {
  return `
    <div class="months">
      ${Array.from({length: 12}, (_, i) => {
        const m = i + 1;
        const item = arr(list).find(x => +x.month === m);
        const k = item ? itemStatus(item) : 'UNKNOWN';

        return `
          <div class="month"
               title="${m}월 ${esc(STATUS[k][0])}">
            <small>${m}</small>
            <strong class="status-${k}">
              ${esc(STATUS[k][1])}
            </strong>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

async function yearlyPage() {
  const year = S.year || period().year;
  const d = await read('yearly', {year});

  const years = [];

  for (let y = period().year; y >= 1900; y--) {
    years.push(`
      <option value="${y}" ${y === year ? 'selected' : ''}>
        ${y}
      </option>
    `);
  }

  return `
    <div class="line">
      <h1>YEARLY / ${year}</h1>

      <select id="yearFilter" aria-label="연도">
        ${years.join('')}
      </select>
    </div>

    ${arr(d.members).map(m => `
      <section class="panel">
        <div class="line">
          ${btn(m.nickname, 'member', {
            id: m.member_id, year
          })}

          <span class="status-ON_TIME">
            ${esc(m.completed_months || 0)}
            / ${esc(m.eligible_months ?? 12)}
          </span>
        </div>

        ${months(m.months)}
      </section>
    `).join('') || empty('기록이 없습니다.')}
  `;
}

async function openMember(id, year = period().year) {
  await loadModal(async () => {
    const d = await read('member', {
      member_id: id, year
    });

    return `
      <small>MEMBER RECORD / ${esc(year)}</small>
      <h2>${esc(d.nickname)}</h2>

      ${d.activity_status === 'WITHDRAWN'
        ? '<small>FORMER MEMBER</small>' : ''}

      ${stats([
        ['완료 월', d.completed_months],
        ['과제 영상', d.assignment_count],
        ['연습 영상', d.practice_count]
      ])}

      ${months(d.months)}

      <h2>월별 과제 기록</h2>

      <div class="panel">
        ${arr(d.months).map(m => `
          <div class="challenge-row">
            <div>
              <strong>${esc(m.month)}월</strong>
              <div class="challenge-song">
                ${esc([m.song_title, m.artist]
                  .filter(Boolean).join(' · '))}
              </div>
            </div>

            ${mark(itemStatus(m))}
          </div>
        `).join('')}
      </div>

      <h2>영상 기록</h2>
      ${cards(d.videos)}
    `;
  });
}

async function openRelated(id) {
  await loadModal(async () => {
    const p = period();

    const list = await read('videos', {
      type: 'assignment',
      member_id: id,
      year: p.year,
      month: p.month
    });

    return `<h2>이번 달 과제 영상</h2>${cards(list)}`;
  });
}

// ==================================================
// 9. MEMBER LOGIN / REGISTRATION
// ==================================================

function loginPage() {
  return `
    <h1>MY PAGE</h1>

    ${form('login',
      field('nickname', '닉네임', 'required maxlength="30"') +
      pin('pin', 'PIN'),
      '로그인'
    )}

    <h2>회원가입 / PIN 초기화</h2>

    ${form('register',
      field('nickname', '닉네임', 'required maxlength="30"') +
      pin('invite_code', '가입 인증코드') +
      pin('pin', '새 PIN') +
      pin('confirm', 'PIN 확인') +
      '<small>관리자에게 발급받은 인증코드가 필요합니다.</small>',
      '가입하기'
    )}
  `;
}

// ==================================================
// 10. VIDEO FORMS
// ==================================================

function linkFields(v = {}) {
  return `
    ${field('youtube_url', 'YouTube URL',
      `type="url" maxlength="2048"
       value="${esc(v.youtube_url)}"`
    )}

    ${field('external_url', '외부 URL',
      `type="url" maxlength="2048"
       value="${esc(v.external_url)}"`
    )}

    <label>
      메모 · 최대 500자

      <textarea name="memo"
                rows="4">${esc(v.memo)}</textarea>
    </label>

    <label>
      공개 범위

      <select name="visibility">
        <option value="MEMBERS"
          ${v.visibility !== 'PUBLIC' ? 'selected' : ''}>
          회원 공개
        </option>

        <option value="PUBLIC"
          ${v.visibility === 'PUBLIC' ? 'selected' : ''}>
          전체 공개
        </option>
      </select>
    </label>

    <small>
      사이트 내 열람 권한에만 적용됩니다.
    </small>
  `;
}

function songFields(v = {}, required = false) {
  return field('song_title', '곡명',
    `maxlength="200" ${required ? 'required' : ''}
     value="${esc(v.song_title)}"`
  ) + field('artist', '아티스트',
    `maxlength="100" ${required ? 'required' : ''}
     value="${esc(v.artist)}"`
  );
}

function periodPicker() {
  return `
    <label>
      과제 대상 월

      <select name="assignment_period" required>
        ${S.periods.map(p => `
          <option value="${p.year}-${p.month}"
            ${p.submission_status === 'ON_TIME'
              ? 'selected' : ''}>
            ${esc(ym(p.year, p.month))}
            · ${p.submission_status === 'LATE'
              ? '지각 제출' : '정상 제출'}
          </option>
        `).join('')}
      </select>
    </label>
  `;
}

function pauseFields() {
  return field('start_date', '활동 중단 시작일',
    `type="date" min="${today()}"
     value="${today()}" required`
  ) + field('return_date', '복귀 예정일 · 선택',
    `type="date" min="${today()}"`
  ) + '<small>복귀일을 비우면 무기한 중단됩니다.</small>';
}

// ==================================================
// 11. MY PAGE
// ==================================================

async function myPage() {
  if (!S.memberToken) return loginPage();

  const d = await member('myPage');

  S.ownVideos = arr(d.videos);
  S.periods = arr(d.assignment_periods);

  const y = d.yearly || {};
  const activity = d.activity_status || 'ACTIVE';

  const current = S.periods.find(
    p => p.submission_status === 'ON_TIME'
  ) || S.periods[0];

  const challenge = current?.challenge ||
    d.current_challenge || {};

  return `
    <small>MEMBER ARCHIVE</small>
    <h1>${esc(d.nickname)}</h1>

    ${d.can_submit && S.periods.length
      ? `
        <h2>과제곡 등록</h2>

        ${form('saveChallenge',
          periodPicker() +
          songFields(challenge, true)
        )}

        <h2>과제 영상 등록</h2>

        ${form('addAssignment',
          periodPicker() + linkFields(),
          '등록'
        )}
      `
      : '<div class="panel">현재 과제 등록이 불가능합니다.</div>'
    }

    <h2>자유 연습 등록</h2>

    ${form('addPractice',
      songFields() + linkFields(),
      '등록'
    )}

    <h2>활동 통계</h2>

    ${stats([
      ['완료 월', y.completed_months],
      ['과제 영상', y.assignment_count],
      ['연습 영상', y.practice_count]
    ])}

    ${months(y.months)}

    <h2>내 영상</h2>
    ${cards(S.ownVideos, true)}

    <h2>ACTIVITY STATUS</h2>

    <div class="panel">
      <div class="line">
        <strong>현재 활동 상태</strong>
        <span class="status-${status(activity)}">
          ${esc(STATUS[status(activity)][0])}
        </span>
      </div>

      ${arr(d.scheduled_changes).map(c => `
        <p>
          ${esc(date(c.effective_date))}
          · ${esc(STATUS[status(c.activity_status)][0])}
        </p>
      `).join('')}

      ${activity === 'PAUSED' ||
        arr(d.scheduled_changes).length
        ? btn(
            activity === 'PAUSED'
              ? '지금 복귀하기' : '중단 예약 취소',
            'resume', {}, ''
          )
        : ''}
    </div>

    ${form('myPause', pauseFields(), '활동 중단 설정')}

    <h2>PIN 변경</h2>

    ${form('changePin',
      pin('current_pin', '현재 PIN') +
      pin('new_pin', '새 PIN') +
      pin('confirm', '새 PIN 확인'),
      '변경'
    )}
  `;
}

function editVideo(id) {
  const v = S.ownVideos.find(
    item => String(item.video_id) === String(id)
  );

  if (!v) throw new Error('수정할 영상이 없습니다.');

  showModal(`
    <h2>영상 수정</h2>

    ${form('updateVideo',
      hidden('video_id', id) +
      hidden('type', v.type) +
      (v.type === 'practice' ? songFields(v) : '') +
      linkFields(v)
    )}
  `);
}

// ==================================================
// 12. VIDEO DETAIL
// ==================================================

function externalLink(url, label) {
  const safe = safeUrl(url);

  return safe
    ? `<a class="external-link"
          href="${esc(safe)}"
          target="_blank"
          rel="noopener noreferrer">
        ${esc(label)} ↗
       </a>`
    : '';
}

async function openVideo(id, focusId = '') {
  const ok = await loadModal(async () => {
    const v = await read('video', {video_id: id});

    return `
      <section>
        <small>
          ${v.type === 'assignment'
            ? 'ASSIGNMENT' : 'PRACTICE'}
        </small>

        <h2>${esc(videoTitle(v))}</h2>

        <div class="line">
          ${btn(v.nickname || '회원', 'member', {
            id: v.member_id
          })}
          <small>${esc(date(v.created_at))}</small>
        </div>

        <div class="detail-image">
          ${thumbnail(v)}
        </div>

        <p>
          ${esc([v.song_title, v.artist]
            .filter(Boolean).join(' · '))}
        </p>

        ${v.type === 'assignment'
          ? `<p>과제 대상 월: ${esc(ym(v.year, v.month))}</p>`
          : ''}

        <p class="muted">
          ${v.visibility === 'PUBLIC'
            ? '◎ 전체 공개' : '🔒 회원 공개'}
        </p>

        ${externalLink(v.youtube_url, 'YouTube에서 보기')}
        ${externalLink(v.external_url, '외부 영상 보기')}

        ${v.memo
          ? `<h2>MEMO</h2>
             <div class="panel full-memo">${esc(v.memo)}</div>`
          : ''}

        ${likeButton(
          'video', v.video_id,
          v.like_count, v.liked_by_me
        )}
      </section>

      <section id="communityArea">
        <h2>COMMENTS <small id="commentCount"></small></h2>

        ${S.memberToken
          ? composer() + '<div id="commentList"></div>'
          : `<p class="muted">
               댓글은 로그인 회원만 열람할 수 있습니다.
             </p>
             ${btn('로그인', 'goLogin', {}, 'primary')}`
        }
      </section>
    `;
  });

  if (!ok) return;

  S.videoId = String(id);

  if (S.memberToken) {
    updateLength();
    await refreshComments(focusId);
  }
}

// ==================================================
// 13. LIKES
// ==================================================

async function changeLike(b) {
  if (!S.memberToken) {
    toast('로그인 후 좋아요를 누를 수 있습니다.');
    return;
  }

  const type = b.dataset.type;
  const id = b.dataset.id;

  const related = Array.from(
    document.querySelectorAll('[data-action="like"]')
  ).filter(x =>
    x.dataset.type === type &&
    x.dataset.id === id
  );

  related.forEach(x => x.disabled = true);

  try {
    const result = await member(
      type === 'video'
        ? 'setVideoLike' : 'setCommentLike',
      {
        [type === 'video'
          ? 'video_id' : 'comment_id']: id,

        liked: b.dataset.liked !== 'true'
      }
    );

    related.forEach(x => {
      const liked = result.liked_by_me === true;

      x.dataset.liked = String(liked);
      x.classList.toggle('is-liked', liked);
      x.setAttribute('aria-pressed', String(liked));

      x.innerHTML =
        icon('heart') +
        `<span>${esc(result.like_count || 0)}</span>`;
    });

    const item = type === 'video'
      ? S.videos.get(id)
      : findComment(id);

    if (item) {
      item.like_count = result.like_count;
      item.liked_by_me = result.liked_by_me;
    }

    if (result.community_sync_pending) {
      toast('좋아요는 저장되었으나 알림 연동에 실패했습니다.');
    }
  } finally {
    related.forEach(x => x.disabled = false);
  }
}

// ==================================================
// 14. COMMENTS
// ==================================================

function composer() {
  return `
    <div class="community-composer">
      <div id="commentMode"
           class="comment-mode"
           hidden></div>

      <div class="mention-wrapper">
        <textarea id="commentInput"
          placeholder="댓글을 입력하세요. @닉네임으로 멘션할 수 있습니다."
          rows="3"
          aria-label="댓글 입력"></textarea>

        <div id="mentionSuggestions"
             class="mention-suggestions"
             hidden></div>
      </div>

      <div class="composer-footer">
        <small id="commentLength">0 / 500</small>

        <button type="button"
                id="commentSubmit"
                class="primary"
                data-action="submitComment">
          등록
        </button>
      </div>

      <p id="communityError" class="error"></p>
    </div>
  `;
}

function findComment(id) {
  for (const root of S.comments) {
    if (root.comment_id === id) return root;

    const reply = arr(root.replies).find(
      x => x.comment_id === id
    );

    if (reply) return reply;
  }

  return null;
}

function mentionText(content, mentions) {
  const text = String(content || '');

  const names = arr(mentions)
    .map(x => String(x.nickname || ''))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (!names.length) return esc(text);

  const pattern = names.map(
    n => ('@' + n).replace(
      /[.*+?^${}()|[\]\\]/g, '\\$&'
    )
  ).join('|');

  const regex = new RegExp(
    '(^|[\\s(\\[{"“‘])(' + pattern +
    ')(?=$|[\\s.,!?;:)\\]}"”’])',
    'giu'
  );

  let output = '';
  let last = 0;

  for (const match of text.matchAll(regex)) {
    const start = match.index + match[1].length;

    output += esc(text.slice(last, start));

    output += `<span class="mention-text">
      ${esc(match[2])}</span>`;

    last = start + match[2].length;
  }

  return output + esc(text.slice(last));
}

function commentHtml(c, reply = false) {
  const id = c.comment_id;
  const deleted = c.is_deleted === true;

  return `
    <article class="community-comment
      ${reply ? 'community-reply' : ''}
      ${deleted ? 'is-deleted' : ''}"
      data-comment-id="${esc(id)}">

      <div class="comment-avatar">
        ${deleted ? '−' : esc(short(c.nickname || '?', 1))}
      </div>

      <div class="comment-body">
        <div class="comment-header">
          ${deleted
            ? '<small>삭제된 댓글</small>'
            : btn(c.nickname || '회원', 'member', {
                id: c.member_id
              })
          }

          <small>${esc(date(c.created_at))}</small>

          ${c.is_edited ? '<small>수정됨</small>' : ''}
        </div>

        <div class="comment-content">
          ${deleted
            ? '삭제된 댓글입니다.'
            : mentionText(c.content, c.mentions)}
        </div>

        ${deleted ? '' : `
          <div class="comment-actions">
            ${likeButton(
              'comment', id,
              c.like_count, c.liked_by_me
            )}

            ${c.can_reply && !reply
              ? btn('답글', 'replyComment', {id}) : ''}

            ${c.can_edit
              ? btn('수정', 'editComment', {id}) : ''}

            ${c.can_delete
              ? btn('삭제', 'deleteComment', {id}) : ''}
          </div>
        `}

        ${reply ? '' : arr(c.replies)
          .map(x => commentHtml(x, true)).join('')}
      </div>
    </article>
  `;
}

async function refreshComments(focusId = '') {
  const version = S.modalVersion;
  const id = S.videoId;
  const list = $('commentList');

  if (!list || !S.memberToken || !id) return;

  try {
    const result = await member('getComments', {
      video_id: id
    });

    if (
      version !== S.modalVersion ||
      id !== S.videoId ||
      !list.isConnected
    ) return;

    S.comments = arr(result.comments);

    $('commentCount').textContent =
      String(result.comment_count || 0);

    list.innerHTML = S.comments.length
      ? S.comments.map(c => commentHtml(c)).join('')
      : empty('아직 댓글이 없습니다.');

    if (focusId) {
      const target = Array.from(
        list.querySelectorAll('[data-comment-id]')
      ).find(x => x.dataset.commentId === focusId);

      if (target) {
        target.scrollIntoView({block: 'center'});
        target.classList.add('comment-highlight');

        setTimeout(() => {
          target.classList.remove('comment-highlight');
        }, 2500);
      }
    }
  } catch (e) {
    if (
      version === S.modalVersion &&
      list.isConnected
    ) list.textContent = e.message;
  }
}

function updateLength() {
  const input = $('commentInput');
  if (!input) return;

  const n = Array.from(input.value).length;

  $('commentLength').textContent = `${n} / 500`;
  $('commentLength').classList.toggle('error', n > 500);

  $('commentSubmit').disabled =
    S.writing || n > 500 || !input.value.trim();
}

function clearComposer() {
  S.replyId = '';
  S.editId = '';
  S.mentions.clear();
  S.mentionVersion++;

  clearTimeout(S.mentionTimer);

  if (!$('commentInput')) return;

  $('commentInput').value = '';
  $('commentMode').hidden = true;
  $('commentSubmit').textContent = '등록';
  $('mentionSuggestions').hidden = true;

  updateLength();
}

function commentMode(mode, id) {
  const c = findComment(id);
  const input = $('commentInput');

  if (!c || !input || S.writing) return;

  if (
    (mode === 'reply' && !c.can_reply) ||
    (mode === 'edit' && !c.can_edit)
  ) return;

  if (
    input.value.trim() &&
    !confirm('작성 중인 내용을 변경할까요?')
  ) return;

  clearComposer();

  if (mode === 'reply') {
    S.replyId = id;
  } else {
    S.editId = id;
    input.value = c.content || '';

    arr(c.mentions).forEach(m => {
      S.mentions.set(m.member_id, m.nickname);
    });
  }

  $('commentMode').hidden = false;

  $('commentMode').innerHTML = `
    <div class="line">
      <span>
        ${esc(c.nickname)}
        ${mode === 'reply' ? '님에게 답글' : '댓글 수정 중'}
      </span>

      ${btn('취소', 'cancelComment')}
    </div>
  `;

  $('commentSubmit').textContent =
    mode === 'reply' ? '답글 등록' : '수정 저장';

  input.focus();
  input.scrollIntoView({block: 'nearest'});

  updateLength();
}

// ==================================================
// 15. MENTIONS
// ==================================================

function mentionQuery(input) {
  const end = input.selectionStart;
  const before = input.value.slice(0, end);
  const start = before.lastIndexOf('@');

  if (start < 0) return null;

  const previous = before[start - 1] || '';

  if (
    previous &&
    !/[\s(\[{"'“‘]/u.test(previous)
  ) return null;

  const query = before.slice(start + 1);

  if (
    Array.from(query).length > 30 ||
    /[\n@.,!?;:)\]}"”’]/u.test(query)
  ) return null;

  return {start, end, query};
}

function searchMentions(input) {
  clearTimeout(S.mentionTimer);

  const version = ++S.mentionVersion;
  const modalVersion = S.modalVersion;
  const q = mentionQuery(input);

  if (!q || !S.memberToken) {
    $('mentionSuggestions').hidden = true;
    return;
  }

  S.mentionTimer = setTimeout(async () => {
    try {
      const result = await member('searchMentionMembers', {
        query: q.query
      });

      if (
        version !== S.mentionVersion ||
        modalVersion !== S.modalVersion ||
        !input.isConnected
      ) return;

      const area = $('mentionSuggestions');

      area.innerHTML = arr(result.members).map(m =>
        btn('@' + m.nickname, 'selectMention', {
          id: m.member_id,
          nickname: m.nickname
        }, '')
      ).join('') || '<small>일치하는 회원이 없습니다.</small>';

      area.hidden = false;
    } catch {
      if (
        version === S.mentionVersion &&
        $('mentionSuggestions')
      ) $('mentionSuggestions').hidden = true;
    }
  }, 250);
}

function selectMention(b) {
  const input = $('commentInput');
  const q = input && mentionQuery(input);

  if (!q) return;

  const id = b.dataset.id;
  const nickname = b.dataset.nickname;

  if (!S.mentions.has(id) && S.mentions.size >= 10) {
    toast('멘션은 최대 10명까지 가능합니다.');
    return;
  }

  input.setRangeText(
    '@' + nickname + ' ',
    q.start, q.end, 'end'
  );

  S.mentions.set(id, nickname);
  S.mentionVersion++;

  $('mentionSuggestions').hidden = true;

  input.focus();
  updateLength();
}

function selectedMentionIds(content) {
  const text = content.normalize('NFKC').toLowerCase();
  const ids = [];

  S.mentions.forEach((nickname, id) => {
    const name = ('@' + nickname)
      .normalize('NFKC').toLowerCase();

    let start = 0;
    let index;

    while ((index = text.indexOf(name, start)) !== -1) {
      const before = text[index - 1] || '';
      const after = text[index + name.length] || '';

      if (
        (!before || /[\s(\[{"'“‘]/u.test(before)) &&
        (!after || /[\s.,!?;:)\]}"'”’]/u.test(after))
      ) {
        ids.push(id);
        break;
      }

      start = index + 1;
    }
  });

  return ids;
}

// ==================================================
// 16. COMMENT WRITES
// ==================================================

async function submitComment() {
  const input = $('commentInput');

  if (!input || S.writing || !S.videoId) return;

  const content = input.value.trim();

  if (!content || Array.from(content).length > 500) {
    throw new Error('댓글은 1~500자까지 입력 가능합니다.');
  }

  const version = S.modalVersion;

  const data = {
    video_id: S.videoId,
    content,
    mentioned_member_ids: selectedMentionIds(content)
  };

  const action = S.editId
    ? 'updateComment' : 'addComment';

  if (S.editId) {
    data.comment_id = S.editId;
  } else {
    data.parent_id = S.replyId || '';
  }

  S.writing = true;
  updateLength();

  try {
    const result = await member(action, data);

    if (version !== S.modalVersion) return;

    clearComposer();

    await refreshComments(result.comment_id || '');

    if (result.community_sync_pending) {
      toast('댓글은 저장되었으나 일부 알림 연동에 실패했습니다.');
    }
  } finally {
    S.writing = false;
    updateLength();
  }
}

async function deleteComment(id) {
  if (S.writing || !confirm('댓글을 삭제할까요?')) return;

  const version = S.modalVersion;
  S.writing = true;

  try {
    await member('deleteComment', {comment_id: id});

    if (version !== S.modalVersion) return;

    if (S.editId === id || S.replyId === id) {
      clearComposer();
    }

    await refreshComments();
  } finally {
    S.writing = false;
    updateLength();
  }
}

// ==================================================
// 17. NOTIFICATIONS
// ==================================================

function updateBadge(count) {
  S.unread = Math.max(0, Number(count) || 0);

  const badge = $('notificationBadge');

  if (badge) {
    badge.hidden = S.unread === 0;
    badge.textContent = S.unread > 99 ? '99+' : S.unread;
  }
}

async function pollNotifications() {
  if (!S.memberToken || document.hidden || S.polling) {
    return;
  }

  S.polling = true;
  const version = S.authVersion;

  try {
    const result = await member(
      'getUnreadNotificationCount'
    );

    if (version === S.authVersion) {
      updateBadge(
        typeof result === 'number'
          ? result : result.unread_count
      );
    }
  } catch {
    // 자동 갱신 실패 시 기존 표시 유지
  } finally {
    S.polling = false;
  }
}

function notificationHtml(n) {
  const messages = {
    VIDEO_COMMENT: '회원님의 영상에 댓글을 남겼습니다.',
    COMMENT_REPLY: '회원님의 댓글에 답글을 남겼습니다.',
    VIDEO_LIKE: '회원님의 영상에 좋아요를 눌렀습니다.',
    COMMENT_LIKE: '회원님의 댓글에 좋아요를 눌렀습니다.',
    MENTION: '댓글에서 회원님을 멘션했습니다.'
  };

  return `
    <button type="button"
      class="notification-item ${n.is_read ? '' : 'is-unread'}"
      data-action="followNotification"
      data-id="${esc(n.notification_id)}"
      data-video-id="${esc(n.video_id)}"
      data-comment-id="${esc(n.comment_id)}"
      data-read="${n.is_read ? 'true' : 'false'}">

      ${icon(n.type.includes('LIKE') ? 'heart' : 'bell')}

      <span class="notification-body">
        <strong>${esc(n.actor_nickname || '회원')}</strong>
        <span>${esc(messages[n.type] || '새로운 활동')}</span>
        <small>${esc(date(n.created_at))}</small>
      </span>

      ${n.is_read ? '' : '<span class="unread-dot"></span>'}
    </button>
  `;
}

async function openNotifications() {
  await loadModal(async () => {
    const result = await member('getNotifications', {
      offset: 0
    });

    S.offset = result.next_offset || 0;
    updateBadge(result.unread_count);

    return `
      <div class="line">
        <h2>NOTIFICATIONS</h2>
        ${btn('모두 읽음', 'readAll')}
      </div>

      <p class="muted">
        읽지 않은 알림 ${esc(result.unread_count || 0)}개
      </p>

      <div id="notificationList">
        ${arr(result.notifications).map(notificationHtml)
          .join('') || empty('새로운 알림이 없습니다.')}
      </div>

      <button type="button"
              id="notificationMore"
              data-action="moreNotifications"
              ${result.has_more ? '' : 'hidden'}>
        더 보기
      </button>
    `;
  });
}

async function moreNotifications() {
  const list = $('notificationList');
  const version = S.modalVersion;

  if (!list) return;

  const result = await member('getNotifications', {
    offset: S.offset
  });

  if (
    version !== S.modalVersion ||
    !list.isConnected
  ) return;

  const existing = new Set(Array.from(
    list.querySelectorAll('[data-id]')
  ).map(x => x.dataset.id));

  list.insertAdjacentHTML('beforeend',
    arr(result.notifications)
      .filter(x => !existing.has(x.notification_id))
      .map(notificationHtml).join('')
  );

  S.offset = result.next_offset ?? S.offset;
  $('notificationMore').hidden = !result.has_more;

  updateBadge(result.unread_count);
}

async function followNotification(b) {
  const version = S.modalVersion;

  if (b.dataset.read !== 'true') {
    await member('readNotification', {
      notification_id: b.dataset.id
    });
  }

  if (version !== S.modalVersion) return;

  await openVideo(
    b.dataset.videoId,
    b.dataset.commentId
  );

  pollNotifications();
}

// ==================================================
// 18. ADMIN LOGIN
// ==================================================

function adminLoginPage() {
  return `
    <small>ADMIN CONSOLE</small>
    <h1>ADMIN LOGIN</h1>

    ${form('adminLogin',
      field('password', '관리자 비밀번호',
        'type="password" required autocomplete="current-password"'
      ),
      '관리자 로그인'
    )}
  `;
}

// ==================================================
// 19. ADMIN MEMBERS
// ==================================================

function adminMemberHtml(m) {
  const id = m.member_id;

  const withdrawn =
    m.activity_status === 'WITHDRAWN' ||
    m.status === 'INACTIVE';

  const state = withdrawn
    ? 'WITHDRAWN'
    : m.status === 'PENDING'
      ? 'PENDING'
      : status(m.activity_status || 'ACTIVE');

  return `
    <article class="admin-member"
      data-admin-name="${esc(m.nickname)}">

      <div class="line">
        <strong>${esc(m.nickname)}</strong>

        <span class="status-${state}">
          ${esc(STATUS[state][0])}
        </span>
      </div>

      <p class="muted">
        과제 ${esc(m.assignment_count || 0)}
        · 연습 ${esc(m.practice_count || 0)}
      </p>

      <div class="actions">
        ${btn('닉네임 변경', 'adminRename', {id}, '')}
        ${btn('활동 이력', 'adminHistory', {id}, '')}

        ${withdrawn
          ? btn('재가입', 'adminRejoin', {id}, '')
          : `
            ${btn('PIN 초기화', 'adminReset', {id}, '')}

            ${m.status === 'PENDING'
              ? btn('인증코드 발급', 'adminInvite', {id}, '')
              : ''}

            ${btn('활동 중단', 'adminPause', {id}, '')}
            ${btn('복귀', 'adminResume', {id}, '')}
            ${btn('탈퇴', 'adminWithdraw', {id}, 'danger')}
          `}
      </div>
    </article>
  `;
}

async function adminPage() {
  if (!S.adminToken) return adminLoginPage();

  const result = await admin('adminMembers');

  S.adminMembers = Array.isArray(result)
    ? result : arr(result.members);

  const active = S.adminMembers.filter(
    m => m.activity_status === 'ACTIVE' &&
      m.status === 'ACTIVE'
  ).length;

  const paused = S.adminMembers.filter(
    m => m.activity_status === 'PAUSED'
  ).length;

  const withdrawn = S.adminMembers.filter(
    m => m.activity_status === 'WITHDRAWN'
  ).length;

  return `
    <small>ADMIN CONSOLE</small>

    <div class="line">
      <h1>MEMBER MANAGEMENT</h1>
      ${btn('관리자 로그아웃', 'adminLogout', {}, '')}
    </div>

    ${stats([
      ['활동 회원', active],
      ['활동 중단', paused],
      ['탈퇴 회원', withdrawn]
    ])}

    <h2>신규 회원 생성</h2>

    ${form('adminCreateMember',
      field('nickname', '닉네임',
        'required maxlength="30"'
      ) +
      '<small>초기 PIN: 000000</small>',
      '회원 추가'
    )}

    <div class="line">
      <h2>회원 관리</h2>

      <input id="adminSearch"
             placeholder="닉네임 검색"
             aria-label="닉네임 검색">
    </div>

    <div id="adminMemberList">
      ${S.adminMembers.map(adminMemberHtml).join('')}
    </div>

    <h2>ASSIGNMENT MANAGEMENT</h2>

    <div class="panel actions">
      ${btn('과제 대상 월 수정', 'adminAssignments', {}, '')}
      ${btn('전체 영상 조회', 'adminVideos', {}, '')}
    </div>

    <h2>COMMUNITY MANAGEMENT</h2>

    ${form('adminDeleteComment',
      field('comment_id', '삭제할 댓글 ID', 'required'),
      '댓글 삭제'
    )}

    <small>
      관리자 전용 댓글 목록은 백엔드 보완 후 연결됩니다.
    </small>

    <h2>SYSTEM</h2>

    <div class="panel actions">
      ${btn('관리자 작업 이력', 'adminAudit', {}, '')}
      ${btn('서버 캐시 초기화', 'adminClearCache', {}, '')}
    </div>
  `;
}

// ==================================================
// 20. ADMIN MEMBER ACTIONS
// ==================================================

function adminMember(id) {
  const m = S.adminMembers.find(
    x => String(x.member_id) === String(id)
  );

  if (!m) throw new Error('회원을 찾을 수 없습니다.');

  return m;
}

function adminMemberForm(action, id) {
  const m = adminMember(id);
  let body = hidden('member_id', id);
  let title = '';

  switch (action) {
    case 'adminRenameMember':
      title = '닉네임 변경';

      body += field('nickname', '새 닉네임',
        `required maxlength="30"
         value="${esc(m.nickname)}"`
      );
      break;

    case 'adminPauseMember':
      title = '활동 중단';
      body += pauseFields();
      break;

    case 'adminWithdrawMember':
      title = '회원 탈퇴';

      body += field('reason', '탈퇴 사유', 'maxlength="200"');

      body += `
        <p class="muted">
          로그인 권한은 종료되지만
          기존 영상과 과제 기록은 유지됩니다.
        </p>
      `;
      break;
  }

  showModal(`
    <h2>${esc(title)}</h2>
    <p>${esc(m.nickname)}</p>
    ${form(action, body)}
  `);
}

function showInvite(result) {
  const code = result?.invite_code;

  if (!code) return false;

  showModal(`
    <h2>가입 인증코드</h2>

    <p>${esc(result.nickname || '')}</p>

    <small>초기 PIN</small>
    <p class="admin-secret">000000</p>

    <small>가입 인증코드</small>
    <p class="admin-secret">${esc(code)}</p>

    <p>만료: ${esc(result.expires_at || '')}</p>

    ${btn('인증코드 복사', 'copyInvite', {
      code
    }, 'primary')}

    <p class="muted">
      해당 회원에게만 전달해주세요.
    </p>
  `);

  return true;
}

async function adminMutation(action, id, message) {
  if (!confirm(message)) return;

  const result = await admin(action, {
    member_id: id
  });

  await render();

  if (!showInvite(result)) {
    toast('처리 완료');
  }
}

function historyHtml(result) {
  const rows = Array.isArray(result)
    ? result
    : arr(result?.history || result?.records ||
          result?.items || result?.logs);

  if (!rows.length) {
    return empty('조회된 이력이 없습니다.');
  }

  return rows.map(row => `
    <div class="history-row">
      ${Object.entries(row)
        .filter(([key]) =>
          !/pin|hash|salt|token|password|invite_code/i.test(key)
        )
        .map(([key, value]) => `
          <div>
            <small>${esc(key)}</small>
            · ${esc(
              typeof value === 'object'
                ? JSON.stringify(value)
                : value
            )}
          </div>
        `).join('')}
    </div>
  `).join('');
}

async function adminHistory(id) {
  await loadModal(async () => {
    const result = await admin('adminActivityHistory', {
      member_id: id
    });

    return `
      <h2>활동 이력</h2>
      ${historyHtml(result)}
    `;
  });
}

// ==================================================
// 21. ADMIN VIDEOS / ASSIGNMENT
// ==================================================

async function adminVideoList(assignments = false) {
  await loadModal(async () => {
    const list = await admin('adminVideos', {
      type: assignments ? 'assignment' : 'all'
    });

    return `
      <h2>
        ${assignments ? '과제 대상 월 수정' : '전체 영상'}
      </h2>

      ${arr(list).map(v => `
        <div class="panel">
          <div class="line">
            <strong>${esc(v.nickname)}</strong>

            <small>
              ${esc(v.type)}
              · ${esc(ym(v.year, v.month))}
            </small>
          </div>

          <p>${esc(videoTitle(v))}</p>

          <small>
            등록일: ${esc(date(v.created_at))}
            · ${esc(v.visibility)}
          </small>

          <div class="actions">
            ${externalLink(v.youtube_url, 'YouTube')}
            ${externalLink(v.external_url, '외부 영상')}

            ${v.type === 'assignment'
              ? btn('대상 월 변경', 'adminMove', {
                  id: v.video_id,
                  year: v.year,
                  month: v.month
                }, '')
              : ''}
          </div>
        </div>
      `).join('') || empty('영상이 없습니다.')}
    `;
  });
}

function adminMoveForm(b) {
  showModal(`
    <h2>과제 대상 월 변경</h2>

    ${form('adminMoveAssignment',
      hidden('video_id', b.dataset.id) +

      field('year', '대상 연도',
        `type="number" min="1900"
         max="${period().year}"
         value="${esc(b.dataset.year)}" required`
      ) +

      field('month', '대상 월',
        `type="number" min="1" max="12"
         value="${esc(b.dataset.month)}" required`
      ) +

      field('reason', '수정 사유',
        'maxlength="200" required'
      ) +

      '<small>실제 영상 등록일은 변경하지 않습니다.</small>'
    )}
  `);
}

// ==================================================
// 22. PAGE ROUTER
// ==================================================

function page() {
  const hash = location.hash.slice(1).split('?')[0];

  return hash === 'my'
    ? 'mypage' : hash || 'home';
}

async function render() {
  const version = ++S.pageVersion;

  S.filterVersion++;
  S.videos.clear();
  S.ownVideos = [];

  closeModal();
  renderHeader();

  const current = page();

  document.querySelectorAll('nav [data-page]')
    .forEach(a => {
      a.classList.toggle(
        'active',
        a.dataset.page === current
      );
    });

  app.innerHTML =
    '<p class="loading">불러오는 중…</p>';

  try {
    let html;

    switch (current) {
      case 'home':
        html = await homePage();
        break;

      case 'mypage':
        html = await myPage();
        break;

      case 'video':
        html = await videoPage();
        break;

      case 'yearly':
        html = await yearlyPage();
        break;

      case 'admin':
        html = await adminPage();
        break;

      default:
        location.hash = 'home';
        return;
    }

    if (version !== S.pageVersion) return;

    app.innerHTML = html;

    if (current === 'video') {
      await filterVideos();
    }
  } catch (e) {
    if (version !== S.pageVersion) return;

    app.innerHTML = `
      <p class="error">${esc(e.message)}</p>

      <div class="actions">
        ${btn('다시 시도', 'retry', {}, '')}

        ${current === 'admin' && S.adminToken
          ? btn('관리자 로그인 초기화', 'clearAdmin', {}, '')
          : ''}

        ${S.memberToken
          ? btn('회원 로그인 초기화', 'clearMember', {}, '')
          : ''}
      </div>
    `;
  }
}

// ==================================================
// 23. FORM VALIDATION
// ==================================================

function prepareData(action, data) {
  if ('confirm' in data) {
    if (data.confirm !== (data.new_pin || data.pin)) {
      throw new Error('PIN이 일치하지 않습니다.');
    }

    delete data.confirm;
  }

  if (
    action === 'register' && data.pin === '000000' ||
    action === 'changePin' && data.new_pin === '000000'
  ) {
    throw new Error('초기 PIN은 사용할 수 없습니다.');
  }

  if (data.assignment_period) {
    const [year, month] = data.assignment_period
      .split('-').map(Number);

    data.year = year;
    data.month = month;

    delete data.assignment_period;
  }

  if (
    ['addAssignment','addPractice','updateVideo']
      .includes(action)
  ) {
    if (
      !String(data.youtube_url || '').trim() &&
      !String(data.external_url || '').trim()
    ) {
      throw new Error('영상 URL을 하나 이상 입력해주세요.');
    }

    if (Array.from(data.memo || '').length > 500) {
      throw new Error('메모는 최대 500자입니다.');
    }

    if (!['PUBLIC','MEMBERS'].includes(data.visibility)) {
      throw new Error('공개 범위를 확인해주세요.');
    }
  }

  if (
    data.return_date &&
    data.start_date &&
    data.return_date <= data.start_date
  ) {
    throw new Error('복귀일은 시작일 이후여야 합니다.');
  }

  if (action === 'adminMoveAssignment') {
    data.year = Number(data.year);
    data.month = Number(data.month);

    const p = period();

    if (
      data.year > p.year ||
      data.year === p.year && data.month > p.month
    ) {
      throw new Error('미래 월로 변경할 수 없습니다.');
    }
  }

  return data;
}

// ==================================================
// 24. FORM SUBMISSION
// ==================================================

const MEMBER_FORMS = new Set([
  'changePin',
  'saveChallenge',
  'addAssignment',
  'addPractice',
  'updateVideo',
  'myPause'
]);

const ADMIN_FORMS = new Set([
  'adminCreateMember',
  'adminRenameMember',
  'adminPauseMember',
  'adminWithdrawMember',
  'adminMoveAssignment',
  'adminDeleteComment'
]);

document.addEventListener('submit', async event => {
  const f = event.target.closest('form[data-form]');

  if (!f) return;

  event.preventDefault();

  const action = f.dataset.form;
  const submit = f.querySelector('[type="submit"]');
  const errorArea = f.querySelector('.error');

  if (submit.disabled) return;

  submit.disabled = true;
  errorArea.textContent = '';

  try {
    const data = prepareData(
      action,
      Object.fromEntries(new FormData(f))
    );

    let result;

    if (
      ['myPause','adminPauseMember',
       'adminWithdrawMember','adminDeleteComment',
       'adminMoveAssignment'].includes(action)
    ) {
      if (!confirm('선택한 작업을 실행할까요?')) return;
    }

    if (['login','register','adminLogin'].includes(action)) {
      result = await api(action, data, 'auth');
    } else if (MEMBER_FORMS.has(action)) {
      result = await member(action, data);
    } else if (ADMIN_FORMS.has(action)) {
      result = await admin(action, data);
    } else {
      throw new Error('지원하지 않는 작업입니다.');
    }

    if (action === 'login' || action === 'adminLogin') {
      if (!result?.token) {
        throw new Error('인증 정보를 받지 못했습니다.');
      }

      setToken(
        action === 'adminLogin' ? 'admin' : 'member',
        result.token
      );
    }

    if (action === 'changePin') {
      setToken('member', '');
    }

    await render();

    if (action === 'login') {
      pollNotifications();
    }

    if (action === 'register') {
      toast('등록 완료. 새 PIN으로 로그인해주세요.');
    } else if (action === 'changePin') {
      toast('PIN 변경 완료. 다시 로그인해주세요.');
    } else if (!showInvite(result)) {
      toast('처리 완료');
    }
  } catch (e) {
    if (errorArea.isConnected) {
      errorArea.textContent = e.message;
    } else {
      toast(e.message);
    }
  } finally {
    submit.disabled = false;
  }
});

// ==================================================
// 25. CLICK EVENTS
// ==================================================

document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action]');

  if (!b || b.disabled) return;

  const action = b.dataset.action;
  const id = b.dataset.id;

  b.disabled = true;

  try {
    switch (action) {
      case 'closeModal':
        closeModal();
        break;

      case 'retry':
        await render();
        break;

      case 'clearMember':
        setToken('member', '');
        await render();
        break;

      case 'clearAdmin':
        setToken('admin', '');
        await render();
        break;

      case 'logout':
        await logout('member');
        break;

      case 'adminLogout':
        await logout('admin');
        break;

      case 'goLogin':
        closeModal();

        if (page() === 'mypage') {
          await render();
        } else {
          location.hash = 'mypage';
        }
        break;

      case 'member':
        await openMember(id,
          Number(b.dataset.year ||
            (page() === 'yearly'
              ? S.year || period().year
              : period().year))
        );
        break;

      case 'related':
        await openRelated(id);
        break;

      case 'video':
        await openVideo(id);
        break;

      case 'editVideo':
        editVideo(id);
        break;

      case 'deleteVideo':
        if (confirm('영상을 삭제할까요?')) {
          await member('deleteVideo', {
            video_id: id,
            type: b.dataset.type
          });

          await render();
          toast('삭제 완료');
        }
        break;

      case 'resume':
        if (confirm('복귀 또는 중단 예약을 취소할까요?')) {
          await member('myResume');
          await render();
        }
        break;

      case 'like':
        await changeLike(b);
        break;

      case 'replyComment':
        commentMode('reply', id);
        break;

      case 'editComment':
        commentMode('edit', id);
        break;

      case 'cancelComment':
        clearComposer();
        break;

      case 'submitComment':
        await submitComment();
        break;

      case 'deleteComment':
        await deleteComment(id);
        break;

      case 'selectMention':
        selectMention(b);
        break;

      case 'notifications':
        await openNotifications();
        break;

      case 'moreNotifications':
        await moreNotifications();
        break;

      case 'followNotification':
        await followNotification(b);
        break;

      case 'readAll':
        await member('readAllNotifications');
        updateBadge(0);
        await openNotifications();
        break;

      case 'adminRename':
        adminMemberForm('adminRenameMember', id);
        break;

      case 'adminPause':
        adminMemberForm('adminPauseMember', id);
        break;

      case 'adminWithdraw':
        adminMemberForm('adminWithdrawMember', id);
        break;

      case 'adminReset':
        await adminMutation(
          'adminResetPin', id,
          'PIN을 초기화하고 기존 로그인 권한을 종료할까요?'
        );
        break;

      case 'adminInvite':
        await adminMutation(
          'adminIssueInvite', id,
          '새 가입 인증코드를 발급할까요?'
        );
        break;

      case 'adminRejoin':
        await adminMutation(
          'adminRejoinMember', id,
          '기존 기록을 유지한 채 재가입 처리할까요?'
        );
        break;

      case 'adminResume':
        await adminMutation(
          'adminResumeMember', id,
          '활동 복귀 처리할까요?'
        );
        break;

      case 'adminHistory':
        await adminHistory(id);
        break;

      case 'adminAssignments':
        await adminVideoList(true);
        break;

      case 'adminVideos':
        await adminVideoList(false);
        break;

      case 'adminMove':
        adminMoveForm(b);
        break;

      case 'adminAudit':
        await loadModal(async () => `
          <h2>관리자 작업 이력</h2>
          ${historyHtml(await admin('adminAuditHistory'))}
        `);
        break;

      case 'adminClearCache':
        if (confirm('서버 캐시를 초기화할까요?')) {
          await admin('adminClearCache');
          toast('캐시 초기화 완료');
        }
        break;

      case 'copyInvite':
        await navigator.clipboard.writeText(
          b.dataset.code
        );

        toast('인증코드 복사 완료');
        break;
    }
  } catch (e) {
    const errorArea = $('communityError');

    if (errorArea) {
      errorArea.textContent = e.message;
    } else {
      toast(e.message);
    }
  } finally {
    b.disabled = false;

    if (action === 'submitComment') {
      updateLength();
    }
  }
});

// ==================================================
// 26. INPUT EVENTS
// ==================================================

document.addEventListener('input', event => {
  const input = event.target;

  if (input.id === 'commentInput') {
    updateLength();

    if (!event.isComposing) {
      searchMentions(input);
    }
  }

  if (input.id === 'adminSearch') {
    const query = input.value
      .normalize('NFKC').toLowerCase();

    document.querySelectorAll('[data-admin-name]')
      .forEach(item => {
        item.hidden = !item.dataset.adminName
          .normalize('NFKC')
          .toLowerCase()
          .includes(query);
      });
  }
});

document.addEventListener('compositionend', event => {
  if (event.target.id === 'commentInput') {
    updateLength();
    searchMentions(event.target);
  }
});

document.addEventListener('change', event => {
  const target = event.target;

  if (target.closest('#videoFilters')) {
    filterVideos();
  }

  if (target.id === 'yearFilter') {
    S.year = Number(target.value);
    render();
  }

  if (
    target.name === 'assignment_period' &&
    target.closest('form[data-form="saveChallenge"]')
  ) {
    const f = target.closest('form');

    const p = S.periods.find(
      x => `${x.year}-${x.month}` === target.value
    );

    f.elements.song_title.value =
      p?.challenge?.song_title || '';

    f.elements.artist.value =
      p?.challenge?.artist || '';
  }
});

document.addEventListener('pointerdown', event => {
  if (event.target.closest('[data-action="selectMention"]')) {
    event.preventDefault();
  }

  if (
    $('mentionSuggestions') &&
    !event.target.closest('.mention-wrapper')
  ) {
    S.mentionVersion++;
    $('mentionSuggestions').hidden = true;
  }
});

document.addEventListener('keydown', event => {
  if (
    event.target.id !== 'commentInput' ||
    event.isComposing
  ) return;

  if (
    event.key === 'Escape' &&
    !$('mentionSuggestions').hidden
  ) {
    event.preventDefault();
    S.mentionVersion++;
    $('mentionSuggestions').hidden = true;
  }

  if (
    event.key === 'Enter' &&
    (event.metaKey || event.ctrlKey)
  ) {
    event.preventDefault();

    submitComment().catch(e => toast(e.message));
  }
});

// ==================================================
// 27. LIFECYCLE / CACHE SAFETY
// ==================================================

dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeModal();
});

window.addEventListener('hashchange', render);

window.addEventListener('pageshow', event => {
  if (!event.persisted) return;

  S.memberToken =
    sessionStorage.getItem('jrock_token') || '';

  S.adminToken =
    sessionStorage.getItem('jrock_admin_token') || '';

  S.authVersion++;

  render();
  pollNotifications();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    pollNotifications();
  }
});

setInterval(pollNotifications, 60000);

// ==================================================
// 28. START
// ==================================================

S.year = period().year;

render();
pollNotifications();
