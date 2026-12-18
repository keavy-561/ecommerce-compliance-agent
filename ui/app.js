const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const page=Number(document.body.dataset.page)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
let rows=[],displayHistory
function download(data,name='reviews'){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
async function api(url,data){
 const r=await fetch(url,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 if(!r.ok)throw Error('请求失败 · HTTP '+r.status)
 return r.json()
}
const fields={policy:'Policy 政策',guidance:'Guidance 审核指引',violation:'Violation 违规条件',exception:'Exception 例外情况',action:'Action 处理措施'}
const policy=h=>'<h3>'+esc(h.id)+' · '+esc(h.domain)+'</h3>'+(h.scope?'<p>'+esc(h.scope)+' · 内部风险 '+esc(h.risk_level)+' · 生效日 '+esc(h.effective_date||'未核定')+'</p>':'')+Object.entries(fields).map(([k,t])=>'<h4>'+t+'</h4><p>'+esc(h[k])+'</p>').join('')+(h.mock?'<b>仅用于模拟测试</b>':'<a class="source" target="_blank" rel="noopener" href="'+esc(h.url)+'">'+esc(h.source)+' ↗</a>')
const badge=r=>'<strong class="pill '+esc(r.decision)+'">'+esc(r.decision)+' · '+esc(r.route)+'</strong>'
$('#mobile-nav-btn').onclick=()=>document.body.classList.toggle('open')
$('main').addEventListener('click',()=>document.body.classList.remove('open'))
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('open')})
async function init(){
 const s=await api('/status')
 for(const el of all('aside span'))if(el.textContent.trim()==='v0.6')el.textContent='v0.9'
 if($('#model'))$('#model').textContent=s.workflow?'Workflow · 已配置':'模型 · '+(s.configured?'已配置':'未配置')
 if($('#store'))$('#store').textContent='Dify · '+s.dify
 if(page===0){
 $('#notice').textContent=s.workflow?'Dify Workflow · 模拟测试走本地编排。文本发送至云端，可能计费。':(s.configured?s.model+' · 每件最多两次模型调用，可能计费':'未配置模型 · 仅初筛')+' / Dify '+s.dify+'。文本按配置发送至云端，审核记录保存至本机 SQLite。'
 if(s.invalidWorkflow)$('#notice').textContent+=' Workflow 密钥类型错误，已禁用云端编排。'
 reviewPage(s)
 }else if(page===2)await dashboard()
 else await manage(await api('/policies'),s)
}
function reviewPage(settings){
 let current=[],busy=false
 const title=$('#input-title'),category=$('#input-category'),desc=$('#input-desc'),poc=$('#chk-policy-001')
 const sample=[title.value,category.value,desc.value]
 let demo=false
 title.value=category.value=desc.value=''
 $('#vision-note').textContent=settings.vision?'选择后发送至视觉模型 · 仅单条':'仅本地预览 · 未配置视觉模型'
 $('#panel-history h2').textContent='审核记录 · 导出已加载记录'
 $('#panel-history h2').insertAdjacentHTML('afterend','<select id="queue-filter" aria-label="历史筛选"><option value="">全部已加载任务</option><option value="pending">待复核</option><option value="diff">人机不一致</option><option value="demo">演示</option></select>')
 $('#queue-filter').onchange=()=>showRows()
 function showRows(){
  const k=$('#queue-filter').value
  list(rows.filter(r=>!k||(k==='pending'&&r.final_decision==='REVIEW'&&!r.item.poc&&!r.item.demo)||(k==='diff'&&r.disagreement)||(k==='demo'&&(r.item.poc||r.item.demo))),$('#history'))
 }
 displayHistory=showRows;const buttons=all('[data-subtab]'),styles=buttons.map(b=>b.className)
 function tab(t){
  buttons.forEach(b=>{const on=b.dataset.subtab===t;b.setAttribute('aria-selected',on);b.className=styles[on?0:1];$('#panel-'+b.dataset.subtab).hidden=!on})
  if(t==='history')loadHistory()
  $('#btn-export-json').disabled=!(t==='history'?rows:current).length
 }
 buttons.forEach(b=>b.onclick=()=>tab(b.dataset.subtab))
 function state(t,label){
  for(const k of ['empty','loading','report'])$('#state-'+k).hidden=t!==k
  $('#phase').textContent=label
 }
 function report(r){
  state('report',r.errors.length?'异常 · 已转复核':r.data_type==='demo'?'演示审核':'审核完成')
  const f=r.facts
  $('#state-report').innerHTML='<article class="box"><div class="bar">'+badge(r)+'<b>风险等级 · '+esc(r.risk_level)+'</b></div><h4>商品标题</h4><h3>'+esc(r.item.product_title)+'</h3><div class="meta"><div>Market<br><b>US</b></div><div>Category<br><b>'+esc(f.category||'未提取')+'</b></div><div>Brand<br><b>'+esc(f.brand.join('、')||'未提取')+'</b></div></div>'+f.risk_categories.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'<p class="muted">'+esc(r.mode)+'</p></article>'+
  '<article class="box"><h3>风险证据与政策溯源</h3><h4>检索语句</h4><p>'+esc(f.search_query)+'</p>'+ (r.hits.map((h,i)=>{
   const a=r.findings.find(x=>x.policy_id===h.id)
   return '<details '+(i?'':'open')+'><summary>'+esc(h.id+' · '+h.domain)+(h.mock?' · 模拟':'')+'</summary><p class="quote">'+esc((a?.evidence||h.evidence).join(' / ')||'主题召回，需核实')+'</p>'+policy(h)+(a?'<h4>模型判断与例外分析</h4>'+[a.guidance_analysis,a.violation_analysis,a.exception_analysis].map(x=>'<p>'+esc(x)+'</p>').join(''):'')+'</details>'
  }).join('')||'<p>未召回可用政策</p>')+'</article><article class="box"><h3>判断理由</h3><p>'+esc(r.reason)+'</p><h4>处理建议与人工复核分流</h4><p>'+esc(r.recommendation)+'</p><details><summary>完整审核 JSON</summary><pre>'+esc(JSON.stringify(r,null,2))+'</pre></details></article>'
  const trace=document.createElement('article')
  trace.className='box'
  trace.innerHTML='<small>任务 ID · '+esc(r.task_id)+'<br>规则版本 · '+esc(r.policy_version)+(r.workflow_ms!=null?' · Workflow '+r.workflow_ms:' · 检索 '+r.retrieval_ms)+' ms</small>'+r.errors.map(e=>'<p class="err">'+esc(e.stage+' · '+e.kind+' · '+e.code)+'</p>').join('')
  trace.innerHTML+='<details open><summary>工作流轨迹 · '+(r.elapsed_ms??'—')+' ms</summary><p>Prompt '+esc(r.prompt_version||'—')+' · '+esc(r.retrieval_status||'—')+'</p>'+(r.trace||[]).map(x=>'<p><b>'+esc(x.name)+'</b> · '+esc(x.status)+' · '+x.ms+' ms<br>'+esc(x.summary)+'</p>').join('')+'</details>'+(r.visual?'<details open><summary>包装识别与图文校验（未核实）</summary><pre>'+esc(JSON.stringify(r.visual,null,2))+'</pre></details>':'')
  $('#state-report').prepend(trace)
  feedbackPanel(r)
 }
 function list(arr,el){
  el.innerHTML=arr.length?arr.map((r,i)=>'<button class="row" data-i="'+i+'"><span>'+esc(r.item.product_title)+(r.data_type==='demo'?' · 演示':'')+(r.errors.length?' · 流程异常':'')+(r.disagreement?' · 人机不一致':'')+(r.feedback?' · 已反馈 '+esc(r.feedback.decision):'')+'</span>'+badge(r)+'<small>'+new Date(r.time).toLocaleString()+'</small></button>').join(''):'暂无审核记录'
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{
   if(busy)return
   const r=arr[b.dataset.i],x=r.item
   demo=!!x.demo;title.value=x.product_title;category.value=x.product_category;desc.value=x.product_description;poc.checked=x.poc
   $('#preview').replaceChildren();$('#review-form details').open=false
   current=[r];tab('single');report(r);$('#state-report').scrollIntoView({block:'nearest'})
  })
 }
 function parse(raw){
  const text=raw.trim()
  if(!text)return []
  if(text.startsWith('['))return JSON.parse(text)
  const lines=text.split(/\r?\n/)
  if(!/^(product_)?title,/i.test(lines[0]))return lines.filter(Boolean).map(title=>({title}))
  let row=[],cell='',quoted=false,out=[]
  const keys=lines.shift().toLowerCase().split(',').map(x=>x.trim())
  const body=lines.join('\n')+'\n'
  for(let i=0;i<body.length;i++){
   const c=body[i]
   if(c==='"'){if(quoted&&body[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
   else if(!quoted&&(c===','||c==='\n')){
    row.push(cell);cell=''
    if(c==='\n'){if(row.some(Boolean)){if(row.length!==keys.length)throw Error();out.push(Object.fromEntries(keys.map((k,n)=>[k,row[n]])))}row=[]}
   }else cell+=c
  }
  if(quoted)throw Error()
  return out
 }
 async function run(batch){
  if(busy)return
  let items
  try{
   const quick=$('#review-form details').open&&$('#quick').value.trim()
   items=(batch||quick?parse(batch?$('#queue').value:quick):[{title:title.value,category:category.value,description:desc.value}]).map(x=>({
    product_title:(x.product_title??x.title).trim(),product_category:(x.product_category??x.category??'').trim(),product_description:(x.product_description??x.description??'').trim(),market:x.market||'US',demo:!batch&&!quick&&demo,poc:!batch&&poc.checked
   }))
   if(!batch&&!quick&&settings.vision&&$('#preview img')){
    const img=$('#preview img')
    if(!img.dataset.ready)throw Error()
    items[0].image=img.src
   }
   if(!items.length||items.length>50||items.some(x=>!x.product_title||x.market!=='US'))throw Error()
  }catch{return alert('请输入 1–50 件美国站商品，每件需有标题。请检查 JSON 或 CSV 格式。')}
  all('.err').forEach(x=>x.remove());if(batch||items.length>1){batch=true;tab('batch');$('#list').replaceChildren()}
  busy=true;current=[]
  const locks=all('main button,main input,main textarea,main select')
  locks.forEach(b=>b.disabled=true)
  let failed=0
  for(const [i,item] of items.entries()){
   const msg='审核中 '+(i+1)+' / '+items.length
   if(batch)$('#progress').textContent=msg
   else state('loading',msg)
   try{
    const r=await api('/review',item)
    current.push(r)

    if(batch)list(current,$('#list'));else report(r)
   }catch(e){failed++;if(batch)$('#list').insertAdjacentHTML('beforebegin','<p class="err">'+esc(item.product_title)+' · 请求失败</p>');else {state('report','请求失败');$('#state-report').textContent='审核请求失败，请检查服务和输入长度。'}}
  }
  busy=false;locks.forEach(b=>b.disabled=false);$('#btn-export-json').disabled=!current.length
  $('#progress').textContent='已完成 '+current.length+' 件 · 失败 '+failed+' 件'
 }
 $('#btn-load-sample').onclick=()=>{demo=true;[title.value,category.value,desc.value]=sample;poc.checked=true;$('#review-form details').open=false;$('#preview').replaceChildren();state('empty','已载入示例')}
 $('#btn-load-sample').insertAdjacentHTML('afterend','<button type="button" id="clear-demo">清空并正式审核</button>')
 $('#clear-demo').onclick=()=>{demo=false;title.value=category.value=desc.value='';poc.checked=false;$('#preview').replaceChildren();$('#review-form details').open=false;state('empty','等待审核')}
 $('#btn-start-review').onclick=()=>run(false)
 $('#bulk').onclick=()=>run(true)
 $('#import').onclick=()=>$('#csv').click()
 $('#csv').onchange=async e=>{if(e.target.files.length)$('#queue').value=await e.target.files[0].text()}
 $('#btn-export-json').onclick=()=>download($('#panel-history').hidden?current:rows)
 function photo(f){
  if(!f||!['image/png','image/jpeg'].includes(f.type)||f.size>5242880)return alert('请选择 5 MB 以内的 JPG 或 PNG')
  const img=new Image(),reader=new FileReader();reader.onload=()=>{img.src=reader.result;img.dataset.ready='yes'};reader.readAsDataURL(f)
  const clear=document.createElement('button');clear.type='button';clear.textContent='移除图片';clear.onclick=()=>$('#preview').replaceChildren()
  $('#preview').replaceChildren(img,clear)
 }
 $('#photo').onchange=e=>{photo(e.target.files[0]);e.target.value=''}
 $('#drop').ondragover=e=>e.preventDefault()
 $('#drop').ondrop=e=>{e.preventDefault();photo(e.dataTransfer.files[0])}
 tab('single')
}
async function manage(data,s){
 const kb=page===1
 let rules=kb?data.filter(h=>!h.mock):(await api('/strategies')).concat(data)
 $('#manage').innerHTML=(kb?'<div class="pair"><article class="box"><h3><span class="material-symbols-outlined">folder_data</span> 本地政策规则库</h3><p>已加载 '+rules.length+' 份正式政策 · 规则版本校验</p></article><article class="box"><h3><span class="material-symbols-outlined">cloud</span> Dify 云端 RAG 知识库</h3><p>'+esc(s.dify)+' · 通过下方检索测试验证连接</p></article></div>':'')+
 '<div class="bar filters"><select id="filter"><option value="">全部风险类别</option>'+[...new Set(rules.map(h=>h.domain))].map(d=>'<option>'+esc(d)+'</option>').join('')+'</select><input id="search" placeholder="搜索编号或政策内容">'+(kb?'<a class="primary" target="_blank" rel="noopener" href="https://cloud.dify.ai/datasets">在 Dify 管理文档 ↗</a>':'<button class="primary" id="draft">＋ 新建治理规则</button>')+'</div><div class="split"><article class="box"><h2>'+(kb?'政策文件列表':'治理规则列表')+'</h2><div id="catalog"></div></article><article class="box" id="detail"></article></div>'+
 (kb?'<article class="box"><h2>政策检索测试 (Retrieval Test)</h2><form class="bar" id="retr"><input required maxlength="500" placeholder="输入政策关键词，例如 营养补充剂 类目准入"><button class="primary">检索测试</button></form><div id="matches"></div></article>':'')
 if(!kb){
  const gaps=await api('/gaps')
  $('#manage').insertAdjacentHTML('afterbegin','<details class="box"><summary>政策覆盖盲区 · '+gaps.length+' 个主题</summary>'+gaps.map(x=>'<p>'+esc(x.topic)+' · '+x.n+' 次 · '+esc(x.latest)+'</p>').join('')+'</details>')
 }
 function render(){
  const list=rules.filter(h=>(!$('#filter').value||h.domain===$('#filter').value)&&(h.id+h.domain+h.policy).toLowerCase().includes($('#search').value.toLowerCase()))
  $('#catalog').innerHTML=list.map(h=>'<button class="row"><b>'+esc(h.id)+(kb?'.md':'')+'</b><span>'+esc(kb?h.domain:h.policy)+'</span><small>'+(h.status?esc(h.status):h.mock?'模拟':'US · 已启用')+'</small></button>').join('')||'无匹配规则'
  $('#detail').textContent='请选择规则'
  all('#catalog button').forEach((b,i)=>b.onclick=()=>{
   all('#catalog button').forEach(a=>a.classList.toggle('active',a===b))
   $('#detail').innerHTML=policy(list[i])+'<p><button class="outline">导出规则 JSON</button></p>'
   $('#detail button').onclick=()=>download(list[i],'rule')
   if(list[i].history)strategyControls(list[i])
  })
  $('#catalog button')?.click()
 }
 $('#search').oninput=$('#filter').onchange=render;render()
 if(kb){
  $('#manage .pair article:last-child').insertAdjacentHTML('beforeend','<button id="probe" class="outline">验证云端召回</button>')
  $('#probe').onclick=async e=>{const b=e.currentTarget;b.textContent='检测中…';try{b.textContent=(await api('/probe')).ok?'已召回 RS-01':'未验证通过'}catch{b.textContent='连接失败'}}
 }
 if(kb)$('#retr').onsubmit=async e=>{
  e.preventDefault();const m=$('#matches');m.textContent='正在检索…'
  try{
   const r=await api('/retrieve',{query:$('#retr input').value})
   m.innerHTML=esc(r.source)+' · '+r.hits.length+' 条'+r.hits.map(h=>'<details><summary>'+esc(h.id+' · '+h.domain)+' '+(h.score!=null?Number(h.score).toFixed(3):'')+'</summary>'+policy(h)+'</details>').join('')
  }catch{m.textContent='检索失败，请检查 Dify 连接和规则版本。'}
 }
 else $('#draft').onclick=()=>editRule()
}
function strategyControls(h){
 const panel=$('#detail')
 const div=document.createElement('div')
 panel.append(div)
 div.innerHTML='<p>'+esc(h.status)+' · v'+h.version+' · 关键词 '+esc(h.keyword)+'</p><p>当前生效版本 '+(h.live?'v'+h.live.version:'无')+'</p><input placeholder="操作人" id="actor"><input placeholder="变更原因" id="why"><p id="actions"></p><details><summary>变更历史</summary>'+h.history.map(e=>'<p>v'+e.version+' · '+esc(e.status+' · '+e.actor+' · '+e.reason+' · '+e.created)+'</p>'+(e.status==='Published'?'<button class="outline" data-back="'+e.version+'">恢复为草稿</button>':'')).join('')+'</details>'
 async function change(op,params={}){
  try{
   await api('/strategies',{id:h.id,version:h.version,actor:$('#actor').value,reason:$('#why').value,op,...params})
   location.reload()
  }catch{alert('请检查操作人、原因、版本及测试文本是否命中关键词。')}
 }
 function action(text,fn){
  const b=document.createElement('button');b.className='outline';b.textContent=text;b.onclick=fn;$('#actions').append(b)
 }
 action('调整草稿',()=>editRule(h))
 if(h.status==='Draft'){
  $('#actions').insertAdjacentHTML('beforebegin','<input id="test-input" placeholder="正样本，包含关键词"><input id="negative" placeholder="负样本，预期不命中"><input id="exception-case" placeholder="例外样本，包含关键词但应排除">')
  action('测试并送审',()=>change('test',{input:$('#test-input').value,negative:$('#negative').value,example:$('#exception-case').value}))
 }
 if(h.tests)$('#actions').insertAdjacentHTML('beforebegin','<p>关键词测试 '+h.tests.filter(t=>t.passed).length+'/'+h.tests.length+' 通过（共 3 类）</p>'+h.tests.map(t=>'<p>'+esc(t.kind)+' · '+esc(t.value)+' · '+(t.passed?'通过':t.hit?'可能误报，需人工排除':'可能漏报')+'</p>').join(''))
 if(h.status==='Pending Review'&&(!h.tests?.some(t=>t.kind==='正样本')||!h.tests.every(t=>t.passed===true)))
  $('#actions').insertAdjacentHTML('beforebegin','<p>策略测试未通过，请调整草稿并重新测试后发布。</p>')
 else if(h.status==='Pending Review')action('审核并发布',()=>{if(confirm('发布后匹配商品将进入人工复核。确认发布？'))change('publish')})
 if(h.live)action('停用',()=>change('disable'))
 all('[data-back]').forEach(b=>b.onclick=()=>change('rollback',{target:Number(b.dataset.back)}))
}
function editRule(h={}){
 $('#detail').innerHTML='<form id="edit"><h2>本地补充策略 · TikTok Shop US</h2><p>按关键词触发人工复核。通过测试并审核发布后生效，不修改云端政策。</p>'+Object.entries({domain:'风险类别',keyword:'命中关键词',url:'来源 HTTPS 链接',...fields,actor:'操作人',reason:'变更原因'}).map(([k,t])=>'<label>'+t+'<textarea name="'+k+'" rows="2" required>'+esc(['actor','reason'].includes(k)?'':h[k])+'</textarea></label>').join('')+'<button class="primary">保存草稿</button></form>'
 $('#edit').onsubmit=async e=>{
  e.preventDefault()
  try{await api('/strategies',{...Object.fromEntries(new FormData(e.target)),id:h.id,version:h.version,op:'edit'});location.reload()}catch{alert('请检查来源链接、填写内容和版本。')}
 }
}
async function dashboard(){
 const [a,run]=await Promise.all([api('/analytics'),api('/evaluation')])
 const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
 const distribution=(title,list)=>'<article class="box"><h3>'+title+'</h3>'+ (list.map(v=>'<p>'+esc(v.label)+' · '+v.n+' 件</p><progress style="width:100%;accent-color:#0f766e" max="'+a.total+'" value="'+v.n+'"></progress>').join('')||'<p class="muted">暂无已记录数据</p>')+'</article>'
 $('#actual').innerHTML='<div class="bar"><h2>业务审核统计</h2><button class="outline" id="refresh">刷新统计</button></div><div class="stats">'+[['累计审核任务',a.total],['人工复核率',pct(a.manual,a.total)],['风险命中率',pct(a.risk,a.total)],['审核失败率',pct(a.failed,a.total)]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div><p>建议复核 '+a.manual+' 件 · 已反馈 '+a.labeled+' 件 · 模型风险命中 '+a.risk+' 件 · 流程异常 '+a.failed+' 件</p><p class="muted">按正式任务计数，排除 '+a.mock+' 条演示或模拟任务。复核率按原始 REVIEW 计算，风险仅计通过证据校验的 CONFIRMED，失败指模型、检索或校验异常。各项可重叠。</p>'
 $('#refresh').onclick=()=>location.reload()
 $('#actual').insertAdjacentHTML('beforeend','<p>待复核 '+a.pending+' 件 · 人机分歧 '+a.conflicts+' 件 · 平均审核 '+(a.elapsed==null?'—':Math.round(a.elapsed)+' ms')+'</p>')
 $('#distribution').insertAdjacentHTML('afterend','<article class="box"><h2>系统运行</h2><p>平均检索耗时 '+(a.retrieval==null?'—':Math.round(a.retrieval)+' ms')+' · 本次启动后审核请求 '+a.health.requests+' 次 · HTTP 失败 '+a.health.failed+' 次（含写入失败 '+a.health.writesFailed+' 次）</p></article>')
 $('#distribution').innerHTML=distribution('风险类别 · 按任务去重',a.categories)+distribution('市场风险分布',a.markets)+distribution('政策召回 · 含待核实候选',a.policies)
 const m=run?.result
 const fmt=x=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'—'
 const metrics={policyRecall:'政策召回命中率',reviewRate:'建议复核率',precision:'Precision',recall:'Recall',accuracy:'Accuracy',f1:'F1',fpr:'误报率',fnr:'漏报率',exact:'三分类一致率'}
 const template={dataset:'',model:'',policy_version:'',samples:[{id:'001',title:'',category:'',description:'',expected:'',predicted:''}]}
 const box=$('#evaluation')
 box.innerHTML='<div class="bar"><h2>离线评测 · 导入已标注预测</h2><button id="template" class="outline">下载 JSON 模板</button></div>'+
 '<p>填写数据集、模型、策略版本及独立人工标签 expected 和模型预测 predicted。标签为 PASS、REVIEW、BLOCK。默认仅在本机计算。</p>'+
 '<p class="muted">风险筛查以 REVIEW 和 BLOCK 为阳性，PASS 为阴性。三分类一致率要求结论完全一致。分母为零显示 —。排除接口失败样本后再导入。</p>'+
 '<form id="evaluate"><input type="file" accept=".json" required><p><label><input type="checkbox" required> 已独立人工标注，导入预测时已核实版本一致</label></p><p><label><input type="checkbox" id="predict"> 用当前 Agent 重新预测（最多 50 条，发送商品文本至云端，可能计费）</label></p><button class="primary">计算并保存</button><p role="status"></p></form>'+
 (m?'<h4>'+esc(run.dataset)+' · '+esc(m.model)+' / '+esc(m.policy_version)+' · '+m.size+' 条有效 · '+(m.errors||0)+' 条失败</h4><pre>'+esc(JSON.stringify(m.versions||{},null,2))+'</pre><p>'+['tp','fp','tn','fn'].map(k=>k.toUpperCase()+' '+(m[k]??'—')).join('　')+'</p>'+Object.entries(metrics).map(([k,v])=>'<span class="tag">'+v+' '+fmt(m[k])+'</span>').join('')+'<h4>同一标注集版本对比</h4><div id="compare"></div>':'<p>暂无人工标注评测集，尚未计算指标。</p>')
 $('#template').onclick=()=>download(template,'evaluation-template')
 $('#evaluate').onsubmit=async e=>{
  e.preventDefault()
  const file=$('#evaluate input').files[0],btn=$('#evaluate button'),note=$('#evaluate p[role=status]')
  btn.disabled=true
  try{
   if(file.size>2000000)throw Error('文件上限 2 MB')
   const payload=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
   if($('#predict').checked){
    if(!payload.dataset?.trim()||!Array.isArray(payload.samples)||!payload.samples.length||payload.samples.length>50||new Set(payload.samples.map(x=>x.id?.trim())).size!==payload.samples.length||payload.samples.some(x=>!x.id?.trim()||!x.title?.trim()||!['PASS','REVIEW','BLOCK'].includes(x.expected)))throw Error('请检查数据集、ID、标题或人工标签，最多 50 条')
    let versions
    for(const [i,x] of payload.samples.entries()){
     note.textContent='正在预测 '+(i+1)+' / '+payload.samples.length+'。技术异常单列，不计入分母。'
     let r
     try{r=await api('/evaluation/predict',{title:x.title,category:x.category,description:x.description})}
     catch{r={error:'REQUEST_FAILED'}}
     if(r.error){
      Object.assign(x,{error:r.error,status:'TECHNICAL_ERROR',predicted:null,got:[],workflow_run_id:r.workflow_run_id})
      continue
     }
     if(versions&&JSON.stringify(versions)!==JSON.stringify(r.versions))throw Error('版本变化，请重新评测')
     versions=r.versions
     Object.assign(payload,{model:r.model,versions,policy_version:r.policy_version})
     Object.assign(x,{predicted:r.predicted,got:r.got,status:r.status,missing:r.missing,error:null,workflow_run_id:r.workflow_run_id})
    }
    if(!versions)throw Error('所有样本均失败，未计分，请检查模型配置和运行日志。')
   }
   await api('/evaluation',{...payload,human_labeled:true})
   await dashboard()
  }catch(err){btn.disabled=false;note.textContent=err.message.includes('422')?'检查模型、版本、唯一 ID、标题及标签，最多 2000 条。':err.message}
 }
 if(m){
  const runs=await api('/evaluation/runs')
  $('#compare').innerHTML=runs.filter(v=>v.valid_fingerprint&&v.valid_fingerprint===m.valid_fingerprint&&v.dataset_fingerprint===m.dataset_fingerprint).map(v=>'<p>'+esc(v.model_version||v.model)+' / '+esc(v.policy_version)+' · '+new Date(v.created_at).toLocaleString()+' · F1 '+fmt(v.f1)+' · Accuracy '+fmt(v.accuracy)+' · 三分类 '+fmt(v.exact)+'</p>').join('')||'暂无可比较版本'
 }
 $('#cases').innerHTML='<h2>离线错误案例</h2>'+(m?.cases?.length?m.cases.map(c=>'<details><summary>'+esc(c.type+' · '+c.title)+'</summary><p>'+esc(c.description)+'</p><p>人工 '+esc(c.expected)+' / 预测 '+esc(c.predicted)+'</p></details>').join(''):'<p>暂无评测错误案例。日常审核和人工反馈不计入离线评测。</p>')
}
async function loadHistory(offset=0){
 const el=$('#history')
 try{
  const next=await api('/history?offset='+offset)
  rows=offset?rows.concat(next):next
  displayHistory()
  if(next.length===50){
   const more=document.createElement('button')
   more.className='outline';more.textContent='加载更早记录';more.onclick=()=>{more.disabled=true;loadHistory(rows.length)}
   el.append(more)
  }
  if(!$('#panel-history').hidden)$('#btn-export-json').disabled=!rows.length
 }catch{el.textContent='读取历史失败，请检查本机服务后重试。'}
}
function feedbackPanel(r){
 const box=document.createElement('article')
 box.className='box'
 $('#state-report').append(box)
 function draw(){
  box.innerHTML='<h3>人工复核</h3><p>原始建议 '+esc(r.decision)+' · 人工结论 '+esc(r.feedback?.decision||'暂无')+' · 当前处理 '+esc(r.feedback?.decision||r.decision)+'</p><p>仅记录复核意见，不会执行平台操作。</p>'+(r.feedback?'<p class="quote">最近反馈 · '+esc(r.feedback.decision)+' · '+esc(r.feedback.reason)+'</p>':'')+'<form id="feedback"><select aria-label="人工结论" required><option value="">选择人工结论</option><option value="PASS">通过</option><option value="REVIEW">补充材料</option><option value="BLOCK">拦截</option></select><textarea aria-label="复核理由" required maxlength="2000" style="width:100%;margin:12px 0" placeholder="填写复核理由或需要补充的证据"></textarea><button class="primary">保存反馈</button><p role="status"></p></form>'
  box.querySelector('form').onsubmit=async e=>{
   e.preventDefault()
   const btn=box.querySelector('button');btn.disabled=true
   try{
    r.feedback=await api('/feedback',{task_id:r.task_id,decision:box.querySelector('select').value,reason:box.querySelector('textarea').value})
    r.final_decision=r.human_decision=r.feedback.decision;r.disagreement=r.decision!==r.final_decision
    draw()
   }catch{btn.disabled=false;box.querySelector('[role=status]').textContent='保存失败，请检查复核理由和服务状态。'}
  }
 }
 draw()
}

init().catch(()=>{const note=document.createElement('p');note.textContent='无法初始化，请通过 start.cmd 启动审核服务后刷新。';$('main').prepend(note)})
