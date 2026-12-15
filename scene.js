export const poses=['站立','坐姿','蹲下','单膝跪','躺卧','俯身']
export const props={
 沙发:[0,-1.4,2.3,.4,.85],单人椅:[0,1.4,.78,.4,.76],
 茶几:[0,0,1.6,.42,.8],桌子:[0,0,1.8,.74,.9],落地窗:[0,-3,4,2.4,.06],床:[2.3,0,1.55,.48,2.2]
}
export const safe=s=>typeof s==='string' && /^[\p{L}\d_· -]{1,24}$/u.test(s) && !!s.trim()
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const anchors={沙发:[0,-1.4,0],单人椅:[0,1.4,180],椅子:[0,1.4,180],落地窗:[0,-2.45,0],床:[2.3,0,-90],门口:[-3,1,90]}
const fixedPlace=p=>Object.hasOwn(anchors,p)||['沙发前','单人椅前','椅子前'].includes(p)
const actions=/^(?:正|也|仍|又|慢慢|轻轻|刚刚|从|在|把|将|向|朝|站|走|坐|躺|蹲|跪|靠|抱|转|抬|低|看|俯|伸|接|放|退|移|递|来|离开|面向|背对|双手|推开|起身)/
// Only infer names attached to an observable action. Never split ordinary words at 将/把/从.
const actionStart=/^(?:正在|正|又|也|仍然|已经|缓缓|慢慢|轻轻|突然|悄悄)?(?:站在|站起|站立|坐在|坐下|坐到|躺在|蹲在|蹲下|跪在|单膝跪|举起|伸出|抬起|拿起|走到|走向|靠在|面向|抱着|起身|接过|推开|俯身|来到|离开|低头|抬头|转身|背对|看向|从.{1,12}(?:走出|走到|起身|站起))/
const nonPerson=/(?:app|系统|旁白|助手|模拟器|世界书|剧本|游戏|群聊|场景|故事|通知|界面|设定|提示|narrator|system)$/i
const invalidStart=/^(?:不|无需|没|无须|别再|请勿|何必|可以|应该|需要|必须|我|你|他|她|它|这|那|而|有|一|哪|特意|手里|手中|双手|左手|右手|身后|身旁|面前|此时|此刻|随后|然后|接着|终于|文件|身体|缓缓|轻轻|慢慢|突然|悄悄|两人|对方|众人|少女|少年|女孩|男孩|女人|男人|自己|原本|只见|下意识|声音|房间|门口|窗外|阳光|月光|空气|沙发|桌子|茶几|不禁|短跑|再次|顺势|依旧|已经|仍然|仿佛|似乎|默默|静静|小心|立刻|直接|不由|低声|说完|说着|连忙|赶紧|转而|随即|突然间)/
export function plausible(n){
 return safe(n)&&!nonPerson.test(n)&&!actions.test(n)&&!invalidStart.test(n)&&
   !/[的地得着了里上下来把将正也又还在从向]$/.test(n)&&
   (/^[\u3400-\u9fff]{2,3}$/.test(n)||/^(欧阳|司马|诸葛|上官|慕容|南宫|东方|西门|公孙|夏侯)[\u3400-\u9fff]{2}$/.test(n)||/^[A-Z][a-z]{1,17}$/.test(n))
}
function inferName(line){
 if(actionStart.test(line)||/^(?:仰头|扭头|回头|侧身|垂眸|抬眼|微笑|笑着|点头|摇头|皱眉|单膝|俯下身)/.test(line))return
 for(let i=2;i<=Math.min(18,line.length-2);i++){
   if(actionStart.test(line.slice(i))&&plausible(line.slice(0,i)))return line.slice(0,i)
 }
}
function resolveName(s,name){
 return s.names.has(name)?s.names.get(name):name
}
export function actor(name,i){
 return {name,x:[-1,1,0,-2,2][i%5],z:Math.floor(i/5)*1.2+.8,yaw:0,pose:'站立',head:0,left:0,right:0,hands:'',held:'',place:'',source:'推测'}
}
function face(a,b){
 if(b && b!==a)a.yaw=Math.round(Math.atan2(b.x-a.x,b.z-a.z)*180/Math.PI)
}
function locate(a,place,x,z,yaw){
 Object.assign(a,{place,x,z,yaw,source:'文本定位'})
}
function parse(s,m,user,other){
 const author=m.is_user?user:(safe(m.name)?m.name:other)
 const speaker=n=>safe(n)&&!nonPerson.test(n)&&n!=='角色'
 const get=name=>{
   name=resolveName(s,name)
   if(!safe(name))return
   if(!s.roster.has(name)){
     if(!s.strict && speaker(name) && !invalidStart.test(name))s.candidates.add(name)
     return
   }
   let a=s.people.find(p=>p.name===name)
   if(!a && s.people.length<16){a=actor(name,s.people.length); s.people.push(a)}
   return a
 }
 let a,previous
 const body=String(m.mes||'').slice(-6000).replace(/<think>[\s\S]*?<\/think>|<[^>]*>|[*_]/gi,'')
 for(let line of body.split(/[，。！？；、\n,!?;]/)){
   line=line.trim().replace(/^[“「\s]+/,'')
   if(!line || /^(?:如果|假如|要是|想象|假设)/.test(line))continue
   const names=[user,...[other,author].filter(speaker),...s.roster,...s.names.keys(),...s.people.map(p=>p.name)].filter(safe).sort((a,b)=>b.length-a.length)
   let name=names.find(n=>line.startsWith(n))
   if(!name && /^我(?!们)/.test(line))name=user
   if(!name && /^你(?!们)/.test(line))name=m.is_user?(speaker(other)?other:null):user
   if(!name && /^[他她](?!们)/.test(line))name=a?.name||s.people.filter(p=>p.name!==user).at(-1)?.name||(speaker(other)?other:null)
   if(!name)name=inferName(line)
   if(/^(?:不用|无需|无须|不必|没有|不曾|不能|别再|请勿)/.test(line))continue
   if(name && resolveName(s,name)===''){a=null;continue}
   if(name){
     if(a && name!==a.name)previous=a
     a=get(name)
     line=line.slice(line.startsWith(name)?name.length:1)
   }
   if(!name && !a && speaker(author) && actionStart.test(line))a=get(author)
   if(!a || /^(?:不用|不必|无需|不能|没有|并未|不曾|准备|打算|想要|试图|如果|还没)/.test(line))continue
   if(/离开(?:了)?(?:房间|客厅|现场)|走出(?:了)?房间/.test(line)){
     s.people=s.people.filter(p=>p!==a); a=null;continue
   }
   for(const k of Object.keys(props))if(line.includes(k))s.items.add(k)
   if(line.includes('椅子'))s.items.add('单人椅')
   if(/站(?:了)?起|站在|起身|走到|绕过|来到|站立|走向/.test(line)){
     a.pose='站立';a.head=0
     if(/起身|站(?:了)?起/.test(line)&&['沙发','单人椅','椅子'].includes(a.place)){
       a.z+=a.z<0?.64:-.64;a.place+='前'
     }
   }
   if(/坐在|坐下|坐到|坐着/.test(line))a.pose='坐姿'
   if(/躺/.test(line))a.pose='躺卧'
   if(/跪/.test(line))a.pose='单膝跪'
   if(/蹲/.test(line))a.pose='蹲下'
   if(/俯身|弯腰/.test(line))a.pose='俯身'
   if(/低头/.test(line))a.head=32
   if(/抬头|仰头/.test(line))a.head=-32
   if(/转身/.test(line))a.yaw=(a.yaw+360)%360-180
   if(!/站(?:了)?起|起身|放到|放在|拿起|离开/.test(line)){
     const key=Object.keys(anchors).find(k=>line.includes(k))
     if(key && /坐|站|躺|走到|靠在|来到|蹲|跪/.test(line)){
       locate(a,key,...anchors[key])
       if(key==='沙发' && a.pose==='坐姿' && s.people.some(b=>b!==a && b.place==='沙发'))a.x=s.people.some(b=>b.x>.5&&b.place==='沙发')?-.72:.72
       if(a.pose==='站立' && key==='沙发')locate(a,'沙发前',0,-.76,0)
     }
   }
   let target=s.people.find(b=>b!==a && (line.includes(b.name)||[...s.names].some(([alias,n])=>n===b.name&&line.includes(alias))))
   if(!target && /我(?:的)?(?:身|面|左|右|旁)/.test(line))target=get(user)
   if(!target && /[他她](?:的)?(?:身|面|左|右|旁)/.test(line))target=previous||s.people.find(b=>b!==a&&b.name!==user)
   if(target && target!==a){
     const rel=line.match(/身后|身前|面前|旁边|左侧|右侧|身旁|身边|对面/)?.[0]
     if(rel && /走到|来到|站在|跪在|坐在|蹲在|移到|靠在/.test(line)){
       const r=target.yaw*Math.PI/180
       const f=rel==='身后'?-1:rel==='对面'?2.5:/身前|面前/.test(rel)?.72:0
       const d=f?0:rel==='右侧'?-.68:.68
       locate(a,target.name+rel,target.x+Math.sin(r)*f+Math.cos(r)*d,target.z+Math.cos(r)*f-Math.sin(r)*d,a.yaw)
       face(a,target)
     }
     if(!m.is_user && /递向|递给/.test(line) && a.pose==='站立' && Math.hypot(a.x-target.x,a.z-target.z)>1.5){
       locate(a,target.name+'身旁',target.x+1,target.z+.3,a.yaw); a.source='推测';face(a,target)
     }
     if(/看向|面向|面对|背对/.test(line)){face(a,target);if(line.includes('背对'))a.yaw=(a.yaw+360)%360-180}
   }
   const obj=line.match(/文件|靠枕|抱枕|杯子|水杯|手机|书本|信封|钥匙|雨伞|背包|纸条|花束|茶杯/)?.[0]
   if(/放下|放到|放在|松开|丢下/.test(line))a.held=''
   else if(obj && /抱|拿|翻看|手中|捧|握|持|接过|接住/.test(line)){
     if(/接过|接住/.test(line))for(const b of s.people)if(b.held===obj)b.held=''
     a.held=obj; a.hands=line.match(/双手|左手|右手/)?.[0]||''
   }
   if(/举起|抬起|伸出/.test(line)){
     const angle=line.includes('伸出')?90:145
     if(/左手|双手/.test(line))a.left=angle
     if(/右手|双手/.test(line))a.right=angle
   }
   if(/放下双手|垂下双手/.test(line))a.left=a.right=0
 }
}
// Hash the active branch incrementally, including alternate replies.
export function replay(chat,user='玩家',other='角色',edits={},strict=false){
 const names=new Map(Object.entries(edits?.names||{}).filter(([a,b])=>safe(a)&&(safe(b)||b==='')))
 const roster=new Set([safe(user)?user:'玩家',...names.values()].filter(safe))
 const s={people:[],items:new Set(),key:'',names,strict,roster,candidates:new Set()}
 let h=2166136261
 for(const m of chat){
   if(m.is_system)continue
   const id=JSON.stringify([m.name,m.is_user,m.swipe_id??0,m.mes])
   for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619)
   s.key='s'+(h>>>0).toString(36)
   parse(s,m,safe(user)?user:'玩家',safe(other)?other:'角色')
   const saved=edits?.[s.key]
   if(Array.isArray(saved)){
     const current=new Set(s.people.map(p=>p.name))
     const restored=new Map()
     for(const p of saved){
       const name=resolveName(s,p?.name)
       if(!roster.has(name)){
         if(!strict&&plausible(name))s.candidates.add(name)
         continue
       }
       if(!safe(name)||!poses.includes(p.pose)||![p.x,p.z,p.yaw,p.left,p.right,p.head].every(Number.isFinite))continue
       if(!current.has(name)&&p.source!=='手动'&&!names.has(p.name))continue
       restored.set(name,{...p,name})
     }
     // A previously unconfirmed actor can enter after an old snapshot was made.
     for(const p of s.people)if(!restored.has(p.name)&&!saved.some(q=>resolveName(s,q?.name)===p.name)&&!edits?.removed?.[s.key]?.includes?.(p.name))restored.set(p.name,p)
     s.people=[...restored.values()].slice(0,16)
   }
 }
 return s
}
function blocks(a,b,k){
 const [x,z,w,,d]=props[k]
 let lo=0,hi=1
 for(const [start,end,c,r] of [[a.x,b.x,x,w/2],[a.z,b.z,z,d/2]]){
   if(start===end){if(Math.abs(start-c)>r)return false;continue}
   const t=(c-r-start)/(end-start),u=(c+r-start)/(end-start)
   lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u))
 }
 return lo<hi
}
export function describe(s){
 if(!s.people.length)return ''
 const lines=['【空间参考 · 当前动作起点】位置和距离为估计，以明确剧情为准。']
 for(const a of s.people){
   const details=[a.source==='推测'?'推测'+a.pose:a.pose,fixedPlace(a.place)?a.place:'',a.head>15?'低头':a.head< -15?'仰头':'',safe(a.held)?(['左手','右手','双手'].includes(a.hands)?a.hands:'')+'持有'+a.held:'']
   for(const [key,label] of [['left','左手'],['right','右手']])if(a[key]>45)details.push(label+(a[key]>115?'举起':'前伸'))
   lines.push(a.name+'：'+details.filter(safe).join('，')+'。')
 }
 const pairs=[]
 for(const [i,a] of s.people.entries())for(const b of s.people.slice(i+1)){
   const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)
   const view=(p,sign)=>sign*(Math.sin(p.yaw*Math.PI/180)*dx+Math.cos(p.yaw*Math.PI/180)*dz)
   const table=['茶几','桌子'].find(k=>s.items.has(k)&&blocks(a,b,k))
   const facing=[]
   if(d<.12)facing.push('站位可能重叠，待确认')
   else if(view(a,1)>d*.7&&view(b,-1)>d*.7){
     facing.push('相向')
     if(b.place===a.name+'面前')facing.push(b.name+'在'+a.name+'面前')
     if(a.place===b.name+'面前')facing.push(a.name+'在'+b.name+'面前')
   }
   else for(const [p,q,dir] of [[a,b,1],[b,a,-1]]){
     const front=view(p,dir)/d
     const side=dir*(Math.cos(p.yaw*Math.PI/180)*dx-Math.sin(p.yaw*Math.PI/180)*dz)
     const where=front<-.7?'身后':front>.7?'面前':side>0?'左侧':'右侧'
     facing.push(q.name+'在'+p.name+where)
   }
   pairs.push([d,[a.name+'与'+b.name+'约隔'+d.toFixed(1)+'米',...facing,table?'中间有'+table:'',d>1.5?'直接接触前需靠近':''].filter(Boolean).join('，')+'。'])
 }
 lines.push(...pairs.sort((a,b)=>a[0]-b[0]).slice(0,10).map(p=>p[1]))
 lines.push('延续尚未改变的姿态和持物。按需要描写转身、靠近、绕行或腾手。允许合理移动，不替玩家决定行动，不复述参数。')
 return lines.join('\n')
}
