import {furniture,clamp} from './scene.js'
export const colors=['#61e3ce','#ffbc75','#96b6ff','#f199b7','#cfacff','#e5e880']
const rad=Math.PI/180
// Local coordinates: vertical Y, forward +Z. Rotate around the pelvis.
export function skeleton(a){
 const sitting=a.pose==='坐姿',low=a.pose==='蹲下',kneel=a.pose==='单膝跪',flat=a.pose==='躺卧'
 const height=flat?(a.place==='床'?.61:.15):sitting?.5:low?.36:kneel?.48:.94
 const lean=a.pose==='俯身'?.7:low?.28:0
 const yaw=a.yaw*rad, c=Math.cos(yaw),s=Math.sin(yaw)
 function world([x,y,z]){
   if(flat)[y,z]=[z,-y]
   return [a.x+c*x+s*z,height+y,a.z-s*x+c*z]
 }
 const lines=[]
 const link=(p,q)=>lines.push([world(p),world(q)])
 const hip=[0,0,0],neck=[0,.52*Math.cos(lean),.52*Math.sin(lean)]
 const head=[0,neck[1]+.203*Math.cos(lean+a.head*rad),neck[2]+.203*Math.sin(lean+a.head*rad)]
 link(hip,neck);link(neck,head)
 for(const side of [-1,1]){
   const shoulder=[side*.215,neck[1]-.052,neck[2]]
   const angle=a[side===1?'left':'right']*rad
   const elbow=[side*.26,shoulder[1]-.31*Math.cos(angle),shoulder[2]+.31*Math.sin(angle)]
   let hand=[side*.247,elbow[1]-.294*Math.cos(angle+.17),elbow[2]+.294*Math.sin(angle+.17)]
   if(a.held && !angle && a.hands!==(side===1?'右手':'左手')){
     elbow[1]=shoulder[1]-.245;elbow[2]=shoulder[2]+.15
     hand=[side*.115,shoulder[1]-.147,shoulder[2]+.39]
   }
   link(neck,shoulder);link(shoulder,elbow);link(elbow,hand)
   const x=side*.137,leg=[x,0,0]
   let knee=[x,-.46,.048],foot=[x,-.89,0]
   if(sitting||low||kneel){
     knee=[x,low?.13:0,.425];foot=[x,.05-height,low?.06:.44]
     if(kneel&&side===1){knee=[x,-.428,0];foot=[x,-.428,-.43]}
   }
   link(hip,leg);link(leg,knee);link(knee,foot);link(foot,[x,foot[1]-.02,foot[2]+.16])
 }
 return {lines,head:world(head),nose:world([0,head[1]-.16*Math.sin(lean+a.head*rad),head[2]+.16*Math.cos(lean+a.head*rad)])}
}
export function stage(canvas,get,choose,change,signal){
 const g=canvas.getContext('2d'), opts={signal}
 let az=-.76,el=.48,zoom=1,scale=1,h,w,targets=[],drag
 function project([x,y,z]){
   const depth=Math.sin(az)*x+Math.cos(az)*z
   return [w/2+scale*(x*Math.cos(az)-z*Math.sin(az)),h*.54+scale*(Math.sin(el)*depth-Math.cos(el)*(y-.53)),depth*Math.cos(el)+y*Math.sin(el)]
 }
 function draw(){
   w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return
   const ratio=Math.min(devicePixelRatio,2)
   canvas.width=w*ratio;canvas.height=h*ratio;g.scale(ratio,ratio)
   const {scene,index}=get(),queue=[],tags=[]
   const objects=furniture(scene)
   scale=Math.min(w/7.8,h/5.6)
   if(objects.length){
     for(const [,[x,z,b,t,d]] of objects){
       const [u]=project([x,t,z])
       const span=Math.abs(u-w/2)/scale+Math.hypot(b,d)/2
       scale=Math.min(scale,w*.48/span)
     }
   }
   scale*=zoom
   g.lineCap='round';g.lineJoin='round'
   function line(p,q,color,width=1){
     g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.strokeStyle=color;g.lineWidth=width;g.stroke()
   }
   function dot(p,r,color){
     g.fillStyle=color;g.beginPath();g.arc(p[0],p[1],r,0,Math.PI*2);g.fill()
   }
   for(let i=-12;i<=12;i++){
     const col=i%2?'#1c2c3c':'#293c50'
     line(project([i/2,0,-6]),project([i/2,0,6]),col)
     line(project([-6,0,i/2]),project([6,0,i/2]),col)
   }
   targets=[]
   function box(x,y,z,b,t,d){
     const points=[]
     for(let i=0;i<8;i++)points.push(project([x+(i&1?1:-1)*b/2,y+(i&2?t:0),z+(i&4?1:-1)*d/2]))
     for(const ids of [[0,1,5,4],[2,3,7,6],[0,1,3,2],[4,5,7,6],[0,4,6,2],[1,5,7,3]]){
       const ps=ids.map(i=>points[i])
       queue.push([ps.reduce((sum,p)=>sum+p[2],0)/4,()=>{
         g.beginPath();for(const p of ps)g.lineTo(p[0],p[1])
         g.closePath();g.fillStyle='#52719430';g.fill();g.strokeStyle='#7190aa70';g.lineWidth=1;g.stroke()
       }])
     }
   }
   for(const [k,[x,z,b,t,d]] of objects){
     if(k==='课桌'){
       box(x,0,z+.66,.45,.44,.42)
       box(x,.44,z+.87,.45,.42,.05)
       box(x,t-.07,z,b,.07,d)
       for(const side of [-1,1])box(x+side*(b/2-.06),0,z,.06,t-.07,d*.8)
       continue
     }
     if(k==='挂钟'){
       const p=project([x,1.8,z])
       queue.push([p[2],()=>{
         dot(p,b*scale/2,'#819eb9');dot(p,b*scale*.42,'#19293c')
         line(p,project([x,1.94,z]),'#deecfa',1.6);line(p,project([x+.1,1.8,z]),'#deecfa',1.6)
       }])
       continue
     }
     box(x,k==='黑板'?.88:0,z,b,t,d)
     if(k==='沙发'||k==='单人椅')box(x,t,z+Math.sign(z)*d*.44,b,.48,.12)
   }
   scene.people.forEach((a,i)=>{
     const {lines,head,nose}=skeleton(a),color=colors[i%colors.length],p=project(head),foot=project([a.x,0,a.z])
     g.beginPath();g.ellipse(foot[0],foot[1],scale*.38,scale*.38*Math.sin(el),0,0,Math.PI*2)
     g.fillStyle=color+'23';g.fill();if(index===i){g.strokeStyle=color;g.lineWidth=2;g.stroke()}
     line(foot,project([a.x+.56*Math.sin(a.yaw*rad),0,a.z+.56*Math.cos(a.yaw*rad)]),color,2)
     for(const [u,v] of lines){
       const r=project(u),t=project(v)
       targets.push({p:t,i})
       queue.push([(r[2]+t[2])/2,()=>{
         line(r,t,'#07121f',7);line(r,t,color,i===index?4.5:3.5);dot(t,3.3,color)
       }])
     }
     targets.push({p,i},{p:foot,i})
     queue.push([p[2]+.05,()=>{dot(p,.13*scale,color);line(p,project(nose),'#203145',3);dot(project(nose),2.6,'white')}])
     const label=a.name+(a.held?' · '+a.held:'')
     tags.push({x:p[0],y:Math.min(...lines.flat().map(q=>project(q)[1]),p[1])-scale*.17-15,label,color,i})
   })
   queue.sort((a,b)=>a[0]-b[0]).forEach(v=>v[1]())
   g.font='bold 12px system-ui';g.textAlign='center'
   const placed=[]
   for(const t of tags){
     const size=g.measureText(t.label).width+18
     t.x=clamp(t.x,size/2+2,w-size/2-2)
     let y=t.y
     while(placed.some(b=>Math.abs(b.x-t.x)<(b.size+size)/2&&Math.abs(b.y-y)<25))y-=26
     if(y<12){
       y=12
       while(placed.some(b=>Math.abs(b.x-t.x)<(b.size+size)/2&&Math.abs(b.y-y)<25))y+=26
     }
     if(Math.abs(t.y-y)>12)line([t.x,y],[t.x,t.y+8],t.color+'aa')
     placed.push({...t,y,size});targets.push({p:[t.x,y],i:t.i})
     g.fillStyle='#101c2a';g.fillRect(t.x-size/2,y-11,size,22)
     g.fillStyle=t.color;g.fillText(t.label,t.x,y+4)
   }
   g.textAlign='left';g.fillStyle='#9fb1c5';g.fillText('1 m',22,h-30);line([22,h-20],[22+scale,h-20],'#9fb1c5',2)
 }
 canvas.addEventListener('pointerdown',e=>{
   const hit=targets.map(t=>({...t,d:Math.hypot(t.p[0]-e.offsetX,t.p[1]-e.offsetY)})).sort((a,b)=>a.d-b.d)[0]
   const i=hit?.d<19?hit.i:-1
   if(i>=0)choose(i)
   drag={i,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)
 },opts)
 canvas.addEventListener('pointermove',e=>{
   if(!drag)return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   drag.x=e.clientX;drag.y=e.clientY
   if(drag.i<0){az+=dx*.009;el=clamp(el+dy*.006,.12,1.56);draw()}
   else{
     const a=get().scene.people[drag.i];if(!a)return
     const depth=dy/Math.sin(el)
     change({x:clamp(a.x+(dx*Math.cos(az)+depth*Math.sin(az))/scale,-5,5),z:clamp(a.z+(-dx*Math.sin(az)+depth*Math.cos(az))/scale,-5,5),place:''})
   }
 },opts)
 canvas.addEventListener('lostpointercapture',()=>drag=null,opts)
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.45,2.4);draw()},{signal,passive:false})
 const observer=new ResizeObserver(draw);observer.observe(canvas)
 signal.addEventListener('abort',()=>observer.disconnect())
 return {draw,view(top){az=top?0:-.76;el=top?1.56:.48;zoom=1;draw()}}
}
