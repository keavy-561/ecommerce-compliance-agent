const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const page=Number(document.body.dataset.page)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const rows=JSON.parse(sessionStorage.reviews||'[]')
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
const policy=h=>'<h3>'+esc(h.id)+' · '+esc(h.domain)+'</h3>'+Object.entries(fields).map(([k,t])=>'<h4>'+t+'</h4><p>'+esc(h[k])+'</p>').join('')+(h.mock?'<b>仅用于模拟测试</b>':'<a class="source" target="_blank" rel="noopener" href="'+esc(h.url)+'">'+esc(h.source)+' ↗</a>')
const badge=r=>'<strong class="pill '+esc(r.decision)+'">'+esc(r.decision)+' · '+esc(r.route)+'</strong>'
const counts=arr=>'<div class="stats">'+['全部','PASS','REVIEW','BLOCK'].map((k,i)=>'<div>'+k+'<b>'+(i?arr.filter(r=>r.decision===k).length:arr.length)+'</b></div>').join('')+'</div>'
$('#mobile-nav-btn').onclick=()=>document.body.classList.toggle('open')
$('main').addEventListener('click',()=>document.body.classList.remove('open'))
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('open')})
async function init(){
 const s=await api('/status')
 if($('#model'))$('#model').textContent='模型 · '+(s.configured?'已配置':'未配置')
 if($('#store'))$('#store').textContent='Dify · '+s.dify
 if(page===0){
 $('#notice').textContent=(s.configured?s.model+' · 每件最多两次模型调用，可能计费':'未配置模型 · 仅初筛')+' / Dify '+s.dify+'。提交将按配置发送文本至云端。'
 reviewPage()
 }else if(page===2)$('#actual').innerHTML='<h2>本次会话 · 实际审核分布（含模拟测试）</h2>'+counts(rows)
 else manage(await api('/policies'),s)
}
function reviewPage(){
 let current=[],busy=false
 const title=$('#input-title'),category=$('#input-category'),desc=$('#input-desc'),poc=$('#chk-policy-001')
 const sample=[title.value,category.value,desc.value]
 const buttons=all('[data-subtab]'),styles=buttons.map(b=>b.className)
 function tab(t){
  buttons.forEach(b=>{const on=b.dataset.subtab===t;b.setAttribute('aria-selected',on);b.className=styles[on?0:1];$('#panel-'+b.dataset.subtab).hidden=!on})
  if(t==='history')list(rows,$('#history'))
  $('#btn-export-json').disabled=!(t==='history'?rows:current).length
 }
 buttons.forEach(b=>b.onclick=()=>tab(b.dataset.subtab))
 function state(t,label){
  for(const k of ['empty','loading','report'])$('#state-'+k).hidden=t!==k
  $('#phase').textContent=label
 }
 function report(r){
  state('report',r.item.poc?'模拟测试':'审核完成')
  const f=r.facts
  $('#state-report').innerHTML='<article class="box"><div class="bar">'+badge(r)+'<b>风险等级 · '+esc(r.risk_level)+'</b></div><h4>商品标题</h4><h3>'+esc(r.item.product_title)+'</h3><div class="meta"><div>Market<br><b>US</b></div><div>Category<br><b>'+esc(f.category||'未提取')+'</b></div><div>Brand<br><b>'+esc(f.brand.join('、')||'未提取')+'</b></div></div>'+f.risk_categories.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'<p class="muted">'+esc(r.mode)+'</p></article>'+
  '<article class="box"><h3>风险证据与政策溯源</h3><h4>检索语句</h4><p>'+esc(f.search_query)+'</p>'+ (r.hits.map((h,i)=>{
   const a=r.findings.find(x=>x.policy_id===h.id)
   return '<details '+(i?'':'open')+'><summary>'+esc(h.id+' · '+h.domain)+(h.mock?' · 模拟':'')+'</summary><p class="quote">'+esc((a?.evidence||h.evidence).join(' / ')||'主题召回，需核实')+'</p>'+policy(h)+(a?'<h4>模型判断与例外分析</h4>'+[a.guidance_analysis,a.violation_analysis,a.exception_analysis].map(x=>'<p>'+esc(x)+'</p>').join(''):'')+'</details>'
  }).join('')||'<p>未召回可用政策</p>')+'</article><article class="box"><h3>判断理由</h3><p>'+esc(r.reason)+'</p><h4>处理建议与人工复核分流</h4><p>'+esc(r.recommendation)+'</p><details><summary>完整审核 JSON</summary><pre>'+esc(JSON.stringify(r,null,2))+'</pre></details></article>'
 }
 function list(arr,el){
  el.innerHTML=arr.length?arr.map((r,i)=>'<button class="row" data-i="'+i+'"><span>'+esc(r.item.product_title)+'</span>'+badge(r)+'<small>'+new Date(r.time).toLocaleString()+'</small></button>').join(''):'暂无审核记录'
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{
   if(busy)return
   const r=arr[b.dataset.i],x=r.item
   title.value=x.product_title;category.value=x.product_category;desc.value=x.product_description;poc.checked=x.poc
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
    product_title:(x.product_title??x.title).trim(),product_category:(x.product_category??x.category??'').trim(),product_description:(x.product_description??x.description??'').trim(),market:x.market||'US',poc:!batch&&poc.checked
   }))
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
    current.push(r);rows.unshift(r)
    try{sessionStorage.reviews=JSON.stringify(rows.slice(0,100))}catch{}
    if(batch)list(current,$('#list'));else report(r)
   }catch(e){failed++;if(batch)$('#list').insertAdjacentHTML('beforebegin','<p class="err">'+esc(item.product_title)+' · 请求失败</p>');else {state('report','请求失败');$('#state-report').textContent='审核请求失败，请检查服务和输入长度。'}}
  }
  busy=false;locks.forEach(b=>b.disabled=false);$('#btn-export-json').disabled=!current.length
  $('#progress').textContent='已完成 '+current.length+' 件 · 失败 '+failed+' 件'
 }
 $('#btn-load-sample').onclick=()=>{[title.value,category.value,desc.value]=sample;poc.checked=true;$('#review-form details').open=false;$('#preview').replaceChildren();state('empty','已载入示例')}
 $('#btn-start-review').onclick=()=>run(false)
 $('#bulk').onclick=()=>run(true)
 $('#import').onclick=()=>$('#csv').click()
 $('#csv').onchange=async e=>{if(e.target.files.length)$('#queue').value=await e.target.files[0].text()}
 $('#btn-export-json').onclick=()=>download($('#panel-history').hidden?current:rows)
 function photo(f){
  if(!f||!['image/png','image/jpeg'].includes(f.type)||f.size>5242880)return alert('请选择 5 MB 以内的 JPG 或 PNG')
  const img=new Image();img.src=URL.createObjectURL(f);img.onload=()=>URL.revokeObjectURL(img.src)
  const clear=document.createElement('button');clear.type='button';clear.textContent='移除图片';clear.onclick=()=>$('#preview').replaceChildren()
  $('#preview').replaceChildren(img,clear)
 }
 $('#photo').onchange=e=>{photo(e.target.files[0]);e.target.value=''}
 $('#drop').ondragover=e=>e.preventDefault()
 $('#drop').ondrop=e=>{e.preventDefault();photo(e.dataTransfer.files[0])}
 tab('single')
}
function manage(data,s){
 const kb=page===1
 let rules=kb?data.filter(h=>!h.mock):data.concat(JSON.parse(sessionStorage.drafts||'[]'))
 $('#manage').innerHTML=(kb?'<div class="pair"><article class="box"><h3><span class="material-symbols-outlined">folder_data</span> 本地政策规则库</h3><p>已加载 '+rules.length+' 份正式政策 · 规则版本校验</p></article><article class="box"><h3><span class="material-symbols-outlined">cloud</span> Dify 云端 RAG 知识库</h3><p>'+esc(s.dify)+' · 通过下方检索测试验证连接</p></article></div>':'')+
 '<div class="bar filters"><select id="filter"><option value="">全部风险类别</option>'+[...new Set(rules.map(h=>h.domain))].map(d=>'<option>'+esc(d)+'</option>').join('')+'</select><input id="search" placeholder="搜索编号或政策内容">'+(kb?'<a class="primary" target="_blank" rel="noopener" href="https://cloud.dify.ai/datasets">在 Dify 管理文档 ↗</a>':'<button class="primary" id="draft">＋ 新建治理规则</button>')+'</div><div class="split"><article class="box"><h2>'+(kb?'政策文件列表':'治理规则列表')+'</h2><div id="catalog"></div></article><article class="box" id="detail"></article></div>'+
 (kb?'<article class="box"><h2>政策检索测试 (Retrieval Test)</h2><form class="bar" id="retr"><input required maxlength="500" placeholder="输入政策关键词，例如 营养补充剂 类目准入"><button class="primary">检索测试</button></form><div id="matches"></div></article>':'')
 function render(){
  const list=rules.filter(h=>(!$('#filter').value||h.domain===$('#filter').value)&&(h.id+h.domain+h.policy).toLowerCase().includes($('#search').value.toLowerCase()))
  $('#catalog').innerHTML=list.map(h=>'<button class="row"><b>'+esc(h.id)+(kb?'.md':'')+'</b><span>'+esc(kb?h.domain:h.policy)+'</span><small>'+(h.draft?'草稿':h.mock?'模拟':'US · 已启用')+'</small></button>').join('')||'无匹配规则'
  $('#detail').textContent='请选择规则'
  all('#catalog button').forEach((b,i)=>b.onclick=()=>{
   all('#catalog button').forEach(a=>a.classList.toggle('active',a===b))
   $('#detail').innerHTML=policy(list[i])+'<p><button class="outline">导出规则 JSON</button></p>'
   $('#detail button').onclick=()=>download(list[i],'rule')
  })
  $('#catalog button')?.click()
 }
 $('#search').oninput=$('#filter').onchange=render;render()
 if(kb)$('#retr').onsubmit=async e=>{
  e.preventDefault();const m=$('#matches');m.textContent='正在检索…'
  try{
   const r=await api('/retrieve',{query:$('#retr input').value})
   m.innerHTML=esc(r.source)+' · '+r.hits.length+' 条'+r.hits.map(h=>'<details><summary>'+esc(h.id+' · '+h.domain)+' '+(h.score!=null?Number(h.score).toFixed(3):'')+'</summary>'+policy(h)+'</details>').join('')
  }catch{m.textContent='检索失败，请检查 Dify 连接和规则版本。'}
 }
 else $('#draft').onclick=()=>{
  $('#detail').innerHTML='<form id="edit"><h2>新建规则草稿</h2><p>仅保存在此标签页，不参与审核。</p>'+Object.entries({domain:'风险类别',...fields}).map(([k,t])=>'<label>'+t+'<textarea name="'+k+'" rows="2" required></textarea></label>').join('')+'<button class="primary">保存草稿</button></form>'
  $('#edit').onsubmit=e=>{
   e.preventDefault();rules.unshift({...Object.fromEntries(new FormData(e.target)),draft:true,mock:true,id:'DRAFT-'+Date.now()})
   sessionStorage.drafts=JSON.stringify(rules.filter(h=>h.draft))
   $('#filter').value=$('#search').value='';render()
  }
 }
}
init().catch(()=>{const note=document.createElement('p');note.textContent='无法初始化，请通过 start.cmd 启动审核服务后刷新。';$('main').prepend(note)})
