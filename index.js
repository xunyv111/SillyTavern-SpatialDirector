import {floating} from './floating.js'
import {describe,replay,poses,actor,safe,cleanStory,instructions,probeRules,repairInput,validateRepair} from './scene.js'
import {stage,colors} from './stage.js'

const id='spatial-director'
const context=()=>globalThis.SillyTavern?.getContext?.()
const formatters=new WeakSet()
export function spatialDirectorPrepareV4(chat){
 if(!Array.isArray(chat))return
 for(const [i,m] of chat.entries()){
   if(!m||m.is_user||m.is_system)continue
   const mes=cleanStory(m.mes)
   if(mes!==m.mes)chat[i]={...m,mes}
 }
}
let stop
export function onDisable(){stop?.();stop=null}
export function onActivate(){
 onDisable()
 const host=context()
 if(!host?.eventSource?.on||!host.eventSource.removeListener||!host.setExtensionPrompt||!host.eventTypes?.GENERATION_AFTER_COMMANDS){
   console.warn('[Spatial Director] 缺少生成事件或注入能力');return
 }
 const ctrl=new AbortController(),signal=ctrl.signal
 const prefs={ai:true,active:true,ball:true,inject:true,strict:false,...host.extensionSettings?.[id]}
 const formatter=host.messageFormatter
 const supported=!!(formatter?.addHook&&formatter.stage?.BEFORE_REGEX)
 if(!supported)prefs.ai=false
 if(supported&&!formatters.has(formatter)){
   formatter.addHook((text,ctx)=>stop&&!ctx.isUser&&!ctx.isSystem&&!ctx.isReasoning?cleanStory(text,true):text,{stage:formatter.stage.BEFORE_REGEX})
   formatters.add(formatter)
 }
 globalThis.spatialDirectorPrepareV4=spatialDirectorPrepareV4
 // In 0.2 closing the window also wrote ball=false. Give the new launcher a separate preference.
 prefs.ball=prefs.launcherVisible!==false
 function persist(){
   prefs.launcherVisible=prefs.ball
   const c=context()
   if(!c?.extensionSettings)return
   c.extensionSettings[id]={...c.extensionSettings[id],...prefs}
   c.saveSettingsDebounced?.()
 }
 const settings=document.createElement('div'),root=document.createElement('div')
 settings.id=id+'-settings'
 settings.innerHTML=`<label><input type="checkbox" data-power> 启用空间导演</label>
 <label><input type="checkbox" data-ball> 显示悬浮球</label><button type="button" data-locate>找回悬浮球</button>
 <label><input type="checkbox" data-ai> AI 结构化指令</label>
 <label title="仅使用当前聊天已确认的名单，关闭自动推荐"><input type="checkbox" data-strict> 不推荐新名字</label>
 <button id="spatial-director-open" type="button">打开空间导演</button>`
 root.id=id;root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-label','空间导演')
 root.innerHTML=`<header><strong>空间导演</strong><small>SPATIAL DIRECTOR</small><div class="sd-controls"><button data-minus title="缩小窗口">−</button><button data-fit title="窗口复位">复位</button><button data-plus title="放大窗口">＋</button><button data-min title="收起为悬浮球">收起</button><button data-close title="关闭窗口，保留悬浮球">关闭</button></div></header>
 <main><section><canvas></canvas><div data-summary role="status"></div><nav><button data-home>视角复位</button><button data-top>俯视</button></nav>
 <div class="sd-hint">拖空白旋转 · 拖人物移动 · 滚轮缩放</div></section>
 <aside><div data-health><b>空间同步 · 末条回复</b><p data-trace role="status"></p><button data-repair type="button">补生成空间数据</button><button data-undo-repair type="button" hidden>撤销补生成</button><p data-feedback></p></div><div data-review><b>待确认</b><p>确认后才会进场并写入提示。</p><div data-candidates></div></div><b>场内人物</b><div data-list></div>
 <form><input maxlength="24" placeholder="输入姓名" required><button>添加</button><button type="button" data-rename>改名</button></form>
 <div data-fields><p data-source></p>
 <label><input type="checkbox" data-lock> 保护本条手动调整</label><label>姿态<select>${poses.map(p=>'<option>'+p+'</option>').join('')}</select></label>
 ${[['yaw','朝向',-180,180],['head','低头',-60,60],['left','左臂',0,170],['right','右臂',0,170]].map(([k,n,min,max])=>'<label>'+n+'<input type="range" data-axis="'+k+'" min="'+min+'" max="'+max+'"><output></output></label>').join('')}
 <button data-release>放下物品</button> <button data-remove>移出</button> <button data-ignore>忽略此名</button></div>
 <details><summary>本聊天的名单与修正</summary><div data-names></div></details>
 <details data-debug><summary>最近回复指令</summary><pre data-raw></pre></details><p data-note></p><button data-reset>撤销本条手动调整</button></aside></main>
 <footer><b>下一轮空间提示</b><label><input type="checkbox" checked> 启用注入</label><pre data-preview></pre></footer>`
 const mount=document.getElementById('extensions_settings')||document.body
 mount.append(settings);document.body.append(root)
 const $=q=>root.querySelector(q)
 let scene,index=0,scope
 let tracking=false,probe='unknown',observed='',busy=false,feedback='',revision=0
 const scopeOf=c=>JSON.stringify([c?.groupId,c?.characterId,c?.chatId])
 function resetTrace(){
   revision++;tracking=false;probe='unknown';observed='';feedback=''
 }
 function trace(data,dry){
   if(!tracking||dry||busy||['quiet','impersonate'].includes(data?.type))return
   const state=probeRules(data)
   if(state!=='unknown')probe=state
   report()
 }
 function report(){
   const panel=$('[data-health]')
   panel.hidden=!prefs.ai
   if(!scene||!prefs.ai)return
   const result=tracking||observed===scene.replyKey?probe:'unknown'
   const messages={unknown:'没有该轮发送记录',present:'请求中已检测到规则',partial:'请求中的规则不完整',absent:'请求中未检测到规则'}
   const missing=scene.replyKey&&(!scene.valid||scene.errors?.length>0)
   const hint=!prefs.inject?'注入已关闭':messages[result]
   const status=tracking?'等待回复':scene.status
   $('[data-trace]').textContent=result==='unknown'&&prefs.inject&&scene.valid&&!tracking?status:hint+' · '+status
   $('[data-raw]').title='仅显示最后一条 AI 回复的指令'
   panel.classList.toggle('sd-problem',!!missing&&!tracking)
   const btn=$('[data-repair]')
   const capable=typeof context()?.generateRaw==='function'&&typeof context()?.saveMetadataDebounced==='function'
   btn.disabled=busy||tracking||!capable||!missing||scene.replyKey!==scene.key
   btn.textContent=busy?'正在补生成…':'补生成空间数据'
   $('[data-undo-repair]').hidden=!scene.repaired||scene.replyKey!==scene.key
   $('[data-feedback]').textContent=feedback||(!capable?'当前宿主缺少补生成接口':missing&&scene.replyKey!==scene.key?'只可补生成当前末条 AI 回复':missing?'点击并确认后额外请求一次，可能计费。':'')
 }
 function stamp(c){
   return JSON.stringify([scopeOf(c),c.name1,c.name2,c.chatMetadata?.[id],c.chat.map(m=>[m.is_user,m.is_system,m.name,m.swipe_id,m.mes])])
 }
 $('[data-repair]').onclick=async()=>{
   if(busy||tracking||!prefs.active||!prefs.ai||!scene?.replyKey||scene.key!==scene.replyKey||(scene.valid&&!scene.errors?.length))return
   const c=context()
   if(!c?.chatMetadata||scopeOf(c)!==scope||typeof c.generateRaw!=='function')return
   const base=replay(c.chat,c.name1,c.name2,c.chatMetadata[id],prefs.strict,true)
   if(base.key!==scene.key||(base.valid&&!base.errors?.length)){refresh();return}
   if(!window.confirm('将最后一条 AI 回复的剧情片段（末尾最多 6000 字符）和人物登记表发送给酒馆当前模型。会额外请求一次，可能计费。只保存到本分支，不改正文。继续吗？'))return
   const before=stamp(c),ticket=revision
   busy=true;feedback='';report()
   try{
     const result=await c.generateRaw(repairInput(c.chat,base))
     const now=context()
     if(signal.aborted||ticket!==revision||!prefs.active||!prefs.ai||!now?.chatMetadata||before!==stamp(now))return
     let patch
     try{patch=validateRepair(base,result)}
     catch(e){feedback='未保存 · '+e.message;return}
     const meta=now.chatMetadata[id]??={}
     const repairs=meta.repairs??={}
     repairs[base.key]=patch
     now.saveMetadataDebounced()
     refresh()
   }catch{
     if(ticket===revision)feedback='补生成失败，请检查模型连接或上下文长度。'
   }finally{
     busy=false
     if(!signal.aborted)report()
   }
 }
 $('[data-undo-repair]').onclick=()=>{
   const c=context()
   if(!scene?.repaired||!c?.chatMetadata?.[id]?.repairs||scopeOf(c)!==scope||scene.replyKey!==scene.key)return
   delete c.chatMetadata[id].repairs[scene.key]
   c.saveMetadataDebounced();feedback='';refresh()
 }
 const inject=text=>context()?.setExtensionPrompt(id,text,1,1,false,0)
 const renderer=stage($('canvas'),()=>({scene,index}),i=>{index=i;render()},change,signal)
 function refresh(type){
   if(!prefs.active){resetTrace();scene=null;inject('');return}
   const c=context(),all=c?.chat||[]
   const chat=type==='swipe'?all.filter(m=>!m.is_system).slice(0,-1):all
   const old=scene?.people[index]?.name
   if(scope!==scopeOf(c))resetTrace()
   scope=scopeOf(c)
   scene=replay(chat,c?.name1,c?.name2,c?.chatMetadata?.[id],prefs.strict,prefs.ai)
   index=Math.max(0,scene.people.findIndex(a=>a.name===old))
   render()
 }
 function render(){
   const text=prefs.ai?instructions(scene):describe(scene)
   inject(prefs.active&&prefs.inject?text:'')
   if(root.hidden)return
   report()
   const summary=$('[data-summary]')
   summary.textContent=(scene.room?scene.room+' · ':'')+scene.people.length+' 人在场'+(prefs.ai&&(!scene.people.length||/未应用|未闭合|未收到/.test(scene.status))?' · '+scene.status:'')
   summary.classList.toggle('sd-warning',!!scene.errors?.length||/未应用|未闭合/.test(scene.status))
   if(scene.errors?.length)summary.textContent+=' · 已跳过 '+scene.errors.length+' 条冲突指令'
   const candidates=[...scene.candidates].reverse()
   $('[data-review]').hidden=!candidates.length
   $('[data-candidates]').replaceChildren(...candidates.slice(0,40).map(name=>{
     const row=document.createElement('div')
     const accept=document.createElement('button'),ignore=document.createElement('button')
     accept.textContent='＋ '+name;accept.title='确认 '+name;accept.onclick=()=>correct(name,name)
     ignore.textContent='忽略';ignore.onclick=()=>correct(name,'')
     row.append(accept,ignore);return row
   }))
   $('[data-names]').replaceChildren(...[...scene.names].map(([orig,value])=>{
     const b=document.createElement('button')
     b.textContent=(orig===value?orig:orig+' → '+(value||'已忽略'))+' · 撤销'
     b.onclick=()=>correct(orig,null)
     return b
   }))
   if(!scene.names.size)$('[data-names]').textContent='暂无修正'
   $('[data-rename]').disabled=!scene.people[index]
      $('[data-debug]').hidden=!prefs.ai
   $('[data-raw]').textContent=scene.raw||'暂无指令'
   $('[data-preview]').textContent=text||'尚未识别出人物。可在有消息的聊天中手动添加。'
   const a=scene.people[index]
   $('[data-list]').replaceChildren(...scene.people.map((p,i)=>{
     const el=document.createElement('button');el.textContent=(prefs.ai?p.id+' ':'')+p.name+(p.locked?' 🔒':'');el.style.color=colors[i%colors.length]
     el.setAttribute('aria-pressed',String(index===i));el.onclick=()=>{index=i;render()};return el
   }))
   $('[data-fields]').hidden=!a
   if(a){
     $('[data-source]').textContent=[a.source,/身后|身前|面前|旁边|左侧|右侧|身旁|身边|对面/.test(a.place)?'':a.place,a.held,'X '+a.x.toFixed(1)+' / Z '+a.z.toFixed(1)].filter(Boolean).join(' · ')
     $('[data-lock]').parentElement.hidden=!prefs.ai
     $('[data-lock]').checked=!!a.locked
     $('select').value=a.pose
     root.querySelectorAll('[data-axis]').forEach(el=>{el.value=a[el.dataset.axis];el.nextElementSibling.textContent=el.value+'°'})
     $('[data-release]').disabled=!a.held
   }
   $('[data-note]').textContent=prefs.ai?scene.status:scene.key?'本地规则推断，坐标为估计。编辑自动保存到当前聊天。':'请先打开有消息的聊天。'
   renderer.draw()
 }
 function save(reset=false){
   const c=context()
   if(!scene.key||!c.chatMetadata||!c.saveMetadataDebounced||scope!==JSON.stringify([c.groupId,c.characterId,c.chatId])){
     refresh();$('[data-note]').textContent='当前聊天无法保存调整。';return
   }
   const edits=c.chatMetadata[id]??={}
   const frames=prefs.ai?(edits.framesV6??={}):edits
   if(reset){delete frames[scene.key];if(edits.removed)delete edits.removed[scene.key];refresh()}
   else{
     frames[scene.key]=structuredClone(scene.people)
     const removed=edits.removed??={}
     removed[scene.key]=[...scene.roster].filter(n=>!scene.people.some(p=>p.name===n))
     render()
   }
   c.saveMetadataDebounced()
 }
 function change(data){
   const p=scene.people[index];if(!p)return
   Object.assign(p,data,{source:'手动'});save()
 }
 function correct(orig,value){
   const c=context()
   if(!orig||!scene?.key||!c.chatMetadata||!c.saveMetadataDebounced||scope!==JSON.stringify([c.groupId,c.characterId,c.chatId]))return
   const changes=c.chatMetadata[id]??={}
   const map=new Map(scene.names)
   if(value===null)map.delete(orig)
   else{
     if(value&&(!safe(value)||map.has(value)||scene.people.some(a=>a.name===value))){
       $('[data-note]').textContent='请在姓名框填写未使用的新姓名。';return
     }
     const sources=[...map].filter(([,n])=>n===orig).map(([n])=>n)
     for(const key of sources.length?sources:[orig])map.set(key,value)
   }
   changes.names=Object.fromEntries(map);c.saveMetadataDebounced()
   $('form input').value='';refresh()
   if(value){index=Math.max(0,scene.people.findIndex(p=>p.name===value));render()}
 }
 $('[data-rename]').onclick=()=>{
   const value=$('form input').value.trim()
   if(!value){$('form input').focus();$('[data-note]').textContent='先在姓名框输入新名字，再点改名。';return}
   correct(scene.people[index]?.name,value)
 }
 $('[data-ignore]').onclick=()=>correct(scene.people[index]?.name,'')
 const ai=settings.querySelector('[data-ai]')
 ai.checked=prefs.ai;ai.disabled=!supported
 if(!supported)ai.parentElement.title='当前宿主缺少正文格式化接口'
 $('[data-lock]').onchange=e=>change({locked:e.target.checked})
 const strict=settings.querySelector('[data-strict]')
 strict.parentElement.hidden=prefs.ai
 ai.onchange=()=>{resetTrace();prefs.ai=ai.checked;strict.parentElement.hidden=prefs.ai;persist();refresh()}
 strict.checked=prefs.strict
 strict.onchange=()=>{prefs.strict=strict.checked;persist();refresh()}
 $('footer input[type=checkbox]').checked=prefs.inject
 floating(root,settings,prefs,persist,signal,refresh)
 $('[data-home]').onclick=()=>renderer.view(false)
 $('[data-top]').onclick=()=>renderer.view(true)
 $('select').onchange=e=>change({pose:e.target.value})
 root.querySelectorAll('[data-axis]').forEach(el=>el.oninput=()=>change({[el.dataset.axis]:Number(el.value)}))
 $('[data-release]').onclick=()=>change({held:''})
 $('[data-remove]').onclick=()=>{scene.people.splice(index,1);index=0;save()}
 $('[data-reset]').onclick=()=>save(true)
 $('footer input[type=checkbox]').onchange=e=>{prefs.inject=e.target.checked;persist();render()}
 $('form').onsubmit=e=>{
   e.preventDefault()
   const input=$('form input'),name=input.value.trim()
   if(!safe(name)||(scene.names.has(name)&&scene.names.get(name)!==name)||scene.people.length>=16||scene.people.some(a=>a.name===name)){
     $('[data-note]').textContent='请输入不重复的姓名，最多 16 人。';return
   }
   if(!scene.names.has(name))correct(name,name)
   input.value=''
   if(!scene.roster.has(name))return
   if(!scene.people.some(p=>p.name===name)){
     index=scene.people.length;scene.people.push({...actor(name,index),source:'手动'});save()
   }
 }
 const events=['CHAT_CHANGED','MESSAGE_RECEIVED','MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_UPDATED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','GENERATION_AFTER_COMMANDS','GENERATION_ENDED']
 const subs=[]
 function listen(key,fn){if(host.eventTypes[key])subs.push([host.eventTypes[key],fn])}
 for(const k of events){
   if(k==='GENERATION_AFTER_COMMANDS')continue
   listen(k,()=>{
     if(['CHAT_CHANGED','MESSAGE_SWIPED','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPE_DELETED'].includes(k))resetTrace()
     if(k==='MESSAGE_RECEIVED')feedback=''
     refresh()
     if(k==='MESSAGE_RECEIVED'&&tracking&&scene){observed=scene.replyKey;tracking=false;report()}
     if(k==='GENERATION_ENDED'){tracking=false;report()}
   })
 }
 listen('GENERATION_AFTER_COMMANDS',(type,options,dry)=>{
   if(dry||['quiet','impersonate'].includes(type))return
   refresh(type)
   revision++;tracking=prefs.active&&prefs.ai;probe='unknown';feedback='';observed=''
   report()
 })
 listen('GENERATION_STOPPED',()=>{tracking=false;report()})
 listen('GENERATE_AFTER_DATA',trace)
 listen('CHAT_COMPLETION_SETTINGS_READY',trace)
 for(const [event,fn] of subs)host.eventSource.on(event,fn)
 stop=()=>{
   for(const [event,fn] of subs)host.eventSource.removeListener(event,fn)
   if(globalThis.spatialDirectorPrepareV4===spatialDirectorPrepareV4)delete globalThis.spatialDirectorPrepareV4
   ctrl.abort();root.remove();settings.remove();inject('')
 }
 refresh()
}
