const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt()};`);
const root=document.documentElement,main=$('#main'),scr=$('#screen'),still=matchMedia('(prefers-reduced-motion: reduce)');
const PRE={Phosphor:['#00ff41','#030a05'],Amber:['#ffb000','#0c0700'],Ice:['#5ce1ff','#02080c'],Ultraviolet:['#b48cff','#07040e'],Ember:['#ff5a4d','#0d0303'],Bone:['#e8e6df','#0a0a0a']};
let L={preset:'Phosphor',accent:'#00ff41',bg:'#030a05',agent:{},glow:60,speed:100,density:100,scan:true,rain:true,layout:'downpour'};
try{const s=JSON.parse(localStorage.getItem('op-look')||'{}');for(const k in s)if(k in L&&typeof s[k]===typeof L[k])L[k]=s[k]}catch{}
/* ---- palette: two colours in, everything else derived ---- */
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),hex=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const x=rgb(a),y=rgb(b);return hex(x.map((v,i)=>v+(y[i]-v)*t))};
const lum=h=>{const[r,g,b]=rgb(h).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const con=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const pole=b=>con('#ffffff',b)>con('#000000',b)?'#ffffff':'#000000';
const fix=(c,b)=>{for(let i=0;i<=20;i++){const m=mix(c,pole(b),i/20);if(con(m,b)>=4.6)return m}return pole(b)};
function hue(h,deg){let[r,g,b]=rgb(h).map(v=>v/255);const M=Math.max(r,g,b),m=Math.min(r,g,b),d=M-m;let l=(M+m)/2,s=d?d/(1-Math.abs(2*l-1)):0,u=!d?0:M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4;
 if(s<.3){s=.6;u=deg>0?3.2:.6;l=Math.min(l,.7)}else u=(u+deg/60+6)%6;const f=n=>{const k=(n+u*2)%12;return 255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)))};return hex([f(0),f(8),f(4)])}
let adjusted=false;
// agents sit either side of the accent; never on red, which means an error
const spread=i=>{const c=hue(L.accent,[0,42,-48][i]),[r,g,b]=rgb(c);return r>1.8*Math.max(g,b)?hue(L.accent,84):c};
const agentColor=(p,i)=>L.agent[p.id]||(i?spread(i):L.accent);
function applyLook(){const{accent:a,bg:b}=L,panel=mix(b,a,.05),at=fix(a,panel),P={bg:b,panel,hover:mix(b,a,.11),line:mix(b,a,.24),text:fix(mix(a,pole(b),.68),panel),dim:fix(mix(b,a,.6),panel),accent:a,atext:at,on:pole(a),glow:lum(b)>.4?0:L.glow/100,err:fix('#ff6b5e',panel),warn:fix('#ffc24a',panel)};
 adjusted=at.toLowerCase()!==a.toLowerCase();for(const k in P)root.style.setProperty('--'+k,P[k]);root.style.colorScheme=lum(b)>.4?'light':'dark';
 const C={head:mix(a,pole(b),.86),accent:a};PLUGINS.forEach((p,i)=>{C[p.id]=agentColor(p,i);root.style.setProperty('--a-'+p.id,fix(C[p.id],b))});
 makeAtlas(C,P.glow);document.body.classList.toggle('noscan',!L.scan);try{localStorage.setItem('op-look',JSON.stringify(L))}catch{}}
/* ---- helpers ---- */
const moving=()=>L.rain&&!still.matches;
const plug=id=>PLUGINS.find(p=>p.id===id),live=()=>SESSIONS.filter(s=>plug(s.a).on&&!s.gone);
const sig=s=>`<span class="sig" style="--c:var(--a-${s.a})" title="${plug(s.a).name}">${plug(s.a).sigil}</span>`;
const pct=v=>Math.round(v*100)+'%',ago=m=>m<1?'now':m<60?m+' min ago':Math.round(m/60)+' h ago';
const stat=s=>plug(s.a).state!=='ready'?'<span class="warn">stale</span>':s.st;
const head=(w,p,s)=>`<div class="head"><div><h1 class="banner" style="margin:0;font-weight:400" aria-label="${w}"><pre class="banner" aria-hidden="true">${banner(w)}</pre></h1><p>${p}</p></div>${shape(s)}</div>`;
const T=(id,label,html,c='accent')=>`<section id="${id}" data-t="${esc(label)}" data-c="${c}">${html}</section>`;
/* ---- screens ---- */
const today=()=>(DAYS[13].reduce((a,v,i)=>a+(PLUGINS[i].on?v:0),0)/1000).toFixed(1)+'M';
const NAV=[['rain','RAIN','ﾒ'],['sessions','SESSIONS','ｾ'],['tokens','TOKENS','ﾄ'],['activity','ACTIVITY','ｱ'],['skills','SKILLS','ｽ'],['plugins','PLUGINS','ﾌ'],['look','SETTINGS','ﾗ']];
$('#nav').innerHTML=NAV.map(([id,l,k])=>`<button data-go="${id}"><i aria-hidden="true">${k}</i>${l}</button>`).join('');
$('#logo').textContent=innerWidth>760?banner('OPERATOR'):banner('OP');
let q='',flt='all',detail=null,installed=false,review=false;
const rowS=s=>`<button class="row" data-open="${s.id}" data-t="${esc(s.title)}" data-c="${s.a}">${sig(s)}<b>${esc(s.title)}</b><span class="bar" style="--c:var(--a-${s.a})">${bar(s.ctx,8)} ${pct(s.ctx)}</span><small>${stat(s)}, ${ago(s.ago)}. ${plug(s.a).name} ${s.p}, ${s.repo}</small></button>`;
const list=()=>{const r=live().filter(s=>(flt==='all'||s.st===flt)&&(s.title+s.repo).toLowerCase().includes(q.toLowerCase()));return r.map(rowS).join('')||`<div style="text-align:center;padding:24px">${shape('phone')}<p>No sessions match. Clear the search or pick another filter.</p></div>`};
const S={
 sessions(){if(detail)return one(SESSIONS.find(s=>s.id===detail));
  return head('SESSIONS',`${live().filter(s=>s.st==='running').length} running, ${live().length} in the last 24 hours.`,'crt')+`<input type="search" id="q" aria-label="Search sessions" placeholder="Search title or project" value="${esc(q)}"><div class="btns" style="margin-bottom:12px">${['all','running','idle','ended'].map(f=>`<button class="btn" data-flt="${f}" aria-pressed="${f===flt}">${f}</button>`).join('')}</div><div id="list">${list()}</div>`},
 tokens(){const mxd=Math.max(...DAYS.map(d=>d[0]+d[1]+d[2])),R=12,on=PLUGINS.map(p=>p.on);
  let g='';for(let r=R;r>0;r--){g+=(r===R?(mxd/1000).toFixed(1)+'M':r===R/2?(mxd/2000).toFixed(1)+'M':'').padStart(5)+' ';for(const d of DAYS){let a=0,c='';d.forEach((v,i)=>{if(!on[i])return;const n=(a+v)/mxd*R;if(!c&&n>r-.6)c=PLUGINS[i].id;a+=v});g+=c?`<span style="color:var(--a-${c})">██</span> `:'·  '}g+='\n'}
  g+='      '+DAYS.map((_,i)=>String(18+i).padEnd(3)).join('');
  return head('TOKENS',`${today()} today, counted per session file.`,'coin')+T('days','By day',`<h2>Last 14 days, to 31 December</h2><div class="scroll"><pre style="font-size:min(14px,calc((100vw - 96px)/33));line-height:1.25;display:inline-block">${g}</pre></div><p style="margin-top:8px">${PLUGINS.filter(p=>p.on).map(p=>`<span style="color:var(--a-${p.id})">██ ${p.name}</span>`).join('&nbsp; ')}</p>`)+
  T('top','By session','<h2>Today by session, thousands</h2>'+[...live()].sort((a,b)=>b.tok-a.tok).map(s=>`<button class="row" data-open="${s.id}">${sig(s)}<b>${esc(s.title)}</b><span class="bar" style="--c:var(--a-${s.a})">${bar(s.tok/655,10)} ${s.tok}</span></button>`).join(''))},
 activity(){let g='     00    06    12    18\n';const D=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];D.forEach((d,i)=>{g+=d+'  ';for(let h=0;h<24;h++){const w=(i<5?1:.35)*Math.exp(-((h-14)**2)/22)+(h>20?.35:0)+.12*Math.sin(i*7+h*3);g+=w>.75?'█':w>.45?'▓':w>.22?'▒':w>.08?'░':'·'}g+='\n'});
  return head('ACTIVITY','When your agents work. Afternoons, mostly.','pulse')+T('week','This week',`<h2>Tool calls by hour</h2><div class="scroll"><pre style="font-size:clamp(14px,2vw,20px);line-height:1.3;color:var(--atext)">${g}</pre></div><p class="dim" style="margin-top:8px">· none &nbsp;░ few &nbsp;▒ some &nbsp;▓ many &nbsp;█ most</p>`)+
  T('tools','Tools used','<h2>Tools used this week</h2>'+[['edit file',412],['run command',377],['read file',351],['search',198],['web page',44]].map(([n,v])=>`<div class="row"><span class="sig" style="--c:var(--atext)">▪</span><b>${n}</b><span class="bar">${bar(v/412,12)} ${v}</span></div>`).join(''))},
 skills(){const row=s=>`<div class="row"><span class="sig" style="--c:var(--atext)">✦</span><b>${s.n}</b><span class="dim">${s.uses} uses</span><small>${s.d}. From ${s.by}.</small></div>`,gl=SKILLS.filter(s=>s.w==='global');
  return head('SKILLS',`${gl.length} installed for every project. This screen comes straight after version 1.`,'disk')+
  T('global','Installed everywhere','<h2>Installed everywhere</h2>'+gl.map(row).join(''))+
  T('project','In a project','<h2>In a project</h2>'+SKILLS.filter(s=>s.w!=='global').map(s=>row({...s,by:s.w})).join(''))+
  T('install','Review and install',`<h2>Review and install</h2><div class="row"><span class="sig" style="--c:var(--atext)">+</span><b>${FOUND.n}</b><button class="btn" id="rev" aria-expanded="${review}">${installed?'Installed':review?'Close':'Review'}</button><small>${FOUND.d}. From ${FOUND.by}.</small></div>${review?`<p style="margin:8px 0 12px"><span class="warn">Read before you install:</span> it runs a script and sends files to a website. Both are marked.</p><div class="file">${FOUND.body}</div><div class="btns" style="margin-top:12px"><button class="btn" data-ins="global">Install everywhere</button><button class="btn" data-ins="operator">Install in operator</button></div>`:''}`)},
 plugins(){return head('PLUGINS','One plugin per agent. Switch one off and its sessions leave the rain.','plug')+PLUGINS.map(p=>T('p-'+p.id,p.name,`<div class="row">${sig({a:p.id})}<b>${p.name}</b><button class="btn" data-plug="${p.id}" aria-pressed="${p.on}">${p.on?'On':'Off'}</button><small>${p.on?p.state==='ready'?'Ready.':'<span class="warn">Stale.</span>':'Switched off.'} ${p.note}.</small></div><pre class="dim" style="font-size:14px;padding:0 0 0 38px">${p.platforms.map((x,i)=>`${i<p.platforms.length-1?'├':'└'}─ ${x}`).join('\n')}</pre>${p.on&&p.state!=='ready'?`<button class="btn" data-retry="${p.id}" style="margin:12px 0 0 38px">Retry</button>`:''}`,p.id)).join('')},
 look(){return head('SETTINGS','Any colour, not only green. Changes show at once.','dial')+
  T('presets','Colours',`<h2>Colours</h2><div class="sw">${Object.entries(PRE).map(([n,[a,b]])=>`<button data-pre="${n}" aria-pressed="${L.preset===n}" style="--k:${a};--b:${b}"><i aria-hidden="true">ｦｱｳｴｵｶｷｹ</i>${n}</button>`).join('')}</div>`)+
  T('custom','Your own colours',`<h2>Your own</h2><label class="f">Accent<input type="color" id="c-accent" value="${L.accent}"></label><label class="f">Background<input type="color" id="c-bg" value="${L.bg}"></label><p id="adj" class="warn"></p>`)+
  T('agents','Agent colours','<h2>Agents</h2>'+PLUGINS.map((p,i)=>`<label class="f"><span><span class="sig" style="--c:var(--a-${p.id})">${p.sigil}</span> ${p.name}</span><input type="color" id="a-${p.id}" value="${agentColor(p,i)}"></label>`).join('')+'<button class="btn" id="agreset">Match agents to the accent</button>')+
  T('fx','Effects',`<h2>Effects</h2>${[['glow','Glow',0,100],['speed','Rain speed',20,220],['density','Rain density',60,160]].map(([k,l,a,b])=>`<label class="f">${l}<input type="range" id="r-${k}" min="${a}" max="${b}" value="${L[k]}"></label>`).join('')}<label class="f">Scanlines<input type="checkbox" id="k-scan" ${L.scan?'checked':''}></label><label class="f">Falling rain<input type="checkbox" id="k-rain" ${L.rain?'checked':''}></label><button class="btn" id="reboot" style="margin-top:12px">Play the start-up again</button>`)}};
const PART={main:'Conversation',tools:'Tools',files:'Files',agent:'Subagents',skill:'Skills'};
function one(s){const by=k=>s.t.filter(t=>t[0]===k),li=(k,none)=>by(k).map(t=>`<div class="row"><span class="sig" style="--c:var(--a-${s.a})">${t[3]?'▓':'░'}</span><b>${t[1]}</b><span>${t[2]}</span><small>${t[3]?'Working now':'Last used '+ago(t[4])}</small></div>`).join('')||`<p class="dim">${none}</p>`;
 return `<button class="btn" data-go="sessions" style="margin-bottom:16px">Back to sessions</button><h1 style="font-size:24px;line-height:1.2;margin:0">${sig(s)} ${esc(s.title)}</h1><div class="kv"><span>${stat(s)}</span><span>${plug(s.a).name} ${s.p}</span><span>${s.repo}, ${s.br}</span><span>${s.tok}k tokens</span><span>$${s.cost.toFixed(2)}</span></div>`+
 T('d-main','Conversation',`<h2>Conversation</h2><p>“${esc(s.ask)}”</p><p class="bar" style="--c:var(--a-${s.a});margin-top:8px">${bar(s.ctx,16)} ${pct(s.ctx)} of context</p>`,s.a)+
 `<div class="two">${T('d-tools','Tools','<h2>Tool calls</h2>'+li('tools','No tool calls kept.'),s.a)}${T('d-files','Files','<h2>Files changed</h2>'+li('files','No files changed.'),s.a)}${T('d-agent','Subagents','<h2>Subagents</h2>'+li('agent','None used.'),s.a)}${T('d-skill','Skills','<h2>Skills</h2>'+li('skill','None used.'),s.a)}</div><button class="btn" id="arch">Archive session</button>`}
/* ---- load rain and strip ---- */
let cur='',fall=null,strip=[],raf=0,last=0;
function collect(){const seen=$$('[data-t]',scr);strip=seen.map(el=>({el,l:el.dataset.t,c:el.dataset.c||'accent'}));
 $('#stripkeys').innerHTML=strip.map((t,i)=>`<button tabindex="${i?-1:0}" data-s="${i}" aria-label="Go to ${esc(t.l)}" title="${esc(t.l)}"></button>`).join('')}
function go(id,part){cur=id;sel=null;main.classList.toggle('live',id==='rain');$$('#nav button').forEach(b=>b.dataset.go===id?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 if(id==='rain')rainScreen();else{scr.innerHTML=S[id]();collect();scr.scrollTop=0}
 $$('.shape',scr).forEach(SH.draw.bind(SH));const h=id==='rain'?'#rain':'#'+id;if(location.hash!==h)history.replaceState(null,'',h);
 if(moving())fall={t:0,part,cols:null};else if(part)flash($('#'+part))}
function redraw(){if(cur!=='rain'){const y=scr.scrollTop;scr.innerHTML=S[cur]();collect();scr.scrollTop=y;$$('.shape',scr).forEach(SH.draw.bind(SH))}}
function flash(el){if(!el)return;el.scrollIntoView({block:'start'});el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');el.addEventListener('animationend',()=>el.classList.remove('flash'),{once:true})}
const fc=$('#fall');
function drawFall(dt){fc.style.display='block';fall.t+=dt*1000;const[c,w,h]=fit(fc),cw=15*100/L.density,n=Math.ceil(w/cw),rows=Math.ceil(h/18);
 if(!fall.cols)fall.cols=Array.from({length:n},(_,i)=>stream({c:cur==='rain'?PLUGINS[Math.floor(rnd()*3)].id:(strip[i%Math.max(1,strip.length)]||{c:'accent'}).c,head:-rnd()*rows*.55,v:rows*(1.15+rnd()*.5),len:.5+rnd()*.4,rest:0,once:1,d:rnd()*160}));
 const bg=root.style.getPropertyValue('--bg');
 fall.cols.forEach((s,i)=>{const e=Math.max(0,Math.min(1,(fall.t-900-s.d)/340)),y=e*h;c.fillStyle=bg;c.fillRect(i*cw-.5,y,cw+1,h-y);c.save();c.beginPath();c.rect(i*cw-6,y,cw+12,h);c.clip();column(c,s,i*cw,0,rows,cw,18,s.c,dt);c.restore();if(e>0&&e<1)put(c,s.ch[1],'head',i*cw,y-9,cw,18,1)});
 if(fall.t>1400){const p=fall.part;fall=null;fc.style.display='none';if(p)flash($('#'+p))}}
let sCols=[],sHot=-1;
function drawStrip(dt){const cv=$('#strip canvas'),[c,w]=fit(cv),n=Math.max(strip.length,Math.floor(w/(15*100/L.density))),cw=w/n;if(!strip.length)return;
 while(sCols.length<n)sCols.push(stream({v:2+rnd()*2.5,len:.9,rest:.16,head:rnd()*6}));
 for(let i=0;i<n;i++){const t=Math.min(strip.length-1,Math.floor((i+.5)/n*strip.length));const s=sCols[i];s.b=.75;if(!moving())s.v=0;else if(!s.v)s.v=2+rnd()*2;column(c,s,i*cw,1,4,cw,16.5,strip[t].c,dt,sHot<0?1:t===sHot?1.6:.4)}
 if(sHot>=0){const l=strip[sHot].l,x0=Math.max(4,Math.min(w-l.length*10-8,(sHot+.5)/strip.length*w-l.length*5));c.fillStyle=root.style.getPropertyValue('--bg');c.fillRect(x0-6,18,l.length*10+12,30);[...l].forEach((ch,i)=>put(c,ASC(ch),'head',x0+i*10,23,10,20,1))}}
$('#stripkeys').addEventListener('pointerover',e=>sHot=+(e.target.dataset.s??-1));$('#stripkeys').addEventListener('pointerleave',()=>sHot=-1);
$('#stripkeys').addEventListener('focusin',e=>sHot=+(e.target.dataset.s??-1));$('#stripkeys').addEventListener('focusout',()=>sHot=-1);
/* ---- live rain ---- */
let G=[],sel=null,dk=0,hovering=false;
const LAY=[['downpour','Downpour'],['monitors','Monitors'],['depth','Depth']];
function streamsOf(s){if(s.st==='ended')return[stream({k:'main',l:s.title,still:true,len:.12+s.ctx*.35})];
 const f=m=>Math.max(.3,1-m/70),stale=plug(s.a).state!=='ready';
 const main=stream({k:'main',l:s.title,len:s.ctx,on:s.st==='running',ago:s.ago,sg:plug(s.a).sigil});
 return[main,...s.t.map(t=>stream({k:t[0],l:t[1]+(t[0]==='tools'||t[0]==='files'?' '+t[2]:''),len:.2+Math.min(.35,t[2]/200),on:!!t[3],ago:t[4],ref:t}))].slice(0,8).map(x=>Object.assign(x,{b:f(x.ago),v:stale?0:x.on?15+rnd()*9:1.6+rnd(),stale}))}
function rainScreen(){const run=live().filter(s=>s.st==='running').length;
 scr.innerHTML=`<div class="rhead"><div><b>${run} running</b> <span class="dim">of ${live().length}</span>, ${today()} tokens today</div><div class="btns" role="group" aria-label="Rain layout">${LAY.map(([k,l])=>`<button class="btn" data-lay="${k}" aria-pressed="${L.layout===k}">${l}</button>`).join('')}</div></div><div id="stage"><canvas aria-hidden="true"></canvas><div id="keys"></div></div><div id="read" aria-live="polite"></div>`;
 G=live().map(s=>({s,st:streamsOf(s)}));layout();readout()}
function layout(){const st=$('#stage');if(!st)return;const W=st.clientWidth,Hh=st.clientHeight,k=100/L.density,m=L.layout;st.className=m==='monitors'?'mon':'';
 G.forEach(g=>g.a=1);
 if(m==='downpour'){// every session side by side; narrow screens stack into bands
  let bands=1,cw;const tot=l=>l.reduce((a,g)=>a+g.st.length+1.3,0);const all=tot(G);const cap=W<560?17:24;while((cw=Math.min(cap*k,(W-16)*bands/(all+bands*3)))<10.5*k&&bands<4)bands++;
  const want=all/bands;let B=[[]],acc=0;G.forEach(g=>{const n=g.st.length+1.3;if(acc+n/2>want&&B.length<bands){B.push([]);acc=0}B.at(-1).push(g);acc+=n});
  B.forEach((b,i)=>{const w=Math.min(cap*k,(W-12)/tot(b)),gap=((W-12)-w*b.reduce((a,g)=>a+g.st.length,0))/b.length;let x=6+gap/2;const h=Hh/bands;b.forEach(g=>{Object.assign(g,{x,y:i*h+2,cw:w,w:w*g.st.length,h:h-4,foot:22,fx:gap*.8});x+=g.w+gap})})
 }else if(m==='monitors'){// a wall of screens, one per session; running ones are larger
  const n=G.length,c=W<560?2:Math.min(4,Math.ceil(Math.sqrt(n*W/Hh/1.2))),big=G.filter(g=>g.s.st==='running'),sm=G.filter(g=>g.s.st!=='running');
  const rowsOf=(l,c)=>{const r=[];for(let i=0;i<l.length;i+=c)r.push(l.slice(i,i+c));return r},R=[...rowsOf(big,c).map(r=>[r,1.7]),...rowsOf(sm,W<560?3:Math.max(c,sm.length)).map(r=>[r,1])],tot=R.reduce((a,r)=>a+r[1],0);let y=8;
  R.forEach(([r,v])=>{const h=(Hh-8)*v/tot,w=(W-8)/r.length;r.forEach((g,i)=>{const cw=Math.min((W<560?13:26)*k,(w-24)/g.st.length);Object.assign(g,{bx:8+i*w,x:8+i*w+(w-8-cw*g.st.length)/2,y,cw,w:cw*g.st.length,bw:w-8,h:h-8,foot:23})});y+=h})
 }else{// near is busy, far is quiet
  const tiers=[G.filter(g=>g.s.st==='ended'),G.filter(g=>g.s.st==='idle'),G.filter(g=>g.s.st==='running')];
  tiers.forEach((t,i)=>{const sc=[.34,.56,1][i],n=t.reduce((a,g)=>a+g.st.length,0),span=[.5,.8,1][i]*W,cw=Math.min(27*k*sc,(span-10)/(n+t.length*[4,2,.9][i])),gap=(span-n*cw)/Math.max(1,t.length);let x=(W-span)/2+gap/2;t.forEach(g=>{const h=Hh*[.42,.68,1][i];Object.assign(g,{x,y:(Hh-h)*.42,cw,w:cw*g.st.length,h,foot:i===2?22:0,a:[.75,.8,1][i],z:i,fx:gap*.8});x+=g.w+gap})});}
 const order=m==='depth'?[...G].sort((a,b)=>a.z-b.z):G;
 $('#keys').innerHTML=order.map((g,i)=>{const mon=m==='monitors',p=mon?0:Math.min(8,g.fx/2||0),x=mon?g.bx:g.x-p,w=mon?g.bw:g.w+2*p;return`<button class="g" tabindex="${i?-1:0}" data-g="${g.s.id}" style="--c:var(--a-${g.s.a});left:${x}px;top:${g.y}px;width:${w}px;height:${g.h}px" aria-label="${esc(g.s.title)}, ${plug(g.s.a).name}, ${g.s.st}, ${pct(g.s.ctx)} of context">${g.foot?`<span aria-hidden="true">${plug(g.s.a).sigil} ${esc(g.s.title)}</span>`:''}</button>`}).join('');mark()}
const mark=()=>$$('.g').forEach(b=>b.classList.toggle('on',b.dataset.g===sel?.id));
function pick(id,i=0){if(sel?.id!==id)dk=moving()?0:1;sel=id?{id,i}:null;mark();readout()}
function readout(){const r=$('#read');if(!r)return;if(!sel){r.innerHTML=`<p><b>Each group is one session, each stream one thing it is doing.</b></p><p class="dim">Fast means working now. A longer first stream means more context used. Touch or point at a group to decode it.</p>`;return}
 const g=G.find(g=>g.s.id===sel.id),s=g.s;r.innerHTML=`<div class="top">${sig(s)}<b style="flex:1">${esc(s.title)}</b><button class="btn" data-open="${s.id}">Open</button></div><p class="dim" style="font-size:14px">${stat(s)}, ${plug(s.a).name} ${s.p}, ${s.repo}. <span class="bar" style="--c:var(--a-${s.a})">${bar(s.ctx,8)} ${pct(s.ctx)}</span></p><div class="btns">${g.st.map((x,i)=>`<button class="btn" data-open="${s.id}" data-part="${x.k}" ${i===sel.i?'aria-pressed="true"':''}>${x.k==='main'?'conversation':esc(x.l)}</button>`).join('')}</div>`}
function drawLive(dt){const cv=$('#stage canvas');if(!cv)return;const[c]=fit(cv),now=performance.now()/1e3;if(sel)dk=Math.min(1,dk+dt*2.2);
 const o=L.layout==='depth'?[...G].sort((a,b)=>a.z-b.z):G;
 for(const g of o){const me=sel?.id===g.s.id,ch=g.cw*1.16,rows=Math.max(3,Math.floor((g.h-g.foot-2)/ch)),dim=(sel&&!me?.4:1)*g.a;
  const sway=L.layout==='depth'&&moving()&&!sel?Math.sin(now*.35)*[9,4,0][g.z]:0;
  g.st.forEach((s,i)=>{const hot=me&&i===sel.i;column(c,s,g.x+i*g.cw+sway,g.y+2,Math.min(110,rows),g.cw,ch,g.s.a,moving()?dt*L.speed/100:0,dim,me?s.l:'',me?Math.max(.01,dk):0);
   if(s.sg&&!me)put(c,ASC(s.sg),'head',g.x+i*g.cw+sway,g.y+2,g.cw,ch,dim)})}}
// the sample sessions keep working: streams wake up and settle down
setInterval(()=>{if(document.hidden||cur!=='rain'||sel)return;const run=G.filter(g=>g.s.st==='running'&&plug(g.s.a).state==='ready');if(!run.length)return;const g=run[Math.floor(rnd()*run.length)],s=g.st[1+Math.floor(rnd()*(g.st.length-1))];if(!s?.ref)return;s.on=!s.on;s.ref[3]=+s.on;s.v=s.on?15+rnd()*9:2;s.b=s.on?1:.7;if(s.on){s.ref[2]++;if(s.k==='tools'||s.k==='files')s.l=s.ref[1]+' '+s.ref[2]}},1600);
/* ---- events ---- */
let touch=false;addEventListener('pointerdown',e=>touch=e.pointerType!=='mouse',true);
scr.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const b=e.target.closest('.g');if(b){const g=G.find(g=>g.s.id===b.dataset.g),i=at(g,e);if(sel?.id!==g.s.id||sel.i!==i){pick(g.s.id,i);hovering=true}}else if(hovering&&e.target.closest('#stage')){hovering=false;pick(null)}});
const at=(g,e)=>Math.max(0,Math.min(g.st.length-1,Math.floor((e.clientX-$('#stage').getBoundingClientRect().left-g.x)/g.cw)));
scr.addEventListener('focusin',e=>{const b=e.target.closest('.g');if(b&&!touch&&b.matches(':focus-visible'))pick(b.dataset.g)});
const open=(id,part='')=>{detail=id;go('sessions',part?'d-'+part:'')};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b){if(e.target.closest('#stage'))pick(null);return}const d=b.dataset;
 if(d.go){detail=null;go(d.go)}else if(d.g){const g=G.find(g=>g.s.id===d.g),i=e.detail?at(g,e):0;if(touch&&e.detail&&!(sel?.id===d.g&&sel.i===i))pick(d.g,i);else open(d.g,g.st[i].k)}
 else if(d.open)open(d.open,d.part);else if(d.s)flash(strip[d.s].el);
 else if(d.lay){L.layout=d.lay;sel=null;applyLook();$$('[data-lay]').forEach(x=>x.setAttribute('aria-pressed',x===b));layout();readout()}
 else if(d.flt){flt=d.flt;redraw()}
 else if(d.plug){const p=plug(d.plug);p.on=!p.on;redraw()}else if(d.retry){plug(d.retry).state='ready';plug(d.retry).note='Reads its session files';redraw()}
 else if(d.pre){L.preset=d.pre;[L.accent,L.bg]=PRE[d.pre];L.agent={};applyLook();redraw()}
 else if(d.ins){SKILLS.push({...FOUND,w:d.ins,uses:0});installed=true;review=false;redraw()}
 else if(b.id==='rev'){if(!installed){review=!review;redraw()}}else if(b.id==='agreset'){L.agent={};applyLook();redraw()}
 else if(b.id==='reboot')boot();else if(b.id==='arch')ask();
 else if(b.id==='no')$('#dlg').close();else if(b.id==='yes'){SESSIONS.find(s=>s.id===detail).gone=true;$('#dlg').close();detail=null;go('sessions')}});
function ask(){const s=SESSIONS.find(s=>s.id===detail),run=s.st==='running';$('#dlg').innerHTML=`<h2>${run?'This session is still running':'Archive this session?'}</h2>${shape('pills',38,18)}<p>${run?'Archive it once it has ended.':'It leaves the list. Its files stay on disk.'}</p><div class="btns">${run?'<button class="btn" id="no">Close</button>':'<button class="btn" id="no">Cancel</button><button class="btn" id="yes">Archive</button>'}</div>`;$('#dlg').showModal();$$('.shape',$('#dlg')).forEach(SH.draw.bind(SH))}
document.addEventListener('input',e=>{const t=e.target,i=t.id;if(i==='q'){q=t.value;$('#list').innerHTML=list();collect();return}
 if(i.startsWith('c-')){L[i.slice(2)]=t.value;L.preset='Custom';$$('[data-pre]').forEach(b=>b.setAttribute('aria-pressed',false))}else if(i.startsWith('a-'))L.agent[i.slice(2)]=t.value;else if(i.startsWith('r-'))L[i.slice(2)]=+t.value;else if(i.startsWith('k-'))L[i.slice(2)]=t.checked;else return;
 applyLook();if($('#adj'))$('#adj').textContent=adjusted?'Text uses a lighter or darker shade of this accent so it stays readable.':''});
document.addEventListener('keydown',e=>{if(!$('#boot').classList.contains('off')){endBoot();return}if(e.key==='Escape'){if(fall)fall.t=2000;else if(sel)pick(null)}
 const k={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key],b=document.activeElement;if(k&&b.matches?.('.g,#stripkeys button')){e.preventDefault();const l=[...b.parentNode.children],n=l[(l.indexOf(b)+k+l.length)%l.length];b.tabIndex=-1;n.tabIndex=0;n.focus()}});
addEventListener('resize',()=>{$('#logo').textContent=innerWidth>760?banner('OPERATOR'):banner('OP');if(cur==='rain')layout()});
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(NAV.some(n=>n[0]===h)&&h!==cur){detail=null;go(h)}});
/* ---- one frame loop ---- */
let ft=0,sh=0;
function frame(t){raf=requestAnimationFrame(frame);if(t-ft<31)return;const dt=Math.min(.1,(t-ft)/1e3);ft=t;if(!moving()&&fall){fall=null;fc.style.display='none'}
 const b=!$('#boot').classList.contains('off');if(!b){if(cur==='rain')drawLive(dt);else drawStrip(dt);if(fall)drawFall(dt)}
 if(!still.matches&&t-sh>80&&(!fall||b)){sh=t;SH.t=t/1000;$$(b?'#boot .shape':'dialog[open] .shape,#screen .shape').forEach(e=>{const r=e.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)SH.draw(e)})}}
let bt=0;
function endBoot(){clearInterval(bt);if($('#boot').classList.contains('off'))return;$('#boot').classList.add('off');const h=location.hash.slice(1);go(NAV.some(n=>n[0]===h)&&!cur?h:'rain')}
function boot(){if(still.matches){endBoot();return}$('#boot').classList.remove('off');const l=['OPERATOR 0.1 prototype','',...PLUGINS.map(p=>`plugin ${p.name.padEnd(8,'.')} ${p.state==='ready'?'ok':'stale'}`),`sessions ....... ${live().length} found`,'opening the rain'];let i=0;$('#bootlog').textContent='';clearInterval(bt);bt=setInterval(()=>{$('#bootlog').textContent=l.slice(0,++i).join('\n')+' █';if(i>l.length+1)endBoot()},210)}
$('#boot').addEventListener('click',endBoot);
$('#bootname').textContent=banner('OPERATOR');applyLook();
document.fonts?.load('21px DotGothic16',KANA).then(()=>applyLook()).catch(()=>{});document.fonts?.load('700 19px "JetBrains Mono"').then(()=>applyLook()).catch(()=>{});
boot();frame(0);
