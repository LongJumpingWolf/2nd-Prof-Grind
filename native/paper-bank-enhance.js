/* PYQ Atlas: LTMMC paper library behaviour.
   Runs after paper-bank.js. Builds the subject and filter bar, filters papers,
   keeps the index in sync while scrolling, and exports a paper as PDF. */
(function(){
  var root=document.getElementById('paper-bank');
  if(!root)return;
  var app=document.getElementById('paper-app')||document.documentElement;
  var top=root.querySelector('.pb-top'),tabs=root.querySelector('.pb-tabs'),main=root.querySelector('main');
  var articles=[].slice.call(root.querySelectorAll('.pb-paper-wrap'));
  var state={term:'all',year:'all',q:''};

  /* Eyebrow above the page title */
  var h1=top&&top.querySelector('h1');
  if(h1&&!top.querySelector('.pl-eyebrow')){
    var eb=document.createElement('div');eb.className='pl-eyebrow';
    eb.textContent='LTMMC & General Hospital \u00b7 Sion, Mumbai';top.insertBefore(eb,h1);
  }

  /* Filter options come from the papers themselves, so new years or terms appear automatically */
  function uniq(k){var o=[];articles.forEach(function(a){var v=a.dataset[k];if(v&&o.indexOf(v)<0)o.push(v)});return o}
  var order=['I Term','II Term','Prelims'],found=uniq('term');
  var terms=order.filter(function(t){return found.indexOf(t)>-1}).concat(found.filter(function(t){return order.indexOf(t)<0}));
  var years=uniq('year').sort(function(a,b){return b-a});

  function seg(label,key,values){
    var g=document.createElement('div');g.className='pl-fg';
    var l=document.createElement('span');l.className='pl-fl';l.textContent=label;g.appendChild(l);
    var s=document.createElement('div');s.className='pl-seg';s.setAttribute('role','group');s.setAttribute('aria-label',label);
    [['all','All']].concat(values.map(function(v){return[v,v]})).forEach(function(p){
      var b=document.createElement('button');b.type='button';b.textContent=p[1];b.dataset.v=p[0];
      b.setAttribute('aria-pressed',p[0]==='all'?'true':'false');
      b.addEventListener('click',function(){
        state[key]=p[0];
        [].forEach.call(s.children,function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});
        apply();
      });
      s.appendChild(b);
    });
    g.appendChild(s);return g;
  }

  var bar=document.createElement('div');bar.className='pl-bar';
  var inner=document.createElement('div');inner.className='pl-bar-in';
  var filters=document.createElement('div');filters.className='pl-filters';
  filters.appendChild(seg('Term','term',terms));
  filters.appendChild(seg('Year','year',years));
  var sw=document.createElement('label');sw.className='pl-search';
  sw.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.7"/><path d="M10.6 10.6L14 14"/></svg>';
  var search=document.createElement('input');search.type='search';search.placeholder='Search a topic or question';
  search.setAttribute('aria-label','Search papers');search.autocomplete='off';sw.appendChild(search);filters.appendChild(sw);
  var meta=document.createElement('div');meta.className='pl-meta';
  var count=document.createElement('span');count.className='pl-count';count.setAttribute('aria-live','polite');
  var clear=document.createElement('button');clear.type='button';clear.className='pl-clear';clear.textContent='Clear filters';clear.hidden=true;
  meta.appendChild(count);meta.appendChild(clear);filters.appendChild(meta);
  inner.appendChild(tabs);inner.appendChild(filters);bar.appendChild(inner);top.after(bar);

  var empty=document.createElement('div');empty.className='pl-empty';empty.hidden=true;
  empty.innerHTML='No papers match these filters.<button type="button">Clear filters</button>';
  main.appendChild(empty);

  function reset(){
    state.term='all';state.year='all';state.q='';search.value='';
    [].forEach.call(filters.querySelectorAll('.pl-seg'),function(s){[].forEach.call(s.children,function(b,i){b.setAttribute('aria-pressed',i===0?'true':'false')})});
    apply();
  }
  clear.addEventListener('click',reset);
  empty.querySelector('button').addEventListener('click',reset);
  search.addEventListener('input',function(){state.q=search.value.trim().toLowerCase();apply()});

  function activeSubject(){
    var a=tabs.querySelector('.pb-tabbtn[aria-current="true"]');
    return a?a.dataset.s:(articles[0]&&articles[0].dataset.subject);
  }

  function apply(){
    var subject=activeSubject(),shown=0,total=0;
    articles.forEach(function(a){
      var inSubj=a.dataset.subject===subject;if(inSubj)total++;
      var ok=inSubj&&(state.term==='all'||a.dataset.term===state.term)&&(state.year==='all'||a.dataset.year===state.year)&&(!state.q||a.textContent.toLowerCase().indexOf(state.q)>-1);
      if(inSubj){a.hidden=!ok;if(ok)shown++}
    });
    /* hide group headings with no visible papers */
    [].forEach.call(root.querySelectorAll('.pb-grp'),function(g){
      var n=g.nextElementSibling,any=false;
      while(n&&!n.classList.contains('pb-grp')){if(n.classList.contains('pb-paper-wrap')&&!n.hidden)any=true;n=n.nextElementSibling}
      g.hidden=!any;
    });
    /* index: hide links and headings for hidden papers */
    [].forEach.call(root.querySelectorAll('.pb-toc'),function(toc){
      var head=null,headHas=false;
      function close(){if(head)head.hidden=!headHas}
      [].forEach.call(toc.children,function(c){
        if(c.classList.contains('pb-tg')){close();head=c;headHas=false}
        else{var t=document.getElementById((c.getAttribute('href')||'').slice(1));var vis=!!t&&!t.hidden;c.hidden=!vis;if(vis)headHas=true}
      });
      close();
    });
    count.textContent=shown+' of '+total+' paper'+(total===1?'':'s');
    empty.hidden=shown!==0;
    clear.hidden=state.term==='all'&&state.year==='all'&&!state.q;
    measure();
  }

  /* Sticky offsets used by the stylesheet */
  function measure(){
    var tb=app.querySelector('.pl-top');
    app.style.setProperty('--pl-th',(tb?tb.offsetHeight:0)+'px');
    app.style.setProperty('--pl-bh',(matchMedia('(min-width:980px)').matches?bar.offsetHeight:0)+'px');
  }
  window.addEventListener('resize',measure);

  /* Follow the subject tab that paper-bank.js switches */
  new MutationObserver(function(){setTimeout(apply,0)}).observe(tabs,{attributes:true,subtree:true,attributeFilter:['aria-current']});
  window.addEventListener('hashchange',function(){setTimeout(apply,0)});

  /* Index title, and close it after a tap on small screens */
  var box=root.querySelector('.pb-toc-box'),sum=box&&box.querySelector('summary');
  if(sum)sum.textContent='Jump to a paper';
  if(box)box.addEventListener('click',function(e){
    if(e.target.closest&&e.target.closest('.pb-toc a')&&!matchMedia('(min-width:980px)').matches)box.open=false;
  });

  /* Highlight the paper in view inside the index */
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){
      es.forEach(function(en){
        if(!en.isIntersecting)return;
        var id=en.target.id;
        [].forEach.call(root.querySelectorAll('.pb-toc a'),function(a){
          var cur=a.getAttribute('href')==='#'+id;
          if(cur)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');
        });
      });
    },{root:app===document.documentElement?null:app,rootMargin:'-25% 0px -60% 0px'});
    articles.forEach(function(a){io.observe(a)});
  }

  /* PDF export */
  articles.forEach(function(a){
    var tab=a.querySelector('.pb-tab');if(!tab||tab.querySelector('.pb-download'))return;
    var b=document.createElement('button');b.type='button';b.className='pb-download';b.textContent='Download PDF';
    b.addEventListener('click',function(){download(a,b)});tab.appendChild(b);
  });

  function buildAtlasCover(){
    var el=document.createElement('section');
    el.id='pyq-atlas-export-cover';
    el.setAttribute('aria-hidden','true');
    /* Keep it out of the visible paper viewer. html2canvas reveals it only in its cloned export document. */
    el.style.cssText='position:fixed;left:0;top:0;width:794px;height:1123px;box-sizing:border-box;background:#fafaf7;color:#20211e;font-family:Arial,sans-serif;padding:86px 90px 64px;z-index:-1;visibility:hidden;overflow:hidden;pointer-events:none';
    el.innerHTML=
      '<div style="text-align:center;padding-top:58px">'+
        '<img data-cover-logo src="/icons/pyq-atlas-source-1920x1920.png" alt="" style="width:92px;height:92px;object-fit:contain;border-radius:18px;display:block;margin:0 auto 20px">'+
        '<div style="font:700 34px Georgia,serif;letter-spacing:-.5px">PYQ Atlas</div>'+
        '<div style="width:52px;height:3px;background:#087253;margin:38px auto 38px"></div>'+
        '<div style="font:700 36px/1.25 Georgia,serif">Thank you for downloading.</div>'+
      '</div>'+
      '<div style="margin-top:126px">'+
        '<div style="font:700 10px Arial,sans-serif;letter-spacing:2px;color:#898b80;margin-bottom:22px">WHAT YOU WILL FIND ON PYQ ATLAS</div>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:46px;row-gap:26px;font:14px/1.5 Arial,sans-serif;color:#5e6059">'+
          '<div><b style="display:block;color:#20211e;margin-bottom:3px"><i style="color:#087253;font-style:normal">•</i> &nbsp;MUHS question bank</b>Subject-wise and chapter-wise previous-year questions for Pathology, Microbiology and Pharmacology.</div>'+
          '<div><b style="display:block;color:#20211e;margin-bottom:3px"><i style="color:#087253;font-style:normal">•</i> &nbsp;Repeated questions</b>See which questions and topics keep coming back, so you can prioritise.</div>'+
          '<div><b style="display:block;color:#20211e;margin-bottom:3px"><i style="color:#087253;font-style:normal">•</i> &nbsp;LAQ, SAQ and MCQ</b>Filter questions by the exam format you are preparing for.</div>'+
          '<div><b style="display:block;color:#20211e;margin-bottom:3px"><i style="color:#087253;font-style:normal">•</i> &nbsp;Search and filters</b>Search by topic, browse in textbook order, sort by repetition or filter by year.</div>'+
          '<div><b style="display:block;color:#20211e;margin-bottom:3px"><i style="color:#087253;font-style:normal">•</i> &nbsp;LTMMC paper library</b>Internal, term and college papers, organised by subject and year. Search and download.</div>'+
          '<div><b style="display:block;color:#20211e;margin-bottom:3px"><i style="color:#087253;font-style:normal">•</i> &nbsp;Revision tracking</b>Mark questions as reviewed and keep track of your progress.</div>'+
        '</div>'+
        '<div style="margin-top:28px;font:12px Arial,sans-serif;color:#898b80">Made primarily for Second Year MBBS students of LTMMC, Sion, Mumbai.</div>'+
      '</div>'+
      '<div style="position:absolute;left:90px;right:90px;bottom:58px;border-top:1px solid #e5e1d4;padding-top:28px;display:flex;justify-content:space-between;align-items:flex-start;font:10px Arial,sans-serif;color:#888a80">'+
        '<div><div style="letter-spacing:1px;margin-bottom:9px">WEBSITE</div><div style="font-size:13px;color:#087253">2nd-prof-grind.vercel.app</div></div>'+
        '<div style="text-align:right"><div style="letter-spacing:1px;margin-bottom:9px">INSTAGRAM</div><div style="display:flex;align-items:center;justify-content:flex-end;gap:9px;font-size:13px;color:#20211e"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:24px;height:24px;display:block"><defs><linearGradient id="atlas-ig-gradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffdc80"/><stop offset=".35" stop-color="#f77737"/><stop offset=".65" stop-color="#e1306c"/><stop offset="1" stop-color="#833ab4"/></linearGradient></defs><rect x="1" y="1" width="22" height="22" rx="6" fill="url(#atlas-ig-gradient)"/><rect x="6" y="6" width="12" height="12" rx="3.5" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="17" cy="7" r="1" fill="#fff"/></svg>@adi.pocyte</div></div>'+
      '</div>';
    document.body.appendChild(el);
    return el;
  }

  async function addAtlasCover(pdf){
    var cover=buildAtlasCover();
    try{
      var logo=cover.querySelector('[data-cover-logo]');
      if(!logo.complete){
        await new Promise(function(resolve,reject){
          var timer=setTimeout(function(){cleanup();reject(new Error('Cover logo timed out'))},5000);
          function cleanup(){clearTimeout(timer);logo.removeEventListener('load',onLoad);logo.removeEventListener('error',onError)}
          function onLoad(){cleanup();resolve()}
          function onError(){cleanup();reject(new Error('Cover logo failed to load'))}
          logo.addEventListener('load',onLoad,{once:true});
          logo.addEventListener('error',onError,{once:true});
        });
      }
      if(!logo.naturalWidth)throw new Error('Cover logo is unavailable');
      var canvas=await html2canvas(cover,{scale:2,backgroundColor:'#fafaf7',useCORS:true,logging:false,width:794,height:1123,windowWidth:794,onclone:function(clonedDoc){var cloned=clonedDoc.getElementById('pyq-atlas-export-cover');if(cloned){cloned.style.visibility='visible';cloned.style.zIndex='1';cloned.style.left='0';cloned.style.top='0';}}});
      pdf.addImage(canvas.toDataURL('image/jpeg',.96),'JPEG',0,0,595.28,841.89,undefined,'FAST');
      /* Preserve the two clickable destinations from the supplied cover sample. */
      pdf.link(68.25,783.75,118.5,18.75,{url:'https://2nd-prof-grind.vercel.app/'});
      pdf.link(444.75,783.75,82.5,18.75,{url:'https://www.instagram.com/adi.pocyte/'});
      return true;
    }finally{
      if(cover.parentNode)cover.parentNode.removeChild(cover);
    }
  }

  async function download(a,b){
    var papers=[].slice.call(a.querySelectorAll('.pb-paper')),zs=papers.map(function(p){return[p,p.style.zoom]});
    zs.forEach(function(z){z[0].style.zoom=1});
    var pages=[].slice.call(a.querySelectorAll('.pb-page'));
    if(!pages.length){zs.forEach(function(z){z[0].style.zoom=z[1]});b.textContent='Open this subject first';return}
    var original='Download PDF';b.disabled=true;b.textContent='Preparing PDF';
    try{
      if(!window.html2canvas||!window.jspdf)throw new Error('PDF tools unavailable');
      var jsPDF=window.jspdf.jsPDF,pdf=new jsPDF({orientation:'portrait',unit:'pt',format:'a4',compress:true});
      /* Cover rendering is optional. If it fails, continue with the student's paper. */
      var coverAdded=false;
      try{coverAdded=await addAtlasCover(pdf)}catch(coverError){console.warn('PYQ Atlas cover could not be added. Downloading paper without it.',coverError)}
      for(var i=0;i<pages.length;i++){
        var c=await html2canvas(pages[i],{scale:2,backgroundColor:'#fff',useCORS:true,logging:false,windowWidth:794});
        if(i>0||coverAdded)pdf.addPage();
        pdf.addImage(c.toDataURL('image/jpeg',.94),'JPEG',0,0,595.28,841.89,undefined,'FAST');
      }
      /* If cover rendering failed, the initial jsPDF page is still the first paper page. */
      var lab=(a.querySelector('.pb-tab')||{}).innerText||'paper',safe=lab.replace(/\\s+/g,'-').replace(/[^a-z0-9-]/gi,'').slice(0,70);
      pdf.save('LTMMC-'+(safe||'paper')+'.pdf');
      zs.forEach(function(z){z[0].style.zoom=z[1]});
      b.textContent='Downloaded';
      setTimeout(function(){b.textContent=original;b.disabled=false},1800);
    }catch(e){
      console.error(e);zs.forEach(function(z){z[0].style.zoom=z[1]});
      b.textContent='Try again';b.disabled=false;
    }
  }

  apply();
})();