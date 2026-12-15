// Modeless panel. Closing hides the launcher as well, without changing the engine.
export function floating(root,settings,prefs,persist,signal,refresh){
 const ball=document.createElement('button')
 ball.id='spatial-director-ball'
 ball.type='button'
 ball.title='打开空间导演 · 拖动可移位'
 ball.setAttribute('aria-label','打开空间导演')
 ball.innerHTML='<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="16" cy="6" r="3"/><path d="M6 10l10 3 10-3M16 10v9l-6 9m6-9 6 9"/><ellipse cx="16" cy="23" rx="14" ry="5" opacity=".55"/></svg>'
 document.body.append(ball)
 const opts={signal},q=s=>root.querySelector(s)
 const open=settings.querySelector('#spatial-director-open')
 const toggle=settings.querySelector('[data-power]')
 const showBall=settings.querySelector('[data-ball]')
 const fit=(n,max)=>Math.max(0,Math.min(max,n))
 function place(el,x,y){
   el.style.left=fit(x,innerWidth-el.offsetWidth)+'px'
   el.style.top=fit(y,innerHeight-el.offsetHeight)+'px'
 }
 function layout(){
   const width=Math.min(innerWidth-12,Math.max(320,Number(prefs.width)||970))
   const height=Math.min(innerHeight-12,Math.max(300,Number(prefs.height)||740))
   root.style.width=width+'px';root.style.height=height+'px'
   place(root,prefs.x??(innerWidth-width)/2,prefs.y??(innerHeight-height)/2)
   place(ball,prefs.bx??innerWidth-68,prefs.by??innerHeight*.67)
 }
 function sync(){
   toggle.checked=prefs.active;showBall.checked=prefs.ball
   open.disabled=!prefs.active
   if(!prefs.active)root.hidden=true
   ball.hidden=!prefs.active||!prefs.ball||!root.hidden
   layout()
 }
 function show(){
   if(!prefs.active)return
   root.hidden=false;sync();refresh()
 }
 function hide(keep){
   root.hidden=true;prefs.ball=keep;sync();persist()
 }
 function drag(handle,el){
   let start=null,moved=false
   handle.addEventListener('pointerdown',e=>{
     if(e.button!==0||e.target.closest('button')&&handle!==ball)return
     const r=el.getBoundingClientRect()
     start={x:e.clientX,y:e.clientY,left:r.left,top:r.top,id:e.pointerId}
     moved=false;handle.setPointerCapture(e.pointerId)
   },opts)
   handle.addEventListener('pointermove',e=>{
     if(!start||start.id!==e.pointerId)return
     const dx=e.clientX-start.x,dy=e.clientY-start.y
     if(!moved&&Math.hypot(dx,dy)<5)return
     moved=true;place(el,start.left+dx,start.top+dy)
   },opts)
   handle.addEventListener('lostpointercapture',()=>{
     if(start&&moved){
       if(el===ball){prefs.bx=el.offsetLeft;prefs.by=el.offsetTop}
       else {prefs.x=el.offsetLeft;prefs.y=el.offsetTop}
       persist()
     }
     start=null
   },opts)
   if(handle===ball)ball.onclick=e=>{if(!moved||!e.detail)show();moved=false}
 }
 function resize(factor){
   if(factor){
     prefs.width=Math.round(root.offsetWidth*factor);prefs.height=Math.round(root.offsetHeight*factor)
     prefs.x=root.offsetLeft+(root.offsetWidth-prefs.width)/2
     prefs.y=root.offsetTop+(root.offsetHeight-prefs.height)/2
   }else for(const k of ['x','y','width','height'])delete prefs[k]
   layout();persist()
 }
 open.onclick=show
 showBall.onchange=()=>{prefs.ball=showBall.checked;sync();persist()}
 toggle.onchange=()=>{prefs.active=toggle.checked;if(prefs.active)prefs.ball=true;sync();persist();refresh()}
 q('[data-min]').onclick=()=>hide(true)
 q('[data-close]').onclick=()=>hide(false)
 q('[data-minus]').onclick=()=>resize(.85)
 q('[data-plus]').onclick=()=>resize(1.18)
 q('[data-fit]').onclick=()=>resize(0)
 root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();hide(true)}},opts)
 drag(q('header'),root);drag(ball,ball)
 window.addEventListener('resize',layout,opts)
 signal.addEventListener('abort',()=>ball.remove())
 sync()
}
