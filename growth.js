"use strict";
window.GrowthView = (() => {
  const e = value => String(value ?? "").replace(/[&<>"']/g, c =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const button = (label, attrs) => '<button type="button" class="button" '+attrs+'>'+e(label)+'</button>';
  const art=id=>/^icon-\d{3}$/.test(id)?'<img width="44" height="44" loading="lazy" alt="프로필 아이콘" src="./assets/icons/'+id+'.svg">':"";
  const option=(v,label)=>'<option value="'+e(v)+'">'+e(label)+'</option>';
  const rankMetrics={xp:"누적 XP",achievements:"획득 업적"};
  const rankProfile=row=>window.MemberProfileView?.render(row.member_id,row.nickname,"sm")||e(row.nickname);
  const rankList=rows=>rows.map(row=>'<li class="p0-rank-row"><strong class="rank-number">'+Number(row.rank)+'위</strong>'+rankProfile(row)+'<span class="rank-score">'+Number(row.score).toLocaleString("ko-KR")+(row.mine?' · 나':'')+'</span></li>').join("");
  const instruments=["피크","음반","앰프","드럼","기타","건반","헤드폰","음표","마이크","별"];
  const paths=["M4 5Q12 0 20 5Q19 14 12 21Q5 14 4 5Z","M12 3a9 9 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0","M3 5h18v15H3zM6 9h12M7 13h10M7 16h10","M3 8q9-6 18 0v9q-9 6-18 0zM4 9l4 8 4-7 4 7 4-8","M4 18q-3-5 3-7l3 1 7-9 3 2-8 9q3 6-3 7z","M3 6h18v12H3zM7 6v12m4-12v12m5-12v12","M3 14v-2a9 9 0 0 1 18 0v5h-4v-6h4M3 11h4v7H3z","M9 17V6l11-3v12m-11 2c-5-4-9 3-4 4q4 1 4-4m11-2c-6-3-8 3-4 4q4 0 4-4","M8 11a5 5 0 1 1 7 1l-8 9-3-3zM9 5l7 6","M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"];
  const badges=["○","◇","△","□","＋","≋","♩","✧","♭","∞"];
  function icon(id) {
    const n=Number(id)||0;
    return '<svg width="38" height="38" viewBox="0 0 32 32" role="img" aria-label="'+instruments[n%10]+' '+badges[Math.floor(n/10)]+'"><path d="'+paths[n%10]+'" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="18" y="30" fill="currentColor" font-size="14">'+badges[Math.floor(n/10)]+'</text></svg>';
  }
  function calendar(root,videos,today) {
    const dates=new Map();
    for(const v of videos){
      const t=Date.parse(v.created_at);if(!Number.isFinite(t))continue;
      const day=new Date(t+32400000).toISOString().slice(0,10);
      if(!dates.has(day))dates.set(day,[]);dates.get(day).push(v);
    }
    let selected=today;
    function draw(){
      const month=selected.slice(0,7), start=new Date(month+"-01T00:00:00Z");
      const length=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
      const cells=Array.from({length:length},(_,i)=>{
        const day=month+"-"+String(i+1).padStart(2,"0"),items=dates.get(day)||[];
        const p=items.filter(v=>String(v.type).toLowerCase()!=="assignment").length;
        const a=items.length-p;
        return '<button type="button" data-day="'+day+'" aria-pressed="'+(day===selected)+'" '+(day===today?'aria-current="date"':'')+'>'+ (i+1)+'<small class="growth-day-dots" aria-label="과제 '+a+'건, 연습 '+p+'건">'+(a?'<i class="assignment-dot"></i>':'')+(p?'<i class="practice-dot"></i>':'')+'</small></button>';
      });
      const items=dates.get(selected)||[];
      root.innerHTML='<h2>활동 달력</h2><div class="button-group">'+button('이전 달','data-shift="-1"')+'<strong>'+month+'</strong>'+button('다음 달','data-shift="1"')+'</div><div class="growth-calendar">'+[..."일월화수목금토"].map(w=>'<b>'+w+'</b>').join('')+'<i></i>'.repeat(start.getUTCDay())+cells.join('')+'</div><h3>'+selected+'</h3>'+ (items.map(v=>button(v.song_title||'등록 영상','data-action="openVideo" data-id="'+e(v.video_id)+'"')).join('')||'등록 영상 없음');
    }
    root.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;
      if(b.dataset.shift){const d=new Date(selected.slice(0,7)+"-01T00:00:00Z");d.setUTCMonth(d.getUTCMonth()+Number(b.dataset.shift));selected=d.toISOString().slice(0,10);}
      else if(b.dataset.day)selected=b.dataset.day;else return;draw();};
    draw();
  }
  function mountMyRank(root, request) {
    async function load() {
      root.innerHTML='<p role="status">순위를 불러오는 중입니다.</p>';
      try {
        const rows=await request("growthRanks",{metric:"xp",scope:"mine"});
        if(rows?.pending){if(root.isConnected)root.querySelector("[role=status]").textContent="순위 집계 준비 중입니다.";return;}
        if(!Array.isArray(rows))throw new Error("잘못된 순위 응답");
        const rank=Array.isArray(rows)&&rows.find(row=>row.mine&&Number.isInteger(row.rank)&&row.rank>0&&Number.isFinite(row.score));
        if(!root.isConnected)return;
        root.querySelector("[role=status]").textContent=rank
          ? rank.rank+"위 · "+rank.score+" XP"
          : "아직 집계된 순위가 없습니다.";
      } catch {
        if(!root.isConnected)return;
        root.querySelector("[role=status]").textContent="내 순위를 불러오지 못했습니다.";
        root.insertAdjacentHTML("beforeend",button("다시 시도","data-retry-my-rank"));
        root.querySelector("[data-retry-my-rank]").addEventListener("click",load,{once:true});
      }
    }
    void load();
  }

  function viewV2(root,request,data,book,today){
    const nextMonth=new Date(today.slice(0,7)+"-01T00:00:00Z");nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
    const goalMonth=nextMonth.toISOString().slice(0,7);
    data={...data,profile:data.profile||{},achievements:data.achievements||[],icons:data.icons||[],titles:data.titles||[],frames:data.frames||[],stats:data.stats||{}};
    const titleName=id=>data.titles.find(t=>t.id===id)?.name||"칭호 정보 없음";
    const publicIconIds=new Set(data.achievements.filter(r=>r.visibility==="PUBLIC"&&r.reward_icon_id).map(r=>r.reward_icon_id));
    const progress=r=>r.visibility==="PUBLIC"&&!r.earned?(Number.isInteger(r.progress)?'<span class="growth-progress"><progress max="100" value="'+r.progress+'" aria-label="'+e(r.name)+' 진행률"></progress><span>'+r.progress+'%</span></span>':'<small class="muted">진행률 집계 대기</small>'):"";
    const status=text=>{const node=root.querySelector("[data-growth-status]");if(node)node.textContent=text;};
    const showProfile=()=>{
      const el=root.querySelector("[data-equipped-profile]");if(!el)return;
      el.dataset.frame=data.profile.frame||"frame-1";el.innerHTML=art(data.profile.icon)+'<span>'+e(data.profile.title?titleName(data.profile.title):"칭호 미장착")+'</span>';
      for(const pick of root.querySelectorAll("[data-icon-pick]"))pick.setAttribute("aria-pressed",String(pick.dataset.iconPick===data.profile.icon));
      for(const select of root.querySelectorAll("[data-equip]"))select.value=data.profile[select.dataset.equip]||"";
    };
    const queue=new Map();let confirmed={...data.profile},saving=false;
    function applyPending(){data.profile={...confirmed};for(const args of queue.values())if(args.kind)data.profile[args.kind]=args.id||"";showProfile();}
    // At most one write at a time; coalesce rapid choices for each reward kind. No automatic retry of mutations.
    async function save(args){
      if(data.read_only||!root.isConnected)return;
      const key=args.kind||"goals";queue.set(key,args);
      if(args.kind){data.profile[args.kind]=args.id||"";showProfile();}
      status("저장 중…");if(saving)return;
      saving=true;
      let latest=null,failed=false,publicProfile=null,equipped=false;
      try{
        while(queue.size&&root.isConnected){
          const [k,payload]=queue.entries().next().value;queue.delete(k);
          try{
            const result=await request("growthSave",{...payload,summary:true});
            if(!result?.v2||!result.profile)throw new Error("저장 응답을 확인할 수 없습니다.");
            confirmed={...result.profile};latest=result;
            if(payload.kind){equipped=true;publicProfile=result.public_profile||publicProfile;}
            Object.assign(data,{xp:result.xp,level:result.level,level_xp:result.level_xp,level_cost:result.level_cost});
          }catch(error){failed=true;status("저장 실패: "+error.message);}
          applyPending();
        }
      }finally{
        saving=false;queue.clear();applyPending();
        if(latest){window.dispatchEvent(new CustomEvent("jrock-growth-saved",{detail:{...latest,public_profile:publicProfile,profile_changed:equipped}}));}
        if(!failed)status("저장했습니다.");
      }
    }
    function recentSummary(){
      const recent=data.achievements.filter(r=>r.earned).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))||String(a.id).localeCompare(String(b.id))).slice(0,3);
      const open=data.achievements.filter(r=>r.visibility==="PUBLIC"&&!r.earned),next=open.filter(r=>Number.isInteger(r.progress)).sort((a,b)=>b.progress-a.progress)[0];
      return '<h3>최근 획득 업적</h3>'+(recent.length?'<ol>'+recent.map(r=>'<li>'+e(r.name)+(r.date?' <time>'+e(r.date)+'</time>':'')+'</li>').join("")+'</ol>':'<p class="muted">아직 획득한 업적이 없습니다.</p>')+(data.read_only?'':'<h3>다음 공개 업적</h3>'+(next?'<p>'+e(next.name)+'</p><p>'+e(next.condition)+'</p>'+progress(next):'<p class="muted">'+(open.length?'진행률 집계 대기':'모두 획득')+'</p>')+'<a href="#achievements">업적 도감 보기</a>');
    }
    function collectionHtml(){
      const equip=(kind,items,current)=>'<label>'+({title:"칭호명",frame:"테두리"})[kind]+'<select data-equip="'+kind+'">'+items.map(([id,name])=>'<option value="'+e(id)+'" '+(id===current?'selected':'')+'>'+e(name)+'</option>').join("")+'</select></label>';
      return '<div class="growth-profile" data-frame="'+e(data.profile.frame)+'"><div data-equipped-profile class="equipped-profile"></div><p>보유 칭호 '+data.titles.length+'개 · 프로필 아이콘 '+data.icons.length+'개 · 테두리 '+data.frames.length+'개</p>'+(data.read_only?'':equip("title",[["","없음"],...data.titles.map(t=>[t.id,t.name||titleName(t.id)])],data.profile.title||"")+equip("frame",data.frames.map(id=>[id,id]),data.profile.frame))+'<details data-owned-titles><summary>획득한 칭호 '+data.titles.length+'개</summary><div></div></details><details data-icon-collection><summary>프로필 아이콘 '+data.icons.length+'/100</summary><div></div></details></div>';
    }
    function mountCollection(target){
      target.innerHTML=collectionHtml();showProfile();
      const titles=target.querySelector("[data-owned-titles]"),icons=target.querySelector("[data-icon-collection]");
      titles.addEventListener("toggle",()=>{if(titles.open&&!titles.dataset.loaded){titles.dataset.loaded="yes";titles.querySelector("div").innerHTML=data.titles.map(t=>'<div class="owned-title"><strong>'+e(t.name||"칭호 정보 없음")+'</strong></div>').join("")||'<p class="muted">획득한 칭호가 없습니다.</p>';}});
      icons.addEventListener("toggle",()=>{if(!icons.open||icons.dataset.loaded)return;icons.dataset.loaded="yes";
        icons.querySelector("div").innerHTML='<div class="equip-icon-grid">'+Array.from({length:100},(_,i)=>{const id="icon-"+String(i).padStart(3,"0"),has=data.icons.includes(id);if(data.read_only&&!has)return "";return '<button type="button" class="'+(has?'':'reward-locked')+'" data-icon-pick="'+id+'" aria-label="'+(has?'획득한 아이콘 '+id:'미획득')+'" aria-pressed="'+(id===data.profile.icon)+'" '+(!has||data.read_only?'disabled':'')+'>'+(has||publicIconIds.has(id)?art(id):'<span aria-hidden="true">?</span>')+'</button>';}).join("")+'</div>';showProfile();});
    }
    // Nested details are constructed only when expanded, not merely hidden via CSS.
    function lazy(panel,draw){const body=panel.querySelector("[data-growth-body]");const open=()=>{if(!panel.open||panel.dataset.loaded)return;panel.dataset.loaded="yes";draw(body);};panel.addEventListener("toggle",open);open();}
    const details=(key,title)=>'<details class="growth-collapsible" data-growth-detail="'+key+'"><summary>'+e(title)+'</summary><div data-growth-body></div></details>';
    let tab="catalog",offset=0,filter="",category="",sort="",rankMetric="xp",rankVersion=0,ranked=false;
    const rankMarkup=()=>'<label>순위 <select data-rank aria-label="순위 종류">'+Object.entries(rankMetrics).map(([k,n])=>'<option value="'+k+'" '+(rankMetric===k?'selected':'')+'>'+e(n)+'</option>').join("")+'</select></label>'+button("순위 보기","data-load-rank")+'<p data-rank-status role="status"></p><ol class="p0-rank-list" data-rank-list></ol>';
    async function loadRanks(){const v=++rankVersion,target=root.querySelector("[data-rank-list]"),message=root.querySelector("[data-rank-status]");if(!target)return;message.textContent="순위를 불러오는 중입니다.";target.innerHTML="";try{const rows=await request("growthRanks",{metric:rankMetric});if(!root.isConnected||!target.isConnected||v!==rankVersion)return;if(!Array.isArray(rows)){message.textContent="순위 집계 준비 중입니다.";return;}target.innerHTML=rankList(rows);message.textContent=rows.length?"":"집계된 순위가 없습니다.";ranked=true;}catch(error){if(target.isConnected&&v===rankVersion)message.textContent=error.message;}}
    function catalogHtml(target){
      let rows=data.achievements.filter(r=>(!category||r.category===category)&&(!filter||({public:r.visibility==="PUBLIC",hidden:r.visibility==="HIDDEN",earned:r.earned,missing:!r.earned})[filter]));
      if(sort==="progress")rows.sort((a,b)=>(b.progress??-1)-(a.progress??-1));
      if(sort==="rarity"){const order=["COMMON","UNCOMMON","RARE","EPIC","LEGENDARY","MYTHIC"];rows.sort((a,b)=>order.indexOf(b.rarity)-order.indexOf(a.rarity));}
      if(sort==="recent")rows.sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
      const select=(k,items,current)=>'<select aria-label="'+k+'" data-'+k+'>'+items.map(([v,n])=>'<option value="'+e(v)+'" '+(v===current?'selected':'')+'>'+e(n)+'</option>').join("")+'</select>';
      target.innerHTML='<div class="growth-filters">'+select("filter",[["","전체"],["public","공개"],["hidden","히든"],["earned","획득"],["missing","미획득"]],filter)+select("category",[["","전체 분류"],...Array.from(new Set(data.achievements.map(r=>r.category).filter(Boolean))).map(c=>[c,c])],category)+select("sort",[["","기본 순서"],["progress","달성 임박"],["rarity","희귀도"],["recent","최근 획득"]],sort)+'</div><p>잠긴 히든 '+Number(data.hiddenLocked||0)+'개</p><div class="growth-entries">'+rows.slice(offset,offset+20).map(r=>'<details data-personal-achievement="'+e(r.id)+'" data-rarity="'+e(r.rarity)+'"><summary>'+(r.earned?'✓ ':'')+e(r.name)+'</summary><div data-growth-body></div></details>').join("")+'</div>'+button("이전",'data-move="-20" '+(offset?'':'disabled'))+button("다음",'data-move="20" '+(offset+20<rows.length?'':'disabled'));
      for(const panel of target.querySelectorAll("[data-personal-achievement]"))lazy(panel,body=>{const r=rows.find(x=>String(x.id)===panel.dataset.personalAchievement);body.innerHTML=(r.visibility==="PUBLIC"&&r.condition?'<p>'+e(r.condition)+'</p>':'')+'<p>'+e(r.rarity)+' · '+Number(r.xp)+' XP · '+e(r.date||"미획득")+'</p>'+progress(r)+art(r.reward_icon_id);});
    }
    function mountTab(){const target=root.querySelector("[data-growth-tab-body]");if(!target)return;rankVersion++;ranked=false;for(const btn of root.querySelectorAll("[data-growth-tab]"))btn.setAttribute("aria-pressed",String(btn.dataset.growthTab===tab));if(tab==="catalog")catalogHtml(target);else if(tab==="titles")mountCollection(target);else target.innerHTML=rankMarkup();}
    const summary='<div class="growth-compact-summary"><strong>Lv. '+Number(data.level)+' · '+Number(data.xp).toLocaleString("ko-KR")+' XP</strong><span class="muted small">업적 '+data.achievements.filter(r=>r.earned).length+'개 · 칭호 '+data.titles.length+'개</span></div>';
    if(book){
      root.innerHTML=summary+'<nav class="growth-tabs" aria-label="내 성장 메뉴">'+[["catalog","내 업적"],["titles","칭호 및 프로필"],...(!data.read_only?[["ranks","순위"]]:[])].map(([k,n])=>button(n,'data-growth-tab="'+k+'" aria-pressed="'+(tab===k)+'"')).join("")+'</nav><div data-growth-tab-body></div><p role="status" data-growth-status></p>';
      mountTab();
    }else{
      root.innerHTML='<div class="growth-month-summary"><h3>이달의 활동</h3><p>활동 '+Number(data.stats.monthly_days||0)+'일 · 연습 '+Number(data.stats.monthly_practice||0)+'건 · 과제 '+Number(data.stats.monthly_assignment||0)+'건</p></div>'+details("collection","획득한 칭호 및 프로필")+details("recent","최근 업적 및 다음 목표")+details("trend","활동 통계")+(!data.read_only?details("goals","다음 달 목표"):"")+'<p role="status" data-growth-status></p>';
      for(const panel of root.querySelectorAll("[data-growth-detail]"))lazy(panel,body=>{
        switch(panel.dataset.growthDetail){
          case "collection":mountCollection(body);break;
          case "recent":body.innerHTML=recentSummary();break;
          case "trend":body.innerHTML='<p>최장 연속 '+Number(data.stats.streak||0)+'일</p><h3>최근 6개월 연습</h3><ul class="growth-chart">'+(data.stats.trend||[]).map(point=>'<li><span>'+e(point.month)+'</span><meter min="0" max="'+Math.max(1,...(data.stats.trend||[]).map(p=>Number(p.practice)||0))+'" value="'+Number(point.practice||0)+'"></meter> '+Number(point.practice||0)+'건</li>').join("")+'</ul>';break;
          case "goals":body.innerHTML=["영상","활동일"].map((label,i)=>'<label>'+label+' <select data-goal-v2="'+i+'">'+[4,6,8,10,12].map(n=>'<option value="'+n+'" '+(n===data.profile.goals?.[goalMonth]?.[i===0?"video_goal":"day_goal"]?'selected':'')+'>'+n+'</option>').join("")+'</select></label>').join("")+button("목표 저장","data-save-v2");break;
        }
      });
    }
    root.onchange=ev=>{
      const el=ev.target;
      if(el.dataset.equip)void save({kind:el.dataset.equip,id:el.value||null});
      else if(el.hasAttribute("data-rank")){rankMetric=el.value;rankVersion++;if(ranked)void loadRanks();}
      else if(el.hasAttribute("data-filter")||el.hasAttribute("data-category")||el.hasAttribute("data-sort")){if(el.hasAttribute("data-filter"))filter=el.value;if(el.hasAttribute("data-category"))category=el.value;if(el.hasAttribute("data-sort"))sort=el.value;offset=0;catalogHtml(root.querySelector("[data-growth-tab-body]"));}
    };
    root.onclick=ev=>{
      const btn=ev.target.closest("button");if(!btn||btn.disabled)return;
      if(btn.dataset.iconPick&&data.icons.includes(btn.dataset.iconPick))void save({kind:"icon",id:btn.dataset.iconPick});
      else if(btn.dataset.growthTab){tab=btn.dataset.growthTab;mountTab();}
      else if(btn.dataset.move){offset+=Number(btn.dataset.move);catalogHtml(root.querySelector("[data-growth-tab-body]"));}
      else if(btn.hasAttribute("data-load-rank"))void loadRanks();
      else if(btn.hasAttribute("data-save-v2"))void save({video_goal:Number(root.querySelector('[data-goal-v2="0"]').value),day_goal:Number(root.querySelector('[data-goal-v2="1"]').value)});
    };
  }

  // Public definitions and owned rewards are deliberately separate views.
  const frameLevels=[10,20,30,50,75,100];
  const frameNames={"frame-1":"기본 테두리","frame-10":"더블 링","frame-20":"디지털 링","frame-30":"크리스탈","frame-50":"아케인","frame-75":"로열 골드","frame-100":"레전더리"};
  const borderNames={silver:"실버",red:"레드",blue:"블루",green:"그린",purple:"퍼플"};
  const rewardSymbol=(kind,id)=>kind==="frame"?'<span class="member-avatar-shell reward-frame-preview" data-frame="'+e(frameNames[id]?id:"frame-1")+'" data-border="silver">'+art("icon-000")+'</span>':kind==="title"?'<span class="reward-symbol" aria-hidden="true">✧</span>':'<span class="reward-symbol" aria-hidden="true">♜</span>';
  const rewardArt=(item,kind)=>kind==="achievement"&&/^(?:P0(?:0[1-9]|[1-4][0-9]|50)|H(?:0(?:0[1-9]|[1-9][0-9])|1[0-9]{2}|2(?:[0-4][0-9]|50)))$/.test(item.id)
    ?'<img class="achievement-art" width="44" height="44" loading="lazy" decoding="async" alt="" src="./assets/achievements/'+item.id+'.svg">'
    :rewardSymbol(kind,item.id);
  function rewardCardMarkup(items,kind,profile={},offset=0){
    return items.map((item,i)=>'<details class="reward-card" data-reward-index="'+(offset+i)+'" data-reward-id="'+e(item.id)+'"><summary>'+rewardArt(item,kind)+'<strong>'+e(item.name)+'</strong>'+((kind==="title"&&item.id===profile.title)||(kind==="frame"&&item.id===profile.frame)?'<small class="reward-equipped">장착 중</small>':'')+'</summary><div class="reward-detail"></div></details>').join("");
  }
  function rewardCards(items,kind,profile={}){
    return items.length?'<div class="reward-grid">'+rewardCardMarkup(items,kind,profile)+'</div>':'<p class="muted">아직 획득한 보상이 없습니다.</p>';
  }
  function bindRewardDetails(root,items,kind,decorate){
    for(const el of root.querySelectorAll("[data-reward-index]")){
      if(el.dataset.rewardBound)continue;
      el.dataset.rewardBound="yes";
      el.addEventListener("toggle",()=>{
        if(!el.open)return;
        if(kind==="title")for(const other of root.querySelectorAll("[data-reward-index][open]"))if(other!==el)other.open=false;
        if(el.dataset.loaded)return;
        const item=items[Number(el.dataset.rewardIndex)];if(!item)return;
        el.dataset.loaded="yes";
        el.querySelector(".reward-detail").innerHTML=(item.condition?'<p>'+e(item.condition)+'</p>':'')+(kind==="achievement"?'<p class="muted">'+Number(item.xp||0)+' XP</p>':'')+(item.date?'<p class="muted">기록일 '+e(String(item.date).slice(0,10))+'</p>':'')+(kind==="frame"?'<p>Lv. '+Number(String(item.id).split("-")[1])+' 해금</p>':'');
        decorate?.(item,kind,el.querySelector(".reward-detail"));
      });
    }
  }
  function mountOwnedCollection(root,request,options={}){
    let tab="",counts=null,data=null,seq=0,task=null;
    const defs=[["achievements","업적","achievement"],["titles","칭호","title"],["frames","프레임","frame"]];
    root.innerHTML='<div class="collection-count-grid">'+defs.map(([k,label])=>'<button type="button" data-owned-tab="'+k+'" aria-expanded="false"><span>'+e(label)+'</span><strong data-owned-count="'+k+'">—</strong><small>더 보기 ﹀</small></button>').join("")+'</div><div data-owned-body hidden></div>';
    const body=root.querySelector("[data-owned-body]");
    function setCounts(value){if(!value)return;counts=value;for(const [key] of defs){root.querySelector('[data-owned-count="'+key+'"]').textContent=Number.isInteger(value[key])?value[key]+"개":"—";}}
    function get(){if(data)return Promise.resolve(data);if(task)return task;const current=seq;const pending=request("growth",{section:"collection"}).then(value=>{if(!value?.v2||value.pending)throw new Error("컬렉션 집계 준비 중입니다.");if(current===seq)data=value;return value;}).finally(()=>{if(task===pending)task=null;});task=pending;return task;}
    async function show(){
      const current=tab,version=seq;
      for(const el of root.querySelectorAll("[data-owned-tab]")){const open=el.dataset.ownedTab===tab;el.setAttribute("aria-expanded",String(open));el.querySelector("small").textContent=open?"접기 ﹇":"더 보기 ﹀";}
      body.hidden=!tab;if(!tab){body.replaceChildren();return;}
      if(!data)body.innerHTML='<p role="status">컬렉션을 불러오는 중입니다.</p>';
      try{const value=await get();if(!root.isConnected||version!==seq||current!==tab)return;
        setCounts(value.collection_counts);
        const kind=defs.find(d=>d[0]===tab)[2];
        const items=tab==="frames"?(value.frames||[]).filter(id=>id!=="frame-1").map(id=>({id,name:frameNames[id]||id})):tab==="achievements"?(value.achievements||[]).filter(a=>a.earned):(value.titles||[]);
        body.innerHTML=rewardCards(items,kind,value.profile);bindRewardDetails(body,items,kind);
      }catch(err){if(root.isConnected&&version===seq&&current===tab){body.innerHTML='<p role="alert">'+e(err.message)+'</p>'+button("다시 시도","data-owned-retry");body.querySelector("[data-owned-retry]").onclick=()=>void show();}}
    }
    root.onclick=event=>{const b=event.target.closest("[data-owned-tab]");if(!b)return;tab=tab===b.dataset.ownedTab?"":b.dataset.ownedTab;options.onTab?.(tab);void show();};
    if(defs.some(d=>d[0]===options.initialTab)){tab=options.initialTab;void show();}
    return {setCounts,updateProfile:profile=>{if(data){data={...data,profile};if(tab)void show();}},refresh:()=>{seq++;data=null;task=null;return show();}};
  }
  async function profileEditor(root,request,{quick=false,nickname=""}={}){
    const data=await request("growth",{section:"collection"});if(!root.isConnected)return;
    if(!data?.v2||data.pending||data.read_only)throw new Error("프로필 설정을 사용할 수 없습니다.");
    const base={...data.profile},draft={...base};
    const titles=data.titles||[],icons=[...(data.icons||[])].sort(),frames=data.frames||[];
    const titleOptions=()=>option("","칭호 없음")+titles.map(t=>option(t.id,t.name)).join("");
    root.innerHTML='<div class="profile-editor-preview" data-profile-preview></div><h3>프로필 사진</h3><div class="equip-icon-grid profile-icon-options">'+icons.map(id=>'<button type="button" data-pick-icon="'+e(id)+'" aria-label="프로필 사진 '+e(id)+'">'+art(id)+'</button>').join("")+'</div><label class="profile-title-select">칭호<select data-pick-title>'+titleOptions()+'</select></label>'+(quick?'':'<h3>기본 테두리</h3><div class="basic-border-options">'+Object.entries(borderNames).map(([id,label])=>'<button type="button" data-pick-border="'+id+'"><span data-border="'+id+'"></span>'+label+'</button>').join("")+'</div><h3>특수 프레임</h3><div class="special-frame-options">'+["frame-1",...frameLevels.map(n=>"frame-"+n)].map(id=>'<button type="button" data-pick-frame="'+id+'" '+(!frames.includes(id)?'disabled':'')+'>'+rewardSymbol("frame",id)+'<span>'+e(frameNames[id])+'</span><small>'+(id==="frame-1"?"기본":"Lv. "+id.split("-")[1])+(!frames.includes(id)?" · 미해금":"")+'</small></button>').join("")+'</div>')+'<p role="status" data-profile-status></p>'+button("변경 저장","data-save-profile");
    const titleSelect=root.querySelector("[data-pick-title]"),status=root.querySelector("[data-profile-status]"),save=root.querySelector("[data-save-profile]");
    let saving=false;
    function changes(){return Object.fromEntries(["icon","title","frame","border"].filter(k=>draft[k]!==base[k]).map(k=>[k,draft[k]]));}
    function preview(){
      root.querySelector("[data-profile-preview]").innerHTML=(window.MemberProfileView?.avatar(draft)||art(draft.icon))+'<span class="member-profile-title">'+e(titles.find(t=>t.id===draft.title)?.name||"")+'</span><strong>'+e(nickname)+'</strong>';
      titleSelect.value=draft.title||"";
      for(const [key,attr] of [["icon","pickIcon"],["border","pickBorder"],["frame","pickFrame"]])for(const btn of root.querySelectorAll("[data-pick-"+key+"]"))btn.setAttribute("aria-pressed",String(btn.dataset[attr]===draft[key]));
      save.disabled=saving||!Object.keys(changes()).length;
    }
    titleSelect.onchange=()=>{if(!saving){draft.title=titleSelect.value;preview();}};
    root.onclick=async event=>{const b=event.target.closest("button");if(!b||saving||b.disabled)return;
      if(b.dataset.pickIcon&&icons.includes(b.dataset.pickIcon))draft.icon=b.dataset.pickIcon;
      else if(b.dataset.pickBorder&&Object.hasOwn(borderNames,b.dataset.pickBorder)){draft.border=b.dataset.pickBorder;draft.frame="frame-1";}
      else if(b.dataset.pickFrame&&frames.includes(b.dataset.pickFrame))draft.frame=b.dataset.pickFrame;
      else if(b.hasAttribute("data-save-profile")){
        const equip=changes();if(!Object.keys(equip).length)return;
        saving=true;root.querySelectorAll("button,select").forEach(el=>{el.dataset.wasDisabled=String(el.disabled);el.disabled=true;});status.textContent="저장 중…";
        try{const value=await request("growthSave",{equip,summary:true,collection_counts:true});if(!value?.v2||!value.profile)throw new Error("저장 응답을 확인할 수 없습니다.");Object.assign(base,value.profile);Object.assign(draft,base);window.dispatchEvent(new CustomEvent("jrock-growth-saved",{detail:{...value,profile_changed:true}}));status.textContent="저장했습니다.";}
        catch(err){Object.assign(draft,base);status.textContent="저장 실패: "+err.message;}
        finally{saving=false;root.querySelectorAll("button,select").forEach(el=>{el.disabled=el.dataset.wasDisabled==="true";delete el.dataset.wasDisabled;});preview();}return;
      }else return;preview();
    };preview();
  }
  async function mountPersonalDetails(root,request,today,kind){
    const data=await request("growth",{section:"stats"});if(!root.isConnected)return;
    if(data.pending){root.textContent="성장 집계 준비 중입니다.";return;}
    if(kind==="stats"){
      const stats=data.stats||{},trend=stats.trend||[];
      root.innerHTML='<p>최장 연속 '+Number(stats.streak||0)+'일</p><h3>최근 6개월 연습</h3><ul class="growth-chart">'+trend.map(point=>'<li><span>'+e(point.month)+'</span><meter min="0" max="'+Math.max(1,...trend.map(p=>Number(p.practice)||0))+'" value="'+Number(point.practice||0)+'"></meter> '+Number(point.practice||0)+'건</li>').join("")+'</ul>';return;
    }
    if(data.read_only)return;
    const current=data.goal_month||today.slice(0,7), currentGoal=data.profile?.goals?.[current];
    const next=new Date(current+"-01T00:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);
    const month=next.toISOString().slice(0,7),goal=data.profile?.goals?.[month]||{};
    root.innerHTML='<section class="my-goal-current"><h3>'+e(current)+' 이달의 목표</h3><p>'+(currentGoal?"영상 "+Number(currentGoal.video_goal)+"건 · 활동일 "+Number(currentGoal.day_goal)+"일":"설정된 목표가 없습니다.")+'</p></section><section class="my-goal-next"><h3>'+e(month)+' 다음 달 목표 예약</h3><div class="my-goal-fields">'+[["video_goal","영상"],["day_goal","활동일"]].map(([key,label])=>'<label>'+label+' <select data-goal-key="'+key+'">'+[4,6,8,10,12].map(n=>'<option '+(n===Number(goal[key]||4)?"selected":"")+' value="'+n+'">'+n+'</option>').join("")+'</select></label>').join("")+'</div><p role="status"></p>'+button("목표 저장","data-goal-save")+'</section>';
    const save=root.querySelector("[data-goal-save]"),status=root.querySelector("[role=status]");
    save.onclick=async()=>{
      if(!data.goal_month&&new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit"}).format(new Date())!==current){
        status.textContent="월이 바뀌었습니다. 페이지를 새로 고쳐 주세요.";
        return;
      }
      save.disabled=true;
      try{
        const args=Object.fromEntries([...root.querySelectorAll("[data-goal-key]")].map(el=>[el.dataset.goalKey,Number(el.value)]));
        const result=await request("growthSave",{...args,expected_goal_month:month,summary:true});
        if(!result?.v2)throw new Error("목표 저장 응답 오류");
        status.textContent="저장했습니다.";
      }catch(err){status.textContent=err.message;}
      finally{save.disabled=false;}
    };
  }

  let catalogPromise=null,catalogValue=null,titleValue=null;
  function publicDefinitions(fallback){
    if(catalogPromise)return catalogPromise;
    catalogPromise=fetch("./public-achievements.json").then(r=>{if(!r.ok)throw new Error("공개 업적을 불러오지 못했습니다.");return r.json();}).catch(err=>{if(fallback)return fallback();throw err;}).then(items=>{if(!Array.isArray(items))throw new Error("공개 업적 응답 오류");return catalogValue=items.filter(item=>item.visibility==="PUBLIC");}).catch(err=>{catalogPromise=null;throw err;});return catalogPromise;
  }
  let refreshRanks=null,refreshCatalogStats=null;
  let titlePromise=null;
  const publicState={tab:"achievement",query:"",category:"",rarity:"",sort:"",limit:20,metric:"xp",expanded:false,open:new Set()};
  function publicTitles(){
    if(!titlePromise)titlePromise=fetch("./public-titles.json").then(r=>{if(!r.ok)throw new Error("칭호 도감 조회 실패");return r.json();}).then(rows=>{if(!Array.isArray(rows))throw new Error("칭호 응답 오류");return titleValue=rows.filter(r=>/^T\d{3}$/.test(r.id)&&typeof r.name==="string");}).catch(err=>{titlePromise=null;throw err;});return titlePromise;
  }
  async function publicCatalog(root,requestRanks,fallback,options={}){
    const state=publicState;
    root.innerHTML='<section class="panel public-ranking"><h2>회원 순위</h2><div class="growth-tabs" role="group" aria-label="순위 종류">'+Object.entries(rankMetrics).map(([k,v])=>button(v,'data-public-metric="'+k+'" aria-pressed="'+(state.metric===k)+'"')).join("")+'</div><p role="status" data-rank-status></p><div data-rank-podium></div><button class="button rank-more" type="button" data-rank-more hidden>전체 순위 더 보기</button><ol class="p0-rank-list" data-rank-rest hidden></ol></section><section class="panel"><h2>공개 업적 도감</h2><div class="growth-tabs" role="group" aria-label="도감 종류">'+[["achievement","업적"],["title","칭호"]].map(([k,v])=>button(v,'data-catalog-tab="'+k+'" aria-pressed="'+(state.tab===k)+'"')).join("")+'</div><div class="growth-filters"><label data-category-wrap>분류<select data-public-category>'+option("","전체 분류")+'</select></label><label>검색<input type="search" data-public-search maxlength="100" value="'+e(state.query)+'" placeholder="이름 또는 조건"></label><div class="growth-filters" data-extra-controls></div></div><div data-public-entries></div><button type="button" class="button" data-public-more hidden>더 보기</button></section>';
    const podium=root.querySelector("[data-rank-podium]"),rankRest=root.querySelector("[data-rank-rest]"),rankMore=root.querySelector("[data-rank-more]"),rankStatus=root.querySelector("[data-rank-status]");let rankRequest=0,rows=[];
    function drawRankExpansion(){
      rankRest.hidden=!state.expanded;
      if(state.expanded&&!rankRest.firstElementChild)rankRest.innerHTML=rankList(rows.slice(3));
      rankMore.textContent=state.expanded?"순위 접기":"전체 순위 더 보기";
      rankMore.setAttribute("aria-expanded",String(state.expanded));
      window.MemberProfileView?.schedule();
    }
    function drawRanks(){
      const top=rows.slice(0,3),rest=rows.slice(3);
      podium.innerHTML=top.length?'<div class="rank-podium">'+[1,0,2].map(i=>{const r=top[i];return '<div class="podium-slot podium-slot-'+(r&&[1,2,3].includes(Number(r.rank))?Number(r.rank):i+1)+'">'+(r?rankProfile(r)+'<strong class="podium-score">'+Number(r.score).toLocaleString("ko-KR")+(state.metric==="xp"?" XP":"개")+'</strong><div class="podium-step">'+Number(r.rank)+'위</div>':'')+'</div>';}).join("")+'</div>':'';
      rankRest.replaceChildren();rankMore.hidden=!rest.length;drawRankExpansion();
    }
    async function loadRanks(){const version=++rankRequest,metric=state.metric;rankStatus.textContent="순위 확인 중…";try{const value=await requestRanks(metric);if(!root.isConnected||version!==rankRequest)return;if(!Array.isArray(value))throw new Error("순위 집계 준비 중");rows=value;drawRanks();rankStatus.textContent=rows.length?"":"집계된 순위가 없습니다.";}catch(err){if(root.isConnected&&version===rankRequest)rankStatus.textContent=err.message;}}
    refreshRanks=()=>{if(root.isConnected)void loadRanks();};
    for(const b of root.querySelectorAll("[data-public-metric]"))b.onclick=()=>{if(state.metric===b.dataset.publicMetric)return;state.metric=b.dataset.publicMetric;for(const el of root.querySelectorAll("[data-public-metric]"))el.setAttribute("aria-pressed",String(el===b));rows=[];drawRanks();void loadRanks();};
    rankMore.onclick=()=>{
      window.__JROCK_PERF__?.("rank:more:start");
      state.expanded=!state.expanded;drawRankExpansion();
      window.__JROCK_PERF__?.("rank:more:end");
    };void loadRanks();
    const entries=root.querySelector("[data-public-entries]"),filter=root.querySelector("[data-public-category]"),search=root.querySelector("[data-public-search]"),more=root.querySelector("[data-public-more]");
    const controls=root.querySelector("[data-extra-controls]");
    controls.innerHTML='<label>희귀도<select data-rarity></select></label><label>정렬<select data-sort>'+option("","기본")+option("rarity","희귀도")+option("rate","낮은 달성률")+'</select></label>'+(options.personal?'<button type="button" class="button" data-my-progress aria-pressed="false">내 진행률</button><label hidden>보유<select data-owned>'+option("","전체")+option("yes","획득")+option("no","미획득")+'</select></label>':'')+'<span role="status" data-catalog-status></span>';
    const rarity=controls.querySelector("[data-rarity]"),sort=controls.querySelector("[data-sort]"),owned=controls.querySelector("[data-owned]"),progressButton=controls.querySelector("[data-my-progress]");
    const ordered=["COMMON","UNCOMMON","RARE","EPIC","LEGENDARY","MYTHIC"];
    let catalog=catalogValue||[],titles=titleValue||[],version=0,stats=null,personal=null,statsTask=null,statsVersion=0,statsStatus="획득 통계 확인 중",ownedRewards=null;
    const normalize=v=>String(v||"").normalize("NFKC").toLowerCase();
    const totals=(kind,id)=>stats?.[kind==="title"?"titles":"achievements"]?.[id];
    const has=(kind,id)=>kind==="title"?personal?.titles?.includes(id):personal?.achievements?.[id]?.earned;
    function markOwnership(){
      if(!ownedRewards)return;
      const kind=state.tab==="title"?"titles":"achievements";
      for(const card of entries.querySelectorAll("[data-reward-id]")){
        card.toggleAttribute("data-unearned",!ownedRewards[kind].has(card.dataset.rewardId));
      }
    }
    function details(item,kind,node){
      const panel=document.createElement("div");
      panel.className="catalog-extra";
      node.append(panel);
      if(item.category||item.rarity)panel.innerHTML='<p class="muted">'+e([item.category,item.rarity].filter(Boolean).join(" · "))+'</p>';
      if(item.reward_icon_id)panel.insertAdjacentHTML("beforeend",'<p class="muted">보상 · 프로필 아이콘</p>'+art(item.reward_icon_id));
      if(kind==="title")panel.insertAdjacentHTML("beforeend",'<div class="member-profile">'+(window.MemberProfileView?.avatar({icon:"icon-000"})||art("icon-000"))+'<span class="member-profile-text"><span class="member-profile-title">'+e(item.name)+'</span><span class="member-profile-name">회원</span></span></div>');
      panel.insertAdjacentHTML("beforeend",'<div class="catalog-reward-status"><p data-reward-ownership hidden></p><p data-reward-count></p><div data-personal-progress></div></div><div class="catalog-holder-actions">'+button("획득 회원 보기",'data-holders aria-expanded="false"')+(kind==="title"?button("장착 회원 보기",'data-holders="equipped" aria-expanded="false"'):"")+'</div><div data-holder-list hidden></div>');
      panel.dataset.rewardId=item.id;
      panel.dataset.kind=kind;
      updateDetails(panel);
      const list=panel.querySelector("[data-holder-list]");
      let query=0;
      for(const b of panel.querySelectorAll("[data-holders]"))b.onclick=async()=>{
        const current=++query,open=b.getAttribute("aria-expanded")!=="true";
        for(const other of panel.querySelectorAll("[data-holders]"))other.setAttribute("aria-expanded",String(other===b&&open));
        list.hidden=!open;
        if(!open)return;
        list.textContent="회원 목록 확인 중…";
        try{
          const data=await options.publicRead("publicCatalogHolders",{type:kind,reward_id:item.id});
          if(!list.isConnected||current!==query)return;
          const people=data[b.dataset.holders||"holders"]||[];
          list.innerHTML=people.length?'<ul>'+people.map(row=>'<li>'+rankProfile(row)+'</li>').join("")+'</ul>':e(data.pending?"집계 준비 중입니다.":"해당 회원이 없습니다.");
        }catch(err){if(list.isConnected&&current===query)list.textContent=err.message;}
      };
    }
    function updateDetails(panel){
      const {rewardId:id,kind}=panel.dataset,summary=totals(kind,id);
      const ownership=panel.querySelector("[data-reward-ownership]");
      const ownedSet=ownedRewards?.[kind==="title"?"titles":"achievements"];
      ownership.hidden=!ownedSet&&!personal;
      ownership.textContent=(ownedSet?ownedSet.has(id):has(kind,id))?"획득":"미획득";
      panel.querySelector("[data-reward-count]").textContent=!summary?statsStatus:kind==="title"?
        "획득 "+summary.holders+"명 · 장착 "+summary.equipped+"명":
        "획득 "+summary.holders+"/"+stats.total+"명 · 달성률 "+(summary.rate==null?"—":summary.rate+"%")+" · 최초 획득 기록 미확인";
      const mine=panel.querySelector("[data-personal-progress]");
      if(!personal){mine.replaceChildren();return;}
      const progress=personal.achievements?.[id]?.progress;
      mine.innerHTML=(kind==="achievement"&&progress?
        '<meter min="0" max="100" value="'+Number(progress.percent)+'">'+Number(progress.percent)+'%</meter> '+Number(progress.percent)+'%<ul>'+
        progress.counts.map(row=>'<li>'+e(row.label)+' '+Number(row.current)+'/'+Number(row.target)+'</li>').join("")+'</ul>':kind==="achievement"&&!has(kind,id)?'<p class="muted">수치 진행률을 제공할 수 없는 조건입니다.</p>':"");
    }
    function draw(append=false){const q=normalize(state.query).trim(),kind=state.tab,source=kind==="title"?titles:catalog;
      const items=source.filter(r=>(!filter.value||r.category===filter.value)&&(!rarity.value||r.rarity===rarity.value)&&
        (!owned?.value||(Boolean(has(kind,r.id))===(owned.value==="yes")))&&(!q||normalize(r.name+" "+(r.condition||"")+" "+(r.description||"")).includes(q)));
      if(sort.value==="rarity")items.sort((a,b)=>ordered.indexOf(b.rarity)-ordered.indexOf(a.rarity));
      if(sort.value==="rate")items.sort((a,b)=>(totals(kind,a.id)?.rate??Infinity)-(totals(kind,b.id)?.rate??Infinity));
      if(ownedRewards){
        const ownedSet=ownedRewards[kind==="title"?"titles":"achievements"];
        items.sort((a,b)=>Number(ownedSet.has(b.id))-Number(ownedSet.has(a.id)));
      }
      entries.dataset.catalogKind=kind;
      const slice=items.slice(0,state.limit);
      const grid=append&&entries.querySelector(".reward-grid");

      if(grid){const offset=grid.children.length;grid.insertAdjacentHTML("beforeend",rewardCardMarkup(slice.slice(offset),kind,{},offset));}
      else entries.innerHTML=slice.length?rewardCards(slice,kind):'<p class="muted">검색 결과가 없습니다.</p>';
      bindRewardDetails(entries,slice,kind,details);
      markOwnership();
      for(const row of entries.querySelectorAll("[data-reward-id]"))if(state.open.has(row.dataset.rewardId))row.open=true;
      more.hidden=items.length<=state.limit;
    }
    function loadStats(force=false){
      if(!options.publicRead||(!force&&statsTask))return;
      const current=++statsVersion;
      statsTask=options.publicRead("publicCatalogStats",{}).then(value=>{
        if(!root.isConnected||current!==statsVersion)return;
        stats=value.pending?null:value;
        statsStatus=stats?"획득 통계 없음":"획득 통계 준비 중";
        for(const panel of entries.querySelectorAll(".catalog-extra"))updateDetails(panel);
        if(sort.value==="rate")draw();
      }).catch(()=>{
        if(!root.isConnected||current!==statsVersion)return;
        statsStatus="획득 통계를 불러오지 못했습니다.";
        for(const panel of entries.querySelectorAll(".catalog-extra"))updateDetails(panel);
      }).finally(()=>{if(current===statsVersion)statsTask=null;});
    }
    refreshCatalogStats=()=>{if(root.isConnected)loadStats(true);};
    async function loadTab(){
      const current=++version,kind=state.tab;
      const initial=kind==="title"?titleValue:catalogValue;
      if(!initial){entries.innerHTML='<p role="status">도감을 불러오는 중입니다.</p>';more.hidden=true;}
      try{
        const value=initial||(kind==="title"?await publicTitles():await publicDefinitions(fallback));
        if(!root.isConnected||current!==version)return;
        if(kind==="title")titles=value;else catalog=value;
        const categories=[...new Set(value.map(r=>r.category).filter(Boolean))];
        const rarities=ordered.filter(r=>value.some(item=>item.rarity===r));
        filter.closest("label").hidden=!categories.length;
        filter.innerHTML=option("","전체 분류")+categories.map(c=>option(c,c)).join("");
        if(kind==="achievement")filter.value=state.category;
        rarity.closest("label").hidden=!rarities.length;rarity.innerHTML=option("","전체 희귀도")+rarities.map(r=>option(r,r)).join("");
        rarity.value=kind==="achievement"?state.rarity:"";
        sort.closest("label").hidden=kind==="title";
        sort.value=kind==="achievement"?state.sort:"";
        draw();
      }catch(err){if(root.isConnected&&current===version){entries.innerHTML='<p role="alert">'+e(err.message)+'</p>'+button("다시 시도","data-catalog-retry");entries.querySelector("[data-catalog-retry]").onclick=()=>void loadTab();}}
    }
    for(const b of root.querySelectorAll("[data-catalog-tab]"))b.onclick=()=>{if(state.tab===b.dataset.catalogTab)return;state.tab=b.dataset.catalogTab;state.limit=20;for(const el of root.querySelectorAll("[data-catalog-tab]"))el.setAttribute("aria-pressed",String(el===b));if(owned)owned.value="";void loadTab();};
    const reset=()=>{state.limit=20;draw();};
    filter.onchange=()=>{state.category=filter.value;reset();};
    rarity.onchange=()=>{state.rarity=rarity.value;reset();};
    sort.onchange=()=>{state.sort=sort.value;reset();};
    entries.addEventListener("toggle",event=>{
      const id=event.target.dataset?.rewardId;
      if(!id)return;
      if(event.target.open)state.open.add(id);else state.open.delete(id);
    },true);
    search.oninput=()=>{state.query=search.value;reset();};
    if(owned)owned.onchange=reset;
    if(progressButton)progressButton.onclick=async()=>{
      const status=controls.querySelector("[data-catalog-status]");
      if(personal){personal=null;owned.value="";owned.closest("label").hidden=true;progressButton.setAttribute("aria-pressed","false");draw();return;}
      progressButton.disabled=true;
      status.textContent="내 진행률 확인 중…";
      try{
        const value=await options.personal();
        if(!root.isConnected)return;
        if(value.pending)throw new Error("성장 집계 준비 중입니다.");
        personal=value;status.textContent="";
        owned.closest("label").hidden=false;progressButton.setAttribute("aria-pressed","true");draw();
      }catch(err){if(root.isConnected)status.textContent=err.message;}
      finally{progressButton.disabled=false;}
    };
    more.onclick=()=>{
      window.__JROCK_PERF__?.("catalog:more:start");
      state.limit+=20;draw(true);
      window.__JROCK_PERF__?.("catalog:more:end");
    };
    await loadTab();
    if(root.isConnected&&options.ownership){
      options.ownership().then(value=>{
        if(!root.isConnected||!Array.isArray(value.achievements)||!Array.isArray(value.titles))return;
        const focused=entries.contains(document.activeElement)?document.activeElement.closest("[data-reward-id]")?.dataset.rewardId:"";
        ownedRewards={achievements:new Set(value.achievements),titles:new Set(value.titles)};
        draw();
        if(focused)entries.querySelector('[data-reward-id="'+CSS.escape(focused)+'"] summary')?.focus({preventScroll:true});
      }).catch(()=>{});
    }
    if(root.isConnected){
      if(typeof requestIdleCallback==="function")requestIdleCallback(()=>{if(root.isConnected)loadStats();},{timeout:1500});
      else setTimeout(()=>{if(root.isConnected)loadStats();},200);
    }
  }

  async function dashboard(root,request,today,book=false,onCatalogReady){
    let data=await request("growth");if(!root.isConnected)return;
    if(data.pending){if(!onCatalogReady)root.textContent="첫 성장 기록 집계를 기다리고 있습니다.";return;}
    if(data.v2){
      viewV2(root,request,data,book,today);
      if(!data.read_only)onCatalogReady?.();
      return;
    }
    const month=today.slice(0,7);
    let offset=0, filter="",category="",rarity="",sort="",metric="awards",rankVersion=0,tab="catalog";
    const rankNames={xp:"누적 XP",awards:"획득 업적"};
    function select(key, options, current) {
      return '<select aria-label="'+e(key)+'" data-select="'+key+'">'+options.map(([v,n])=>'<option value="'+e(v)+'" '+(String(current)===String(v)?'selected':'')+'>'+e(n)+'</option>').join('')+'</select>';
    }
    function draw(){
      if(data.read_only){
        root.innerHTML="<h2>보유한 보상</h2><p>"+data.xp+" XP · Lv. "+data.level+"</p><p>아이콘 "+data.rewards.icons.length+"개</p><ul>"+data.catalog.map(r=>"<li>"+e(r.name)+" · "+e(r.date)+"</li>").join("")+"</ul>";
        return;
      }
      const cat=data.catalog, earned=cat.filter(r=>r.date), pub=earned.filter(r=>!r.hidden).length;
      const prefs=data.prefs,rewards=data.rewards,m=data.monthly[month]||{},raw=data.registrations?.[month]||m, goal=(key)=>prefs[month+key]||4;
      const visible=cat.filter(r=>(!filter||(filter==="got"?r.date:!r.date))&&(!category||r.category===category)&&(!rarity||r.rarity===rarity));
      if(sort)visible.sort((a,b)=>(b.date||"").localeCompare(a.date||""));
      const options=(list)=>[["","전체"],...Array.from(new Set(list.filter(Boolean))).map(x=>[x,x])];
      root.innerHTML='<section class="panel"><h2>'+icon(prefs.icon)+' Lv. '+data.level+' · '+e(prefs.title||rewards.titles[0])+'</h2><p>'+data.xp+' XP · 다음 레벨까지 '+(data.next-data.xp)+' XP</p><progress value="'+(data.xp-data.floor)+'" max="'+(data.next-data.floor)+'"></progress><p>업적 '+earned.length+'/300 · 공개 '+pub+'/50 · 히든 '+(earned.length-pub)+'/250 · 아이콘 '+rewards.icons.length+'/100</p></section>'+
      (book?'<nav class="growth-tabs" aria-label="업적 메뉴">'+[['catalog','업적 도감'],['titles','칭호'],...(!data.read_only?[['ranks','순위']]:[])].map(([k,n])=>button(n,'data-growth-tab="'+k+'" aria-pressed="'+(tab===k)+'"')).join('')+'</nav><section class="panel" data-growth-panel="catalog" '+(tab==='catalog'?'':'hidden')+'><h2>업적 도감</h2>'+select("획득",[["","전체"],["got","획득"],["missing","미획득"]],filter)+select("분류",options(cat.map(r=>r.category)),category)+select("희귀도",options(cat.map(r=>r.rarity)),rarity)+select("정렬",[["","기본 순"],["date","최근 획득 순"]],sort)+'<div class="growth-entries">'+visible.slice(offset,offset+20).map(r=>r.locked?'<span>잠긴 히든 업적</span>':button(r.name+" · "+(r.date||r.progress+"/"+r.target),'data-rule="'+r.id+'"')).join('')+'</div>'+button("이전",'data-offset="-20" '+(!offset?'disabled':''))+button("다음",'data-offset="20" '+(offset+20>=visible.length?'disabled':''))+'</section><section class="panel"><h2>회원 순위</h2>'+select("순위",Object.entries(rankNames),metric)+button("순위 보기",'data-ranks')+'<ol class="growth-ranks"></ol></section>':
      '<section class="panel"><h2>이번 달 활동</h2><p>과제 '+(raw.assignment||0)+'건 · 연습 '+(raw.practice||0)+'건 · 활동 '+(m.days||0)+'일</p><p>연속 '+data.current+'일 · 최장 '+data.longest+'일</p><p>누적 영상 '+Object.values(data.registrations||{}).reduce((n,v)=>n+v.practice+v.assignment,0)+'건 · 누적 활동 '+Object.values(data.monthly).reduce((n,v)=>n+v.days,0)+'일</p><details><summary>월별 활동 기록</summary>'+Object.entries(data.monthly).sort().reverse().slice(0,12).map(([k,v])=>'<p>'+e(k)+' · 활동 '+v.days+'일 · 연습 '+v.practice+'건 · 과제 '+v.assignment+'건</p>').join('')+'</details><h3>월간 목표</h3>'+[['practiceGoal','연습 영상',m.practice||0],['daysGoal','활동일',m.days||0]].map(([k,l,n])=>'<label>'+l+' '+n+' / <input type="number" min="1" max="31" data-goal="'+k+'" value="'+goal(k)+'"> · 남음 '+Math.max(0,goal(k)-n)+'</label>').join('')+button("목표 저장","data-save-goals")+'<h3>프로필 보상</h3>'+select("아이콘",rewards.icons.map(n=>[n,instruments[n%10]+" "+badges[Math.floor(n/10)]]),prefs.icon||0)+select("칭호",rewards.titles.map(x=>[x,x]),prefs.title||rewards.titles[0])+select("테두리",rewards.borders.map(x=>[x,x]),prefs.border||rewards.borders[0])+'<p>최근 획득 · '+e(earned.sort((a,b)=>b.date.localeCompare(a.date))[0]?.name||"없음")+'</p><p>다음 공개 목표 · '+e(cat.filter(r=>!r.hidden&&!r.locked&&!r.date).sort((a,b)=>b.progress/b.target-a.progress/a.target)[0]?.name||"모두 획득")+'</p></section>')+'<p role="status"></p>';
      root.dataset.border=prefs.border||"기본";
      collection();
    }
    function collection(){
      const box=document.createElement("details");
      box.innerHTML="<summary>아이콘 컬렉션 · "+data.rewards.icons.length+"/100</summary>";
      box.ontoggle=()=>{
        if(!box.open||box.querySelector(".growth-entries"))return;
        const grid=document.createElement("div");grid.className="growth-entries";
        for(let i=0;i<100;i++){
          const owned=data.rewards.icons.includes(i),b=document.createElement("button");
          b.type="button";b.className="button";b.disabled=!owned;
          b.title=owned?(data.rewardDates?.["icons/"+i]||"기본 지급"):"미획득";
          b.innerHTML=icon(i)+(owned?(Number(data.prefs.icon||0)===i?"장착 중":"장착"):"잠김");
          b.onclick=()=>save({icon:i}).catch(error);grid.append(b);
        }
        box.append(grid);
      };
      root.append(box);
    }
    async function save(payload){const updated=await request("growthSave",payload);if(root.isConnected){data=updated;draw();root.querySelector('[role=status]').textContent="저장되었습니다.";}}
    async function ranks(){const v=++rankVersion, rows=await request("growthRanks",{metric});if(root.isConnected&&v===rankVersion)root.querySelector("ol").innerHTML=rankList(rows);}
    const error=err=>{const status=root.querySelector('[role=status]');if(status)status.textContent=err.message;};
    root.onchange=ev=>{const k=ev.target.dataset.select,v=ev.target.value;if(!k)return;
      if(["아이콘","칭호","테두리"].includes(k)){save({[{"아이콘":"icon","칭호":"title","테두리":"border"}[k]]:v}).catch(error);return;}
      if(k==="순위"){metric=v;ranks().catch(error);return;}
      if(k==="획득")filter=v;if(k==="분류")category=v;if(k==="희귀도")rarity=v;if(k==="정렬")sort=v;offset=0;draw();};
    root.onclick=ev=>{const b=ev.target.closest("button");if(!b)return;
      if(b.hasAttribute("data-save-goals"))save(Object.fromEntries([...root.querySelectorAll("[data-goal]")].map(el=>[el.dataset.goal,el.value]))).catch(error);
      if(b.hasAttribute("data-ranks"))ranks().catch(error);
      if(b.dataset.offset){offset+=Number(b.dataset.offset);draw();}
      if(b.dataset.rule){const r=data.catalog.find(x=>x.id===b.dataset.rule);
        const d=document.createElement("dialog");d.innerHTML='<h2>'+e(r.name)+'</h2><p>'+e(r.condition)+'</p><p>'+e(r.rarity)+' · '+r.xp+' XP · '+(r.date||r.progress+'/'+r.target)+((Number(r.id.slice(1))%3===0 && Number(r.id.slice(1))/3<100 && Number(r.id.slice(1))/3%10!==0)?' · 프로필 아이콘 보상':'')+'</p><button autofocus>닫기</button>';root.append(d);d.onclose=()=>d.remove();d.querySelector("button").onclick=()=>d.close();d.showModal();}
    };draw();
  }
  return {calendar,dashboard,mountMyRank,publicCatalog,mountOwnedCollection,profileEditor,mountPersonalDetails,refreshPublicRanks:()=>refreshRanks?.(),refreshCatalogStats:()=>refreshCatalogStats?.()};
})();
