const {rules}=require('./workflow')
const id=process.env.DIFY_DATASET_ID?.trim(),key=process.env.DIFY_API_KEY?.trim()
const candidate=process.env.DIFY_WORKFLOW_KEY?.trim()
const app=candidate?.startsWith('sk-')?null:candidate
const threshold=process.env.DIFY_THRESHOLD?.trim()?Number(process.env.DIFY_THRESHOLD):null
const state=!id&&!key?'未配置':key&&/^[a-zA-Z0-9_-]+$/.test(id||'')?'已配置':'配置不完整'
const normalize=s=>s.replace(/[\s*#]/g,'')
const invalid=()=>{throw Error('政策版本或分段不匹配')}
const topK=Number(process.env.DIFY_TOP_K||3)
const rerank=process.env.DIFY_RERANK==='true'
async function request(path,token,body,timeout=20000){
 const response=await fetch('https://api.dify.ai/v1/'+path,{
  method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(timeout),
  headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined
 })
 if(!response.ok){
  if(response.status===400&&/quota has been exceeded/i.test(await response.text()))throw Error('MODEL_QUOTA')
  throw Error('HTTP '+response.status)
 }
 return response.json()
}
async function full(doc){
 if(!/^[a-zA-Z0-9_-]+$/.test(doc))invalid()
 const chunks=new Map()
 let total
 for(let n=1;n<=20;n++){
  const p=await request('datasets/'+id+'/documents/'+doc+'/segments?limit=100&page='+n,key)
  if(!Array.isArray(p.data)||p.page!=null&&Number(p.page)!==n)invalid()
  if(total!=null&&p.total!==total)invalid()
  total=p.total
  const before=chunks.size
  for(const s of p.data){
   if(!s.id||typeof s.content!=='string'||s.document_id&&s.document_id!==doc)invalid()
   if(chunks.has(s.id)&&chunks.get(s.id).content!==s.content)invalid()
   chunks.set(s.id,s)
  }
  if(!p.has_more&&!(p.has_more==null&&total>chunks.size)){
   if(total!=null&&Number(total)!==chunks.size)invalid()
   return [...chunks.values()].filter(s=>s.enabled!==false).sort((a,b)=>a.position-b.position)
  }
  if(chunks.size===before)invalid()
 }
 throw Error('分段超过20页')
}
async function verify(records,input){
 if(!Array.isArray(records))throw Error('响应格式错误')
 const hits=new Map(),docs=new Map()
 for(const {segment,score} of records){
  const doc=segment?.document_id
  if(typeof segment?.content!=='string')invalid()
  if(doc&&!docs.has(doc))docs.set(doc,await full(doc))
  const chunks=docs.get(doc)||[segment]
  if(!chunks.some(s=>(!segment.id||s.id===segment.id)&&normalize(s.content)===normalize(segment.content)))invalid()
  const text=normalize(chunks.map(s=>s.content).join(''))
  const rule=rules.find(r=>text.includes(r.id+'|')&&['policy','guidance','violation','exception','action'].every(k=>text.includes(normalize(r[k]))))
  if(!rule)invalid()
  if(!hits.has(rule.id))hits.set(rule.id,{...rule,evidence:[...new Set(input.match(new RegExp(rule.terms,'gi'))||[])],segment_id:segment.id,document_id:doc,score})
 }
 return [...hits.values()]
}
async function retrieve(query,input,k=topK,rank=rerank){
 if(state!=='已配置'||!Number.isInteger(k)||k<1||k>10)throw Error('配置不完整')
 if(threshold!==null&&(!Number.isFinite(threshold)||threshold<0||threshold>1))throw Error('配置不完整')
 const retrieval_model={search_method:'hybrid_search',reranking_enable:rank,top_k:k,score_threshold_enabled:threshold!==null,...(threshold!==null?{score_threshold:threshold}:{})}
 if(rank)Object.assign(retrieval_model,{reranking_mode:'reranking_model',reranking_model:{reranking_provider_name:'langgenius/tongyi/tongyi',reranking_model_name:'qwen3-rerank'}})
 const {records}=await request('datasets/'+id+'/retrieve',key,{query,retrieval_model})
 return verify(records?.slice(0,k),input)
}
const parse=x=>typeof x==='string'?JSON.parse(x):x
async function run(inputs,input,task){
 if(!app||state!=='已配置')throw Error('配置不完整')
 const r=await request('workflows/run',app,{inputs,user:'compliance-'+task,response_mode:'blocking'},110000)
 if(r.data?.status!=='succeeded')throw Error('Workflow 执行失败')
 const o=r.data.outputs
 if(['NO_MATCH','POLICY_GAP'].includes(o?.match_status)){
  return {run_id:r.workflow_run_id,workflow_version:r.data.workflow_id,status:o.match_status,facts:parse(o.match_facts),hits:[]}
 }
 if(o?.error_route==='REVIEW'||o?.error_route==='TECHNICAL_ERROR')throw Error('Workflow 异常分流')
 const active=['','block_','review_'].filter(p=>o?.[p+'judgement'])
 if(active.length!==1)invalid()
 const [prefix]=active
 const judgement=parse(o[prefix+'judgement'])
 if(prefix && judgement?.decision!==(prefix==='block_'?'BLOCK':'REVIEW'))invalid()
 const chunks=parse(o[prefix+'chunks'])
 if(!Array.isArray(chunks)||chunks.length>10)invalid()
 const records=chunks.map(c=>{
  const m=c.metadata
  if(!m?.document_id||!m.segment_id||m.dataset_id&&m.dataset_id!==id)invalid()
  return {segment:{document_id:m.document_id,id:m.segment_id,content:c.content},score:m.score}
 })
 return {run_id:r.workflow_run_id,workflow_version:r.data.workflow_id,facts:parse(o[prefix+'facts']),judgement,hits:await verify(records,input)}
}
module.exports={threshold,invalidWorkflow:!!candidate&&!app,state,retrieve,workflow:!!app,run,topK,rerank}
if(require.main===module)(async()=>{
 const cases=[['广告功效 广告举证','AD-01'],['商标假冒 授权','IP-01'],['营养补充剂 类目准入','RS-01'],['电子烟 烟草 禁售','RS-02']]
 if(!process.argv.includes('--compare')){const got=(await retrieve(cases[2][0],'')).map(h=>h.id);if(!got.includes('RS-01'))throw Error('未召回预期规则 RS-01');return console.log('匹配政策',got)}
 for(const [k,rank] of [[3,false],[5,false],[3,true],[5,true]]){
  let correct=0,extra=0,first=0,errors=0
  for(const [q,want] of cases)try{
   const got=(await retrieve(q,q,k,rank)).map(h=>h.id)
   correct+=Number(got.includes(want));first+=Number(got[0]===want);extra+=got.filter(h=>h!==want).length
  }catch(e){errors++;console.log(e.message)}
  console.log({k,rank,correct,first,extra,errors})
 }
})().catch(e=>{console.error(e.message);process.exitCode=1})
