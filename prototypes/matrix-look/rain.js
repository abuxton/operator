// Rain engine: characters are drawn once into an atlas, then copied.
const KANA='ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ012345789:=*+<>¦|',NK=KANA.length,KL=KANA.indexOf('0');
const ASC=c=>{const k=c.charCodeAt(0);return k>32&&k<127?NK+k-33:-1};
const AW=20,AH=24,PAD=8,AS=2;let atlas=document.createElement('canvas'),AK=[];
function makeAtlas(colors,glow){AK=Object.keys(colors);const N=NK+94,w=(AW+2*PAD)*AS,h=(AH+2*PAD)*AS,per=Math.floor(4000/w),lines=Math.ceil(N/per);
 atlas.width=per*w;atlas.height=lines*h*AK.length;atlas.per=per;atlas.lines=lines;const c=atlas.getContext('2d');c.textAlign='center';c.textBaseline='middle';
 AK.forEach((k,r)=>{for(let g=0;g<N;g++){const x=(g%per)*w,y=(r*lines+Math.floor(g/per))*h;c.save();c.translate(x+w/2,y+h/2);c.scale(g<KL?-AS:AS,AS);
  c.font=g<NK?'21px DotGothic16,"MS Gothic","Hiragino Kaku Gothic ProN",monospace':'700 19px "JetBrains Mono",Menlo,monospace';
  c.fillStyle=colors[k];c.shadowColor=colors[k==='head'?'accent':k];c.shadowBlur=glow*7*AS;c.fillText(g<NK?KANA[g]:String.fromCharCode(g-NK+33),0,0);c.restore()}})}
function put(c,g,k,x,y,w,h,a){if(a<.02||g<0)return;const W=(AW+2*PAD)*AS,Hh=(AH+2*PAD)*AS,sx=w/AW,sy=h/AH;c.globalAlpha=a>1?1:a;
 c.drawImage(atlas,(g%atlas.per)*W,(AK.indexOf(k)*atlas.lines+Math.floor(g/atlas.per))*Hh,W,Hh,x-PAD*sx,y-PAD*sy,W/AS*sx,Hh/AS*sy)}
const rnd=Math.random,rg=()=>Math.floor(rnd()*NK);
function stream(o){return Object.assign({ch:Array.from({length:160},rg),head:-rnd()*30,v:12,len:.4,b:1,rest:.15},o)}
// One column. text: spells itself downward when decoded (dk runs 0 to 1).
function column(c,s,x,y,rows,w,h,k,dt,dim=1,text='',dk=0){
 const L=Math.max(3,s.len*rows),cyc=s.once?1e9:L*1.25+3;
 if(!dk)s.head+=s.v*dt;
 if(rnd()<dt*(s.v+1)*.7)s.ch[Math.floor(rnd()*rows)]=rg();
 for(let r=0;r<rows;r++){
  if(dk){const i=r-1,on=i>=0&&i<text.length;if(on&&text[i]===' ')continue;if(on){const done=i<dk*(text.length+4);put(c,done?ASC(text[i]):rg(),done?'head':k,x,y+r*h,w,h,1);continue}put(c,s.ch[r],k,x,y+r*h,w,h,.16);continue}
  if(s.still){if(r<L)put(c,s.ch[r],k,x,y+r*h,w,h,(.12+.3*(r/L))*dim);continue}
  if(r===0&&s.sg)continue;
  const d=s.once?s.head-r:(((s.head-r)%cyc)+cyc)%cyc;let a=d<0?0:Math.max(0,1-d/L);a=s.rest+a*.92*s.b;
  put(c,s.ch[r],d>=0&&d<1&&s.b>.45?'head':k,x,y+r*h,w,h,a*dim)}
 c.globalAlpha=1}
function fit(cv){const w=cv.clientWidth,h=cv.clientHeight,d=Math.min(2,devicePixelRatio||1,Math.max(1,Math.sqrt(9e6/(w*h||1))));if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);return[c,w,h]}
