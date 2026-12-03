"use strict";
window.GrowthView = (() => {
  const e = value => String(value ?? "").replace(/[&<>"']/g, c =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const button = (label, attrs) => '<button type="button" class="button" '+attrs+'>'+e(label)+'</button>';
  const art=id=>/^icon-\d{3}$/.test(id)?'<img width="44" height="44" loading="lazy" alt="프로필 아이콘" src="./assets/icons/'+id+'.svg">':"";
  const option=(v,label)=>'<option value="'+e(v)+'">'+e(label)+'</option>';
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
    const nextMonth=new Date(today.slice(0,7)+"-01T00:00:00Z");
    nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
    const goalMonth=nextMonth.toISOString().slice(0,7);
    const metrics={achievements:"업적",hidden:"히든",xp:"누적 경험치",icons:"아이콘",monthly_days:"월 활동일",
      monthly_practice:"월 연습",streak:"최장 연속일",annual_ontime:"연 정상월",monthly_xp:"월 신규 XP"};
    const titleName=id=>data.titles.find(t=>t.id===id)?.name||"칭호 정보 없음";
    const progress=r=>r.visibility==="PUBLIC"&&!r.earned
      ? (Number.isInteger(r.progress)
        ? '<span class="growth-progress"><progress max="100" value="'+r.progress+
          '" aria-label="'+e(r.name)+' 진행률"></progress><span>'+r.progress+'%</span></span>'
        : '<small class="muted">진행률 집계 대기</small>')
      : "";
    function achievementSummary() {
      const recent=data.achievements.filter(item=>item.earned).sort((a,b)=>
        String(b.date||"").localeCompare(String(a.date||"")) || a.id.localeCompare(b.id)
      ).slice(0,3);
      const open=data.achievements.filter(item=>item.visibility==="PUBLIC"&&!item.earned);
      const next=open.filter(item=>Number.isInteger(item.progress)).sort((a,b)=>
        b.progress-a.progress || a.id.localeCompare(b.id)
      )[0];
      const history=recent.length?'<ol>'+recent.map(item=>
        '<li><strong>'+e(item.name)+'</strong>'+
        (item.date?' <time datetime="'+e(item.date)+'">'+e(item.date)+'</time>':'')+'</li>'
      ).join("")+'</ol>':'<p class="muted">아직 획득한 업적이 없습니다.</p>';
      const goal=next?'<p><strong>'+e(next.name)+'</strong></p><p>'+e(next.condition)+'</p>'+progress(next):
        (open.length?'<p class="muted">공개 업적 진행률 집계 대기</p>':
          '<p class="muted">공개 업적을 모두 획득했습니다.</p>');
      return '<section class="panel growth-achievement-summary">'+
        '<div><h2>최근 획득 업적</h2>'+history+'</div>'+
        (data.read_only?'':'<div><h2>다음 공개 업적</h2>'+goal+
          '<a href="#achievements">업적 도감 보기</a></div>')+'</section>';
    }

    function renderRanks(rows){
      const top=rows.slice(0,3);
      const podium=root.querySelector("[data-rank-podium]");
      const list=root.querySelector("[data-rank-list]");
      podium.innerHTML=top.map((r,i)=>'<li class="podium-place" data-slot="'+(i+1)+'" data-rank="'+r.rank+'" data-mine="'+Boolean(r.mine)+'">'+
        '<span class="podium-rank">'+r.rank+'위</span><strong>'+e(r.nickname)+'</strong>'+
        '<span>'+r.score+(r.mine?' · 나':'')+'</span></li>').join("");
      list.innerHTML=rows.slice(3).map(r=>'<li data-mine="'+Boolean(r.mine)+'">'+r.rank+'위 · '+e(r.nickname)+' · '+r.score+(r.mine?' (나)':'')+'</li>').join("");
      podium.hidden=top.length===0;
      list.hidden=rows.length<=3;
      root.querySelector("[data-rank-empty]").hidden=rows.length!==0;
    }
    let offset=0,filter="",sort="",category="",tab="catalog", iconOpen=false, saving=false;
    function draw(){
      const list=data.achievements.filter(r=>(!category||r.category===category)&&(!filter||
        ({public:r.visibility==="PUBLIC",hidden:r.visibility==="HIDDEN",earned:r.earned,
          missing:!r.earned,icon:Boolean(r.reward_icon_id)})[filter]));
      const rarityOrder=["COMMON","UNCOMMON","RARE","EPIC","LEGENDARY","MYTHIC"];
      if(sort==="progress")list.sort((a,b)=>(b.progress??-1)-(a.progress??-1));
      if(sort==="rarity")list.sort((a,b)=>rarityOrder.indexOf(b.rarity)-rarityOrder.indexOf(a.rarity));
      if(sort==="recent")list.sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
      const choices=(key,values,current)=>'<select aria-label="'+key+'" data-'+key+'>'+values.map(([v,n])=>option(v,n).replace('value="'+e(v)+'"','value="'+e(v)+'"'+(v===current?' selected':''))).join("")+'</select>';
      const equip=(kind,ids,current)=>'<label>'+({icon:"아이콘",title:"칭호",frame:"테두리"})[kind]+
        '<select data-equip="'+kind+'">'+ids.map(id=>option(id,id?(kind==="title"?titleName(id):id):"없음").replace(
          'value="'+e(id)+'"', 'value="'+e(id)+'"'+(id===current?' selected':''))).join("")+'</select></label>';
      root.innerHTML='<section class="panel growth-profile" data-frame="'+e(data.profile.frame)+'"><h2>'+art(data.profile.icon)+' Lv. '+data.level+
        ' · '+e(data.profile.title?titleName(data.profile.title):"칭호 없음")+'</h2><p>'+data.xp+' XP · '+(data.level_cost===null?"최고 레벨":
        '다음 레벨까지 '+(data.level_cost-data.level_xp)+' XP')+'</p>'+ (Number.isFinite(data.level_cost)&&data.level_cost>0?'<progress class="growth-xp" aria-label="레벨 경험치" max="'+data.level_cost+'" value="'+data.level_xp+'"></progress>':'')+'<p>획득 업적 '+data.achievements.filter(r=>r.earned).length+
        '/300 · 아이콘 '+data.icons.length+'/100 · 칭호 '+data.titles.length+'/50</p>'+
        (data.read_only?'':button("아이콘 변경",'data-icon-toggle aria-expanded="'+iconOpen+'"')+(iconOpen?'<div class="equip-icon-grid">'+Array.from({length:100},(_,i)=>{const id="icon-"+String(i).padStart(3,"0"),owned=data.icons.includes(id);return '<button type="button" data-icon-pick="'+id+'" aria-label="'+id+(owned?" 획득":" 미획득")+'" aria-pressed="'+(id===data.profile.icon)+'" '+(owned?"":"disabled")+'>'+(owned?art(id):"🔒")+'</button>';}).join("")+'</div>':"")+equip("title",["",...data.titles.map(t=>t.id)],data.profile.title)+
        equip("frame",data.frames,data.profile.frame))+'</section>'+
        (book?'<nav class="growth-tabs" aria-label="업적 메뉴">'+[['catalog','업적 도감'],['titles','칭호'],...(!data.read_only?[['ranks','순위']]:[])].map(([k,n])=>button(n,'data-growth-tab="'+k+'" aria-pressed="'+(tab===k)+'"')).join('')+'</nav><section class="panel" data-growth-panel="catalog" '+(tab==='catalog'?'':'hidden')+'><h2>업적 도감</h2><select aria-label="도감 필터" data-filter>'+
          Object.entries({"":"전체",public:"공개",hidden:"히든",earned:"획득",missing:"미획득",icon:"아이콘 보상"})
          .map(([v,n])=>option(v,n).replace('value="'+v+'"','value="'+v+'"'+(v===filter?' selected':''))).join("")+'</select>'+
          choices('category', [['','전체 분류'],...Array.from(new Set(data.achievements.map(r=>r.category).filter(Boolean))).map(c=>[c,c])],category)+choices('sort',[['','기본 순서'],['progress','달성 임박'],['rarity','희귀도'],['recent','최근 획득']],sort)+'<p>잠긴 히든 '+data.hiddenLocked+'개</p><div class="growth-entries">'+list.slice(offset,offset+20).map(r=>
          '<details data-rarity="'+e(r.rarity)+'"><summary>'+(r.earned?'✓ ':'')+e(r.name)+progress(r)+'</summary>'+(r.visibility==='PUBLIC'&&r.condition?'<p>'+e(r.condition)+'</p>':'')+'<p>'+e(r.rarity)+' · '+r.xp+' XP · '+e(r.date||"미획득")+'</p>'+
          art(r.reward_icon_id)+'</details>').join("")+'</div>'+
          button("이전",'data-move="-20" '+(offset?"":"disabled"))+button("다음",'data-move="20" '+(offset+20<list.length?"":"disabled"))+
          '</section>':'<section class="panel"><h2>이번 달 활동</h2><p>활동 '+(data.stats.monthly_days||0)+'일 · 연습 '+(data.stats.monthly_practice||0)+
          '건 · 과제 '+(data.stats.monthly_assignment||0)+'건 · 최장 연속 '+(data.stats.streak||0)+'일</p>'+
          '<h3>최근 6개월 연습</h3><ul class="growth-chart">'+(data.stats.trend||[]).map(point=>
          '<li><span>'+e(point.month)+'</span> <meter min="0" max="'+Math.max(1,...data.stats.trend.map(p=>p.practice))+
          '" value="'+Number(point.practice)+'"></meter> '+Number(point.practice)+'건</li>').join("")+'</ul></section>')+
        (book?"":achievementSummary())+
        (book?'<section class="panel" data-growth-panel="titles" '+(tab==='titles'?'':'hidden')+'><h2>획득한 칭호와 아이콘</h2><p>'+data.titles.map(t=>e(t.name||"칭호 정보 없음")+" "+e(t.date)).join(" · ")+'</p><div class="growth-icon-grid">'+
        Array.from({length:100},(_,i)=>{
          const id="icon-"+String(i).padStart(3,"0"), has=data.icons.includes(id);
          if(data.read_only&&!has)return "";
          return '<span title="'+(has?(id===data.profile.icon?"장착 중":"획득"):"미획득")+'">'+
            (has?art(id):'<span aria-label="미획득">?</span>')+'</span>';
        }).join("")+'</div></section>':'')+
        (!data.read_only&&book?'<section class="panel" data-growth-panel="ranks" '+(tab==='ranks'?'':'hidden')+'><h2>회원 순위</h2><select aria-label="순위 종류" data-rank>'+Object.entries(metrics).map(([k,n])=>option(k,n)).join("")+
          '</select>'+button("순위 보기","data-load-rank")+'<ol class="growth-podium" data-rank-podium aria-label="순위 시상대" hidden></ol><ol data-rank-list hidden></ol><p data-rank-empty hidden>집계된 순위가 없습니다.</p></section>':'')+
        (!data.read_only&&!book?'<section class="panel"><h2>다음 달 목표</h2>'+
          ["영상","활동일"].map((label,i)=>'<label>'+label+' <select data-goal-v2="'+i+'">'+[4,6,8,10,12].map(n=>option(n,n).replace('value="'+n+'"','value="'+n+'"'+(n===data.profile.goals?.[goalMonth]?.[i===0?"video_goal":"day_goal"]?" selected":""))).join("")+'</select></label>').join("")+
          button("목표 저장","data-save-v2")+'</section>':'')+'<p role="status" data-growth-status></p>';
    }
    let rankRequest=0;
    const status=text=>{if(root.isConnected)root.querySelector("[data-growth-status]").textContent=text;};
    async function save(args){if(saving)return;saving=true;try{data=await request("growthSave",args);if(root.isConnected){rankRequest++;draw();status("저장했습니다.");}}finally{saving=false;}}
    root.onchange=ev=>{
      const el=ev.target;
      if(el.hasAttribute("data-category")||el.hasAttribute("data-sort")){if(el.hasAttribute("data-category"))category=el.value;else sort=el.value;offset=0;rankRequest++;draw();}
      if(el.hasAttribute("data-filter")){filter=el.value;offset=0;rankRequest++;draw();}
      if(el.dataset.equip)save({kind:el.dataset.equip,id:el.value||null}).catch(err=>status(err.message));
      if(el.hasAttribute("data-rank")){
        rankRequest++;
        for(const node of root.querySelectorAll("[data-rank-list],[data-rank-podium],[data-rank-empty]"))node.hidden=true;
      }
    };
    root.onclick=async ev=>{
      const el=ev.target.closest("button");if(!el)return;
      try{
        if(el.hasAttribute?.("data-icon-toggle")){iconOpen=!iconOpen;draw();return;}
        if(el.dataset.iconPick){if(!data.read_only&&data.icons.includes(el.dataset.iconPick))await save({kind:"icon",id:el.dataset.iconPick});return;}
        if(el.dataset.growthTab){tab=el.dataset.growthTab;rankRequest++;draw();return;}
        if(el.dataset.move){offset+=Number(el.dataset.move);rankRequest++;draw();}
        if(el.hasAttribute("data-save-v2"))await save({video_goal:Number(root.querySelector('[data-goal-v2="0"]').value),
          day_goal:Number(root.querySelector('[data-goal-v2="1"]').value)});
        if(el.hasAttribute("data-load-rank")){
          const version=++rankRequest, rows=await request("growthRanks",{metric:root.querySelector("[data-rank]").value});
          if(root.isConnected&&version===rankRequest){
            if(rows?.pending){status("순위 집계 준비 중입니다.");return;}
            if(!Array.isArray(rows))throw new Error("잘못된 순위 응답");
            renderRanks(rows);status("");
          }
        }
      }catch(err){status(err.message);}
    };
    draw();
  }

  async function publicCatalog(root){
    const response=await fetch("./public-achievements.json");
    if(!response.ok)throw new Error("공개 업적을 불러오지 못했습니다.");
    const items=await response.json();
    if(!root.isConnected)return;
    const catalog=items.filter(item=>item.visibility==="PUBLIC");
    const categories=[...new Set(catalog.map(item=>item.category).filter(Boolean))];
    root.innerHTML='<section class="panel"><h2>공개 업적 도감</h2>'+
      '<label>업적 분류 <select data-public-category>'+option("","전체 분류")+
      categories.map(category=>option(category,category)).join("")+'</select></label>'+
      '<div class="growth-entries"></div></section>';
    const entries=root.querySelector('.growth-entries');
    const filter=root.querySelector('[data-public-category]');
    function draw(){
      entries.innerHTML=catalog.filter(item=>!filter.value||item.category===filter.value).map(item=>
        '<details data-rarity="'+e(item.rarity)+'"><summary>'+e(item.name)+'</summary><p>'+e(item.condition)+'</p>'+
        '<p>'+e(item.rarity)+' · '+Number(item.xp)+' XP</p>'+art(item.reward_icon_id)+'</details>').join("");
    }
    filter.onchange=draw;
    draw();
  }

  async function dashboard(root,request,today,book=false){
    let data=await request("growth");if(!root.isConnected)return;
    if(data.pending){root.textContent="첫 성장 기록 집계를 기다리고 있습니다.";return;}
    if(data.v2){viewV2(root,request,data,book,today);return;}
    const month=today.slice(0,7);
    let offset=0, filter="",category="",rarity="",sort="",metric="awards",rankVersion=0,tab="catalog";
    const rankNames={awards:"종합 업적",hidden:"히든 업적",level:"레벨",xp:"누적 경험치",icons:"아이콘",rare:"고등급 업적",monthly:"이번 달 활동일",streak:"최장 연속 활동",assignment:"정상 제출 월",growth:"전월 대비 활동일 증가"};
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
    async function ranks(){const v=++rankVersion, rows=await request("growthRanks",{metric});if(root.isConnected&&v===rankVersion)root.querySelector("ol").innerHTML=rows.map(r=>'<li>'+r.rank+'위 · '+e(r.nickname)+' · '+r.score+(r.mine?' (나)':'')+'</li>').join('');}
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
  return {calendar,dashboard,mountMyRank,publicCatalog};
})();
