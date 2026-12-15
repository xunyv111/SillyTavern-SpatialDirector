import {describe,replay,poses,actor,safe} from './scene.js'
import {stage,colors} from './stage.js'

const id='spatial-director'
const context=()=>globalThis.SillyTavern?.getContext?.()
let stop
export function onDisable(){stop?.();stop=null}
export function onActivate(){
 onDisable()
 const host=context()
 if(!host?.eventSource?.on||!host.eventSource.removeListener||!host.setExtensionPrompt||!host.eventTypes?.GENERATION_AFTER_COMMANDS){
   console.warn('[Spatial Director] 缺少生成事件或注入能力');return
 }
 const ctrl=new AbortController(),signal=ctrl.signal
 const button=document.createElement('button'),root=document.createElement('dialog')
 button.id=id+'-open';button.textContent='◎  空间导演';button.type='button'
 root.id=id
 root.innerHTML=`<header><strong>空间导演</strong><small>SPATIAL DIRECTOR</small><button data-close>关闭 ×</button></header>
 <main><section><canvas></canvas><nav><button data-home>视角复位</button><button data-top>俯视</button></nav>
 <div class="sd-hint">拖空白旋转 · 拖人物移动 · 滚轮缩放</div></section>
 <aside><b>场内人物</b><div data-list></div>
 <form><input maxlength="24" placeholder="补充人物姓名" required><button>添加</button></form>
 <div data-fields><p data-source></p>
 <label>姿态<select>${poses.map(p=>'<option>'+p+'</option>').join('')}</select></label>
 ${[['yaw','朝向',-180,180],['head','低头',-60,60],['left','左臂',0,170],['right','右臂',0,170]].map(([k,n,min,max])=>'<label>'+n+'<input type="range" data-axis="'+k+'" min="'+min+'" max="'+max+'"><output></output></label>').join('')}
 <button data-release>放下物品</button> <button data-remove>移出场景</button></div>
 <p data-note></p><button data-reset>撤销本条手动调整</button></aside></main>
 <footer><b>下一轮空间提示</b><label><input type="checkbox" checked> 启用注入</label><pre></pre></footer>`
 const mount=document.getElementById('extensions_settings')||document.body
 mount.append(button);document.body.append(root)
 const $=q=>root.querySelector(q)
 let scene,index=0,enabled=true,scope
 const inject=text=>context()?.setExtensionPrompt(id,text,1,1,false,0)
 const renderer=stage($('canvas'),()=>({scene,index}),i=>{index=i;render()},change,signal)
 function refresh(type){
   const c=context(),all=c?.chat||[]
   const chat=type==='swipe'?all.filter(m=>!m.is_system).slice(0,-1):all
   const old=scene?.people[index]?.name
   scope=JSON.stringify([c?.groupId,c?.characterId,c?.chatId])
   scene=replay(chat,c?.name1,c?.name2,c?.chatMetadata?.[id])
   index=Math.max(0,scene.people.findIndex(a=>a.name===old))
   render()
 }
 function render(){
   const text=describe(scene)
   inject(enabled?text:'')
   if(!root.open)return
   $('pre').textContent=text||'尚未识别出人物。可在有消息的聊天中手动添加。'
   const a=scene.people[index]
   $('[data-list]').replaceChildren(...scene.people.map((p,i)=>{
     const el=document.createElement('button');el.textContent=p.name;el.style.color=colors[i%colors.length]
     el.setAttribute('aria-pressed',String(index===i));el.onclick=()=>{index=i;render()};return el
   }))
   $('[data-fields]').hidden=!a
   if(a){
     $('[data-source]').textContent=[a.source,/身后|身前|面前|旁边|左侧|右侧|身旁|身边|对面/.test(a.place)?'':a.place,a.held,'X '+a.x.toFixed(1)+' / Z '+a.z.toFixed(1)].filter(Boolean).join(' · ')
     $('select').value=a.pose
     root.querySelectorAll('[data-axis]').forEach(el=>{el.value=a[el.dataset.axis];el.nextElementSibling.textContent=el.value+'°'})
     $('[data-release]').disabled=!a.held
   }
   $('[data-note]').textContent=scene.key?'本地规则推断，坐标为估计。编辑自动保存到当前聊天。':'请先打开有消息的聊天。'
   renderer.draw()
 }
 function save(reset=false){
   const c=context()
   if(!scene.key||!c.chatMetadata||!c.saveMetadataDebounced||scope!==JSON.stringify([c.groupId,c.characterId,c.chatId])){
     refresh();$('[data-note]').textContent='当前聊天无法保存调整。';return
   }
   const edits=c.chatMetadata[id]??={}
   if(reset){delete edits[scene.key];refresh()}
   else{edits[scene.key]=structuredClone(scene.people);render()}
   c.saveMetadataDebounced()
 }
 function change(data){
   const p=scene.people[index];if(!p)return
   Object.assign(p,data,{source:'手动'});save()
 }
 button.onclick=()=>{root.showModal();refresh()}
 $('[data-close]').onclick=()=>root.close()
 $('[data-home]').onclick=()=>renderer.view(false)
 $('[data-top]').onclick=()=>renderer.view(true)
 $('select').onchange=e=>change({pose:e.target.value})
 root.querySelectorAll('[data-axis]').forEach(el=>el.oninput=()=>change({[el.dataset.axis]:Number(el.value)}))
 $('[data-release]').onclick=()=>change({held:''})
 $('[data-remove]').onclick=()=>{scene.people.splice(index,1);index=0;save()}
 $('[data-reset]').onclick=()=>save(true)
 $('input[type=checkbox]').onchange=e=>{enabled=e.target.checked;render()}
 $('form').onsubmit=e=>{
   e.preventDefault()
   const input=$('form input'),name=input.value.trim()
   if(!safe(name)||scene.people.length>=16||scene.people.some(a=>a.name===name)){
     $('[data-note]').textContent='请输入不重复的姓名，最多 16 人。';return
   }
   index=scene.people.length;scene.people.push({...actor(name,index),source:'手动'});input.value='';save()
 }
 const events=['CHAT_CHANGED','MESSAGE_RECEIVED','MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_UPDATED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','GENERATION_AFTER_COMMANDS','GENERATION_ENDED']
 const subs=events.filter(k=>host.eventTypes[k]).map(k=>[host.eventTypes[k],k==='GENERATION_AFTER_COMMANDS'?refresh:()=>refresh()])
 for(const [event,fn] of subs)host.eventSource.on(event,fn)
 stop=()=>{
   for(const [event,fn] of subs)host.eventSource.removeListener(event,fn)
   ctrl.abort();root.remove();button.remove();inject('')
 }
 refresh()
}
