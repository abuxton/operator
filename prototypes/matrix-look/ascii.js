// ASCII kit: block-letter banners, bars, and small solid models ray-marched into characters.
const F={A:'01110 10001 11111 10001 10001',B:'11110 10001 11110 10001 11110',C:'01111 10000 10000 10000 01111',D:'11110 10001 10001 10001 11110',E:'11111 10000 11110 10000 11111',G:'01111 10000 10011 10001 01111',I:'111 010 010 010 111',K:'10001 10010 11100 10010 10001',L:'10000 10000 10000 10000 11111',N:'10001 11001 10101 10011 10001',O:'01110 10001 10001 10001 01110',P:'11110 10001 11110 10000 10000',R:'11110 10001 11110 10010 10001',S:'01111 10000 01110 00001 11110',T:'11111 00100 00100 00100 00100',U:'10001 10001 10001 10001 01110',V:'10001 10001 01010 01010 00100',Y:'10001 01010 00100 00100 00100'};
function banner(w){const g=[...w].map(c=>F[c].split(' '));const r=[0,1,2,3,4,5].map(y=>g.map(l=>l[y]??'0'.repeat(l[0].length)).join('0'));
 return [0,2,4].map(y=>[...r[y]].map((c,x)=>' ▀▄█'[+c+2*r[y+1][x]]).join('')).join('\n')}
const bar=(v,w)=>{const n=Math.round(Math.max(0,Math.min(1,v||0))*w);return '▮'.repeat(n)+'▯'.repeat(w-n)};
const H=Math.hypot,mx=Math.max,mn=Math.min,ab=Math.abs;
const box=(x,y,z,a,b,c,r=.04)=>{const p=ab(x)-a+r,q=ab(y)-b+r,s=ab(z)-c+r;return H(mx(p,0),mx(q,0),mx(s,0))+mn(mx(p,q,s),0)-r};
const cyl=(d,h,r,t)=>{const p=d-r,q=ab(h)-t;return mn(mx(p,q),0)+H(mx(p,0),mx(q,0))-.03};
const SHAPES={
 phone:(x,y,z)=>{const b=y-.42+.5*x*x,s=H(mx(ab(x)-.75,0),b,z)-.17,e=cyl(H(ab(x)-.8,z),y+.12,.3,.16);const k=mx(.12-ab(s-e),0)/.12;return mn(s,e)-k*k*.03},
 pills:(x,y,z)=>{const X=ab(x)-.45,d=H(X,mx(ab(y)-.42,0),z)-.3;return d+(ab(y)<.03?.05:0)},
 crt:(x,y,z)=>{const b=mx(box(x,y-.1,z,.85,.65,.45,.12),-box(x,y-.1,z+.5,.68,.48,.16,.08));return mn(b,box(x,y+.68,z,.4,.12,.3))},
 coin:(x,y,z)=>mx(mn(cyl(H(x,y),z,.85,.1),mx(cyl(H(x,y),z,.85,.16),.7-H(x,y))),-box(x,y,z,.24,.24,1)),
 pulse:(x,y,z)=>(H(x,y,z)-.72-.13*Math.sin(7*x+SH.t*2)*Math.sin(7*y)*Math.sin(7*z))*.6,
 disk:(x,y,z)=>mx(mn(box(x,y,z,.8,.8,.07),box(x+.05,y-.52,z,.42,.27,.12,.02),box(x,y+.32,z,.6,.4,.1,.02)),-box(x-.15,y-.52,z,.1,.18,1,.01)),
 plug:(x,y,z)=>mn(cyl(H(x,z),y+.1,.5,.34),cyl(H(x,z),y+.62,.22,.22),box(ab(x)-.22,y-.6,z,.07,.34,.14,.02)),
 dial:(x,y,z)=>mx(cyl(H(x,y)+.035*Math.cos(18*Math.atan2(y,x)),z,.8,.24),-box(x,y-.5,z+.28,.06,.26,.16,.01))};
const SH={t:0,draw(el){const f=SHAPES[el.dataset.shape],C=+el.dataset.c||34,R=+el.dataset.r||16,t=SH.t;
 const a=Math.sin(t*.7)*.75+.25,b=.3+.15*Math.sin(t*.5),ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 const q=(x,y,z)=>{const Y=y*cb-z*sb,Z=y*sb+z*cb;return f(x*ca+Z*sa,Y,-x*sa+Z*ca)};
 const S=2.05/mn(C*.6,R*1.02);let o='';
 for(let j=0;j<R;j++){for(let i=0;i<C;i++){const x=(i-C/2+.5)*.6*S,y=-(j-R/2+.5)*1.02*S;let z=-1.6,d=1,n=0;while(n++<28&&z<1.6&&(d=q(x,y,z))>.012)z+=d*.9;
  if(d>.03||z>=1.6){o+=' ';continue}const e=.02,nx=q(x+e,y,z)-d,ny=q(x,y+e,z)-d,nz=q(x,y,z+e)-d,l=(-.45*nx+.6*ny-.66*nz)/(H(nx,ny,nz)||1);
  o+='.,:-=+*oxX#%@'[mx(0,mn(12,Math.floor((l*.85+.2)*12)))]}o+='\n'}el.textContent=o}};
const shape=(s,c=34,r=16)=>`<pre class="shape" data-shape="${s}" data-c="${c}" data-r="${r}" aria-hidden="true"></pre>`;
