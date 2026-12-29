import {almatyDate} from './tariffs.js';

export const winterDates = (now=new Date())=>{
 const day=almatyDate(now);
 return {snow:day>='2026-12-30'&&day<='2027-02-28',greeting:day>='2026-12-30'&&day<='2027-01-14'};
};
export const greeting='Команда NODEFORA поздравляет вас с Новым 2027 годом!';
export function winterHeader(header, now=new Date()){
 const season=winterDates(now);
 if(!season.snow)return header;
 return `<div class="winter-shell">${header}<canvas class="winter-snow" aria-hidden="true"></canvas>${season.greeting?`<div class="winter-greeting"><p class="winter-message"><span>Команда NODEFORA поздравляет вас</span><strong>с Новым 2027 годом!</strong></p><canvas class="winter-letter-canvas" aria-hidden="true"></canvas></div>`:''}</div>`;
}
let cleanup=()=>{},hasAnimated=false;
const rand=(a,b)=>a+Math.random()*(b-a);
function flake(ctx,x,y,r,opacity=1){
 ctx.globalAlpha=opacity;
 ctx.beginPath();
 for(let i=0;i<3;i++){
  const angle=Math.PI*i/3,dx=Math.cos(angle)*r,dy=Math.sin(angle)*r;
  ctx.moveTo(x-dx,y-dy);ctx.lineTo(x+dx,y+dy);
 }
 ctx.stroke();
}
// Called on SPA renders. Dispose animation and observer before creating a new scene.
export function mountWinter(){
 cleanup();
 const shell=document.querySelector('.winter-shell');
 if(!shell)return;
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 if(motion.matches)return;
 const snow=shell.querySelector('.winter-snow'),banner=shell.querySelector('.winter-greeting'),letters=shell.querySelector('.winter-letter-canvas');
 const snowCtx=snow?.getContext('2d'),letterCtx=letters?.getContext('2d');
 if(!snowCtx)return;
 let width=0,height=0, flakes=[],letterFrame=0,snowFrame=0,disposed=false,last=0;
 let resizeObserver;
 function setupCanvas(canvas,ctx,w,h){
  const dpr=Math.min(window.devicePixelRatio||1,1.75);
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function paintLetters(animate){
  if(!banner||!letters||!letterCtx)return;
  cancelAnimationFrame(letterFrame);
  const bounds=banner.getBoundingClientRect(),w=bounds.width,h=bounds.height;
  if(w<80||h<20)return;
  setupCanvas(letters,letterCtx,w,h);
  const buffer=document.createElement('canvas');buffer.width=Math.max(1,Math.floor(w));buffer.height=Math.max(1,Math.floor(h));
  const bc=buffer.getContext('2d');if(!bc)return;
  const rows=w<530?['Команда NODEFORA','поздравляет вас','с Новым 2027 годом!']:['Команда NODEFORA поздравляет вас','с Новым 2027 годом!'];
  let size=w<530?19:26;
  bc.font='800 '+size+'px system-ui,sans-serif';
  while(Math.max(...rows.map(t=>bc.measureText(t).width))>w-26&&size>12){size--;bc.font='800 '+size+'px system-ui,sans-serif'}
  const gap=size+7;
  bc.textAlign='center';bc.textBaseline='middle';bc.fillStyle='#fff';
  rows.forEach((line,i)=>bc.fillText(line,w/2,h/2+(i-(rows.length-1)/2)*gap));
  const bytes=bc.getImageData(0,0,buffer.width,buffer.height).data;
  const points=[],step=w<530?2.5:3;
  for(let y=1;y<buffer.height;y+=step){for(let x=1;x<buffer.width;x+=step){
   const n=(Math.floor(y)*buffer.width+Math.floor(x))*4+3;
   if(bytes[n]>115)points.push({x,y,sx:x+rand(-110,110),sy:rand(-h,h*1.5),r:rand(.85,1.6),a:rand(.72,1)});
  }}
  if(!points.length)return;
  const start=performance.now(),duration=animate?1650:0;
  banner.classList.add('winter-particles');
  function draw(now){
   if(disposed)return;
   const t=duration?Math.min(1,(now-start)/duration):1,e=1-Math.pow(1-t,3);
   letterCtx.clearRect(0,0,w,h);letterCtx.strokeStyle='#f4fcff';letterCtx.lineWidth=.8;
   points.forEach(p=>flake(letterCtx,p.sx+(p.x-p.sx)*e,p.sy+(p.y-p.sy)*e,p.r,p.a));
   letterCtx.globalAlpha=1;
   if(t<1)letterFrame=requestAnimationFrame(draw);else hasAnimated=true;
  }
  draw(start);
 }
 function resize(){
  if(disposed)return;
  const b=shell.getBoundingClientRect();if(Math.abs(b.width-width)<.5&&Math.abs(b.height-height)<.5)return;width=b.width;height=b.height;
  if(width<1||height<1)return;
  setupCanvas(snow,snowCtx,width,height);
  const count=Math.max(22,Math.min(85,Math.round(width/19)));
  flakes=Array.from({length:count},()=>({x:rand(0,width),y:rand(0,height),r:rand(1.5,3.2),v:rand(14,42),d:rand(-11,11),a:rand(.25,.78),phase:rand(0,6)}));
  paintLetters(!hasAnimated);
 }
 function fall(now){
  if(disposed)return;
  const dt=last?Math.min(.045,(now-last)/1000):0;last=now;
  snowCtx.clearRect(0,0,width,height);snowCtx.strokeStyle='#e8faff';snowCtx.lineWidth=1;
  if(!document.hidden){
   for(const f of flakes){
    f.y+=f.v*dt;f.x+=(f.d+Math.sin(now/1750+f.phase)*8)*dt;
    if(f.y>height+6){f.y=-6;f.x=rand(0,width)}
    if(f.x>width+6)f.x=-6;if(f.x<-6)f.x=width+6;
    flake(snowCtx,f.x,f.y,f.r,f.a);
   }
  }
  snowCtx.globalAlpha=1;snowFrame=requestAnimationFrame(fall);
 }
 resize();snowFrame=requestAnimationFrame(fall);
 if(typeof ResizeObserver!=='undefined'){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(shell)}
 else window.addEventListener('resize',resize);
 const handleMotion=()=>mountWinter();
 motion.addEventListener?.('change',handleMotion);
 cleanup=()=>{disposed=true;cancelAnimationFrame(snowFrame);cancelAnimationFrame(letterFrame);resizeObserver?.disconnect();window.removeEventListener('resize',resize);motion.removeEventListener?.('change',handleMotion)};
}
