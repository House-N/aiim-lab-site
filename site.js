(() => {
  const toggle=document.querySelector('.mobile-toggle'); const nav=document.querySelector('.fusion-top .nav');
  if(toggle&&nav){toggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));});}
  // ≤900px 时导航已是固定底部的标签栏（下拉在底栏里隐藏、不展开），
  // 「产品」就是普通链接，直接进 products.html 再从页面卡片选产品，
  // 所以这里不再拦截点击。桌面端仍靠 hover / focus-within 展开下拉。
  /* 导航高亮：当前页面对应的导航项加 is-current（产品详情页归到「产品」，新闻详情页归到「新闻」） */
  (()=>{
    const segs=location.pathname.split('/').filter(Boolean);
    const file=(segs.pop()||'index.html').replace(/\.html?$/i,'');
    const key=segs.includes('news')?'news':({'aerobase':'products','aerohand':'products','aerowave':'products'})[file]||file;
    document.querySelectorAll('.fusion-top .nav a').forEach(a=>{
      const href=a.getAttribute('href')||'';
      if(!href||href.startsWith('#'))return;
      const target=href.split('#')[0].split('/').pop().replace(/\.html?$/i,'');
      const hit=(key==='news'&&target==='news')||(key==='products'&&a.classList.contains('nav-parent'))||target===key;
      if(hit){a.classList.add('is-current');a.setAttribute('aria-current','page');}
    });
  })();
  const shell=document.querySelector('.wheel-shell'); if(!shell)return;
  const slides=[...shell.querySelectorAll('.wheel-slide')],dots=shell.querySelector('.wheel-dots'); let active=0,timer;
  slides.forEach((_,i)=>{const d=document.createElement('button');d.type='button';d.setAttribute('aria-label',`展示第 ${i+1} 张图片`);d.addEventListener('click',()=>show(i,true));dots.appendChild(d);});
  function pos(i){let d=(i-active+slides.length)%slides.length;if(d>slides.length/2)d-=slides.length;return d===0?'is-active':d===-1?'is-prev':d===1?'is-next':'is-far';}
  function show(i,restart=false){active=(i+slides.length)%slides.length;slides.forEach((s,n)=>{s.className=`wheel-slide ${pos(n)}`;s.setAttribute('aria-hidden',n===active?'false':'true');});[...dots.children].forEach((d,n)=>d.classList.toggle('active',n===active));const s=slides[active];document.querySelector('#wheelKicker').textContent=s.dataset.kicker;document.querySelector('#wheelTitle').textContent=s.dataset.title;document.querySelector('#wheelDesc').textContent=s.dataset.desc;document.querySelector('#wheelCurrent').textContent=String(active+1).padStart(2,'0');if(restart)start();}
  function start(){clearInterval(timer);timer=setInterval(()=>show(active+1),5200);} shell.querySelector('.wheel-prev').addEventListener('click',()=>show(active-1,true));shell.querySelector('.wheel-next').addEventListener('click',()=>show(active+1,true));slides.forEach((s,i)=>s.addEventListener('click',()=>i!==active&&show(i,true)));shell.addEventListener('mouseenter',()=>clearInterval(timer));shell.addEventListener('mouseleave',start);show(0);start();
})();
(() => {
  // 研究所页：新闻轮播（自动播放，悬停/聚焦暂停）
  const root=document.querySelector('.inst-carousel-shell'); if(!root)return;
  const track=root.querySelector('.inst-track');
  const slides=[...root.querySelectorAll('.inst-slide')];
  const dots=root.querySelector('.inst-dots');
  const counter=root.querySelector('.inst-counter');
  let i=0,timer;
  function go(n){
    i=(n+slides.length)%slides.length;
    track.style.transform=`translateX(-${i*100}%)`;
    [...dots.children].forEach((d,k)=>d.classList.toggle('active',k===i));
    counter.textContent=`${String(i+1).padStart(2,'0')} / ${String(slides.length).padStart(2,'0')}`;
    slides.forEach((s,k)=>s.setAttribute('aria-hidden',k===i?'false':'true'));
  }
  function start(){clearInterval(timer);if(!matchMedia('(prefers-reduced-motion: reduce)').matches){timer=setInterval(()=>go(i+1),6000);}}
  slides.forEach((_,n)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',`第 ${n+1} 条新闻`);b.addEventListener('click',()=>{go(n);start();});dots.appendChild(b);});
  root.querySelector('.inst-prev').addEventListener('click',()=>{go(i-1);start();});
  root.querySelector('.inst-next').addEventListener('click',()=>{go(i+1);start();});
  root.addEventListener('mouseenter',()=>clearInterval(timer));
  root.addEventListener('mouseleave',start);
  root.addEventListener('focusin',()=>clearInterval(timer));
  root.addEventListener('focusout',start);
  go(0); start();
})();
(() => {
  // 团队卡片：文字超出卡片高度时，底部渐隐提示「下面还有」
  const zones=[...document.querySelectorAll('.team-card-scroll')]; if(!zones.length)return;
  const sync=el=>{const more=el.scrollHeight-el.clientHeight-el.scrollTop>2;el.closest('.team-card-scrollwrap')?.classList.toggle('has-more',more);};
  zones.forEach(el=>{sync(el);el.addEventListener('scroll',()=>sync(el),{passive:true});});
  addEventListener('resize',()=>zones.forEach(sync));
})();
(() => {
  // 首页新闻：悬停/聚焦时左侧大图跟着切换；点击直接跳到对应详情页，不做拦截。
  const visual=document.querySelector('.news-visual'); if(!visual)return;
  const image=visual.querySelector('img'),title=document.querySelector('#newsTitle'),summary=document.querySelector('#newsSummary');
  const items=[...document.querySelectorAll('.news-item')];
  function show(item){if(item.classList.contains('active'))return;items.forEach(node=>node.classList.toggle('active',node===item));visual.classList.add('is-changing');const preload=new Image();preload.onload=()=>{image.src=item.dataset.image;image.alt=item.dataset.title;title.textContent=item.dataset.title;summary.textContent=item.dataset.summary;requestAnimationFrame(()=>visual.classList.remove('is-changing'));};preload.src=item.dataset.image;}
  items.forEach(item=>{item.addEventListener('mouseenter',()=>show(item));item.addEventListener('focus',()=>show(item));});
})();

(() => {
  // 新闻列表页：关键词 + 日期范围过滤，结果按每页固定条数分页
  const list=document.querySelector('.news-rows'); if(!list)return;
  const input=document.getElementById('newsSearch');
  const from=document.getElementById('newsDateFrom');
  const to=document.getElementById('newsDateTo');
  const clear=document.getElementById('newsDateClear');
  const count=document.getElementById('newsCount');
  const empty=document.querySelector('.news-empty');
  const pager=document.getElementById('newsPager');
  const prevBtn=pager?.querySelector('.pager-prev');
  const nextBtn=pager?.querySelector('.pager-next');
  const nums=pager?.querySelector('.pager-nums');
  const PER_PAGE=10; // 每页固定条数，改这里即可
  const rows=[...list.querySelectorAll('.news-row')];
  const dateOf=row=>row.querySelector('time')?.getAttribute('datetime')||'';
  let page=1;

  const found=()=>{
    const q=(input?.value||'').trim().toLowerCase();
    const dFrom=from?.value||'', dTo=to?.value||'';
    return rows.filter(row=>{
      const okQ=!q||(`${row.dataset.search||''} ${row.textContent}`).toLowerCase().includes(q);
      const d=dateOf(row);
      return okQ&&(!dFrom||d>=dFrom)&&(!dTo||d<=dTo);
    });
  };

  function render(){
    const hits=found(), total=hits.length;
    const pages=Math.max(1,Math.ceil(total/PER_PAGE));
    page=Math.min(Math.max(1,page),pages);
    rows.forEach(row=>{row.hidden=true;});
    hits.slice((page-1)*PER_PAGE,page*PER_PAGE).forEach(row=>{row.hidden=false;});
    if(empty)empty.hidden=total>0;
    const onePage=pager?total<=PER_PAGE:true;
    if(pager)pager.hidden=onePage;
    const pageText=onePage?'':` · 第 ${page}/${pages} 页`;
    const filtering=!!((input?.value||'').trim()||from?.value||to?.value);
    if(count)count.textContent=`${filtering?`${total} / ${rows.length} 条`:`共 ${rows.length} 条`}${pageText}`;
    if(prevBtn)prevBtn.disabled=page<=1;
    if(nextBtn)nextBtn.disabled=page>=pages;
    if(clear)clear.hidden=!(from?.value||to?.value);
    if(nums&&!onePage){
      nums.innerHTML='';
      for(let i=1;i<=pages;i++){
        const b=document.createElement('button');
        b.type='button';b.className='pager-num'+(i===page?' active':'');
        b.textContent=i;b.setAttribute('aria-label',`第 ${i} 页`);
        if(i===page)b.setAttribute('aria-current','page');
        b.addEventListener('click',()=>{page=i;render();toTop();});
        nums.appendChild(b);
      }
    }
  }

  const toTop=()=>document.querySelector('.news-archive-head')?.scrollIntoView({behavior:'smooth',block:'start'});
  const reset=()=>{page=1;render();};
  input?.addEventListener('input',reset);
  from?.addEventListener('change',reset);
  to?.addEventListener('change',reset);
  clear?.addEventListener('click',()=>{if(from)from.value='';if(to)to.value='';reset();});
  prevBtn?.addEventListener('click',()=>{page--;render();toTop();});
  nextBtn?.addEventListener('click',()=>{page++;render();toTop();});
  render();
})();

(() => {
  // 首页整屏滚动：桌面端滚轮一次切换一个主要板块，小屏幕保留自然滚动。
  const page=document.querySelector('.home-fullpage');
  if(!page)return;

  const desktop=matchMedia('(min-width: 901px) and (min-height: 820px)');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const panels=[...page.querySelectorAll(
    '.fusion-hero, .fusion-news, .fusion-research, .fusion-products, .fusion-outputs, .fusion-team-home, .site-footer'
  )];
  if(!panels.length)return;

  const labels=['首页','新闻','研究','产品','成果','团队','链接'];
  const rail=document.createElement('nav');
  rail.className='fullpage-rail';
  rail.setAttribute('aria-label','首页板块导航');
  panels.forEach((panel,index)=>{
    panel.classList.add('fullpage-panel');
    const button=document.createElement('button');
    button.type='button';
    button.innerHTML=`<span>${String(index+1).padStart(2,'0')}</span><b>${labels[index]}</b>`;
    button.setAttribute('aria-label',`前往${labels[index]}板块`);
    button.addEventListener('click',()=>go(index));
    rail.appendChild(button);
  });
  page.appendChild(rail);

  let active=0;
  let locked=false;
  let wheelTotal=0;
  let wheelReset;

  const headerOffset=()=>page.querySelector('.fusion-top')?.offsetHeight||0;
  const nearestPanel=()=>{
    const offset=headerOffset();
    let best=0;
    let distance=Infinity;
    panels.forEach((panel,index)=>{
      const next=Math.abs(panel.getBoundingClientRect().top-offset);
      if(next<distance){distance=next;best=index;}
    });
    return best;
  };

  const syncRail=index=>{
    active=index;
    [...rail.children].forEach((button,i)=>{
      button.classList.toggle('active',i===index);
      if(i===index)button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    });
  };

  function go(index){
    if(!desktop.matches)return;
    const next=Math.max(0,Math.min(panels.length-1,index));
    locked=true;
    syncRail(next);
    panels[next].scrollIntoView({behavior:reducedMotion.matches?'auto':'smooth',block:'start'});
    window.setTimeout(()=>{locked=false;},reducedMotion.matches?80:850);
  }

  const canConsumeWheel=target=>{
    const scrollable=target.closest?.('[data-native-scroll], .team-card-scroll, .bridge-step-scroll, .bridge-papers-scroll');
    if(!scrollable)return false;
    return scrollable.scrollHeight>scrollable.clientHeight;
  };

  addEventListener('wheel',event=>{
    if(!desktop.matches||event.ctrlKey||canConsumeWheel(event.target))return;
    event.preventDefault();
    if(locked)return;
    wheelTotal+=event.deltaY;
    clearTimeout(wheelReset);
    wheelReset=setTimeout(()=>{wheelTotal=0;},180);
    if(Math.abs(wheelTotal)<32)return;
    const direction=wheelTotal>0?1:-1;
    wheelTotal=0;
    go(nearestPanel()+direction);
  },{passive:false});

  addEventListener('keydown',event=>{
    if(!desktop.matches||event.defaultPrevented||/INPUT|TEXTAREA|SELECT/.test(event.target.tagName))return;
    const nextKeys=['PageDown','ArrowDown',' '];
    const prevKeys=['PageUp','ArrowUp'];
    if(nextKeys.includes(event.key)){event.preventDefault();go(nearestPanel()+1);}
    else if(prevKeys.includes(event.key)){event.preventDefault();go(nearestPanel()-1);}
    else if(event.key==='Home'){event.preventDefault();go(0);}
    else if(event.key==='End'){event.preventDefault();go(panels.length-1);}
  });

  const observer=new IntersectionObserver(entries=>{
    const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
    if(visible)syncRail(panels.indexOf(visible.target));
  },{threshold:[.35,.55,.75]});
  panels.forEach(panel=>observer.observe(panel));

  const syncMode=()=>{
    page.classList.toggle('fullpage-enabled',desktop.matches);
    rail.hidden=!desktop.matches;
    if(desktop.matches)syncRail(nearestPanel());
  };
  desktop.addEventListener('change',syncMode);
  syncMode();
})();

(() => {
  // 成果页：顶部下拉与页内导航在本页滚动到对应成果区块，不重新加载页面
  const links=document.querySelectorAll('.nav-dropdown a[href*="achievements.html#"], .subnav a[href^="#"]');
  links.forEach(link=>{
    link.addEventListener('click',event=>{
      const url=new URL(link.href,location.href);
      if(url.pathname!==location.pathname||!url.hash)return;
      const target=document.querySelector(url.hash);
      if(!target)return;
      event.preventDefault();
      target.scrollIntoView({behavior:'instant',block:'start'});
      try{history.replaceState(null,'',url.hash);}catch(e){}
      document.querySelector('.fusion-top .nav')?.classList.remove('open');
      document.querySelector('.mobile-toggle')?.setAttribute('aria-expanded','false');
      document.querySelectorAll('.nav-group.open').forEach(group=>group.classList.remove('open'));
    });
  });
})();

(() => {
  // 右侧浮动快捷入口：可收起 + 占位入口的轻提示
  const dock=document.querySelector('.site-dock'); if(!dock)return;
  const collapse=dock.querySelector('.dock-collapse');
  const open=dock.querySelector('.dock-open');
  const toast=dock.querySelector('.dock-toast');
  const KEY='aiim-dock-collapsed';
  let toastTimer;

  const setCollapsed=(value,persist=true)=>{
    dock.classList.toggle('is-collapsed',value);
    collapse?.setAttribute('aria-expanded',String(!value));
    open?.setAttribute('aria-expanded',String(!value));
    if(persist){try{localStorage.setItem(KEY,value?'1':'0');}catch(e){}}
  };

  // 记住用户上一次的选择，翻页也保持
  try{ if(localStorage.getItem(KEY)==='1') setCollapsed(true,false); }catch(e){}
  collapse?.addEventListener('click',()=>setCollapsed(true));
  open?.addEventListener('click',()=>setCollapsed(false));

  // 尚未接入真实链接的入口：点击给一句提示，避免看起来没反应
  dock.querySelectorAll('[data-todo]').forEach(item=>{
    item.addEventListener('click',()=>{
      if(!toast)return;
      toast.textContent=`${item.dataset.todo}入口待补充`;
      dock.classList.add('is-toasting');
      clearTimeout(toastTimer);
      toastTimer=setTimeout(()=>dock.classList.remove('is-toasting'),1800);
    });
  });

  // ── 拖动：拖动时自由移动，松手后水平吸附回最右缘，只记住垂直位置 ──
  // 只用行内 left/top 覆盖默认贴边定位，不改 CSS 与结构。
  const POS_KEY='aiim-dock-pos';
  const clamp=(v,lo,hi)=>Math.min(Math.max(v,lo),hi);
  let settleTimer;

  // 贴边基准用 documentElement 的 clientWidth/Height（不含滚动条），
  // innerWidth 会把滚动条那 ~17px 也算进去，吸附后栏的右半截会被压在滚动条底下
  //（研究所页整页锁死无滚动条，所以那边看不出问题，其他页面都会被挡一截）。
  const vw=()=>document.documentElement.clientWidth;
  const vh=()=>document.documentElement.clientHeight;
  // 手机端导航是固定贴底的标签栏，浮动栏拖到底时要停在它上面，别被压住
  const navBar=document.querySelector('.fusion-top .nav');
  const bottomBarH=()=>{
    if(!navBar)return 0;
    if(getComputedStyle(navBar).position!=='fixed')return 0;
    return navBar.getBoundingClientRect().height;
  };
  const edgeX=()=>Math.max(0,vw()-dock.getBoundingClientRect().width);
  const clampY=y=>clamp(y,0,Math.max(0,vh()-bottomBarH()-dock.getBoundingClientRect().height));
  const place=(x,y)=>{
    dock.style.left=`${Math.round(x)}px`;
    dock.style.top=`${Math.round(y)}px`;
    dock.style.right='auto';
    dock.style.transform='none';
  };

  // 恢复：兼容旧版 {x,y}，只取 y；x 一律重算贴右，翻页/刷新都回到最右侧
  try{
    const saved=JSON.parse(localStorage.getItem(POS_KEY)||'null');
    if(saved&&Number.isFinite(saved.y)) place(edgeX(),clampY(saved.y));
  }catch(e){}

  // 可拖动的交互提示；touchAction 防止移动端拖动被页面滚动抢走
  dock.style.cursor='grab';
  dock.style.touchAction='none';

  let drag=null,suppressClick=false,prevUserSelect='';

  // 拖动结束后浏览器还会补一次 click，捕获阶段挡掉，避免误触发入口提示
  dock.addEventListener('click',e=>{
    if(!suppressClick)return;
    e.preventDefault();e.stopPropagation();suppressClick=false;
  },true);

  dock.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    // 打断上一次可能尚未结束的吸附动画，避免拖动被过渡拖慢
    clearTimeout(settleTimer);
    dock.style.transition='';
    const r=dock.getBoundingClientRect();
    drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,
          originX:r.left,originY:r.top,w:r.width,h:r.height,moved:false};
  });

  dock.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
    if(!drag.moved){
      if(Math.hypot(dx,dy)<5)return;               // 小于 5px 仍算点击
      drag.moved=true;
      dock.style.cursor='grabbing';
      prevUserSelect=document.body.style.userSelect;
      document.body.style.userSelect='none';
      try{dock.setPointerCapture(e.pointerId);}catch(err){}
    }
    place(clamp(drag.originX+dx,0,Math.max(0,vw()-drag.w)),
          clamp(drag.originY+dy,0,Math.max(0,vh()-bottomBarH()-drag.h)));
    e.preventDefault();
  });

  const endDrag=e=>{
    if(!drag||(e.pointerId!=null&&e.pointerId!==drag.id))return;
    if(drag.moved){
      const y=clampY(dock.getBoundingClientRect().top);
      // 水平平滑吸附回最右缘，垂直停在用户拖到的高度
      dock.style.transition='left .34s cubic-bezier(.2,.75,.25,1)';
      void dock.offsetWidth;                       // 强制重排，确保过渡起点生效
      place(edgeX(),y);
      clearTimeout(settleTimer);
      settleTimer=setTimeout(()=>{dock.style.transition='';},380);
      try{localStorage.setItem(POS_KEY,JSON.stringify({y}));}catch(err){}
      suppressClick=true;
      dock.style.cursor='grab';
      document.body.style.userSelect=prevUserSelect;
      setTimeout(()=>{suppressClick=false;},0);
    }
    drag=null;
  };
  dock.addEventListener('pointerup',endDrag);
  dock.addEventListener('pointercancel',endDrag);

  // 窗口尺寸变化后重新贴住新的右缘，垂直位置夹回可视区
  addEventListener('resize',()=>{
    if(!dock.style.left)return;
    place(edgeX(),clampY(dock.getBoundingClientRect().top));
  });

  // 滚动条出现/消失（如展开折叠、页面内容变长）会改变内容宽度但不触发 resize，
  // 用 ResizeObserver 盯住文档元素，宽度一变就重新贴边；拖动中不打扰
  let lastVW=vw();
  if(typeof ResizeObserver==='function'){
    new ResizeObserver(()=>{
      const w=vw();
      if(drag||w===lastVW)return;
      lastVW=w;
      if(dock.style.left) place(edgeX(),clampY(dock.getBoundingClientRect().top));
    }).observe(document.documentElement);
  }
})();
