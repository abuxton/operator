// Load sounds, all synthesised here. Nothing is sampled from or copied from the film.
// Each takes (ctx, out, t) so the same code plays live or renders offline for checking.
const SND={
 tone(c,o,t,f,d,v,type='sine',f2=f){const s=c.createOscillator(),g=c.createGain();s.type=type;s.frequency.setValueAtTime(f,t);if(f2!==f)s.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.008,d/4));g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(g).connect(o);s.start(t);s.stop(t+d+.02)},
 noise(c,o,t,d,v,f1,f2,q=1){const n=Math.ceil(c.sampleRate*d),b=c.createBuffer(1,n,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(f1,t);f.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+d*.15);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f).connect(g).connect(o);s.start(t)},
 echo(c,o){const i=c.createGain(),d=c.createDelay(.5),g=c.createGain(),f=c.createBiquadFilter();d.delayTime.value=.13;g.gain.value=.32;f.type='lowpass';f.frequency.value=2600;i.connect(o);i.connect(d);d.connect(f).connect(g).connect(d);g.connect(o);return i},
 // start-up: the line opens, two machines find each other, the line drops into a deep hum
 boot(c,o,t){this.noise(c,o,t,.05,.5,1800,300);this.tone(c,o,t,55,2.1,.22,'triangle');
  for(let i=0;i<7;i++){const f=520+((i*5)%7)*95;this.tone(c,o,t+.2+i*.085,f,.07,.1);this.tone(c,o,t+.2+i*.085,f*1.62,.07,.08)}
  this.tone(c,o,t+.9,1180,.24,.09);this.tone(c,o,t+1.12,2050,.2,.07,'square',1960);this.noise(c,o,t+1.3,.42,.3,1500,2700,3);this.tone(c,o,t+1.34,1420,.34,.05,'sawtooth',980);
  this.noise(c,o,t+1.76,.04,.6,900,200);this.tone(c,o,t+1.78,92,.8,.4,'sine',38)},
 // a screen loads: glassy drops fall for 0.9 s, then lock. Every screen falls to its own note.
 load(c,o,t,n=0){const e=this.echo(c,o),root=196*2**([0,3,5,7,10,12,14][n%7]/12);for(let i=0;i<22;i++){const p=i/22,f=root*8*2**(-p*2.2)*2**([0,3,7,10][i%4]/12);this.tone(c,e,t+p*.85+Math.random()*.03,f,.09,.055*(1-p*.4),i%3?'sine':'triangle',f*.82)}
  this.noise(c,o,t,.95,.16,5200,420,1.2);this.noise(c,o,t+.95,.03,.4,1400,500);this.tone(c,e,t+.96,root,.45,.13,'triangle');this.tone(c,e,t+.96,root*1.5,.4,.07);this.tone(c,o,t+.95,70,.3,.28,'sine',45)},
 // Downpour becomes monitors: one relay clack and tube ping per session as it lands
 settle(c,o,t,n=9){this.tone(c,o,t,60,1.5,.2,'triangle',90);this.noise(c,o,t,1.1,.12,400,2400,1.5);for(let i=0;i<n;i++){const a=t+.5+i*.09;this.noise(c,o,a,.025,.45,2200,600);this.tone(c,o,a,2900+i*60,.16,.022);this.tone(c,o,a,110,.09,.16,'sine',62)}},
 ctx:null,out:null,
 play(k,n){if(!L.sound)return;try{if(!this.ctx){this.ctx=new(window.AudioContext||webkitAudioContext)();const l=this.ctx.createDynamicsCompressor();this.out=this.ctx.createGain();this.out.connect(l).connect(this.ctx.destination)}
  const c=this.ctx;if(c.state!=='running'){if(!navigator.userActivation||navigator.userActivation.isActive)c.resume().catch(()=>{});else return}
  this.vol();if(this.bus)this.bus.gain.setTargetAtTime(0,c.currentTime,.03);this.bus=c.createGain();this.bus.connect(this.out);this[k](c,this.bus,c.currentTime+.03,n)}catch{}},
 stop(){if(this.bus)this.bus.gain.setTargetAtTime(0,this.ctx.currentTime,.04)},
 vol(){if(this.out)this.out.gain.value=(L.volume/100)**1.6*1.1}};
