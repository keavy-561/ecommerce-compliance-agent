const {rules}=require('./workflow')
const id=process.env.DIFY_DATASET_ID?.trim(),key=process.env.DIFY_API_KEY?.trim()
const state=!id&&!key?'未配置':key&&/^[a-zA-Z0-9_-]+$/.test(id||'')?'已配置':'配置不完整'
const normalize=s=>s.replace(/[\s*#]/g,'')
async function retrieve(query,input){
 if(state!=='已配置')throw Error('配置不完整')
 const response=await fetch('https://api.dify.ai/v1/datasets/'+id+'/retrieve',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({query,retrieval_model:{search_method:'hybrid_search',reranking_enable:false,top_k:3,score_threshold_enabled:false}})
 })
 if(!response.ok)throw Error('HTTP '+response.status)
 const {records}=await response.json()
 if(!Array.isArray(records))throw Error('响应格式错误')
 const hits=new Map(),docs=new Map()
 async function full(doc){
  if(!/^[a-zA-Z0-9_-]+$/.test(doc))throw Error('响应格式错误')
  const url='https://api.dify.ai/v1/datasets/'+id+'/documents/'+doc+'/segments?limit=100'
  const res=await fetch(url,{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const page=await res.json()
  if(page.has_more||!Array.isArray(page.data))throw Error('政策版本或分段不匹配')
  return page.data.filter(s=>s.enabled!==false).map(s=>s.content).join('\n')
 }
 for(const {segment,score} of records.slice(0,5)){
  if(segment.document_id&&!docs.has(segment.document_id))docs.set(segment.document_id,await full(segment.document_id))
  const text=normalize(docs.get(segment.document_id)||segment.content)
  const rule=rules.find(r=>text.includes(r.id+'|')&&['policy','guidance','violation','exception','action'].every(k=>text.includes(normalize(r[k]))))
  if(!rule)throw Error('政策版本或分段不匹配')
  if(!hits.has(rule.id))hits.set(rule.id,{...rule,evidence:[...new Set(input.match(new RegExp(rule.terms,'gi'))||[])],segment_id:segment.id,document_id:segment.document_id,score})
 }
 return [...hits.values()]
}
module.exports={state,retrieve}
if(require.main===module)retrieve('美国 营养补充剂 类目准入','').then(h=>console.log('Dify 检索成功，匹配规则',h.map(r=>r.id))).catch(e=>{console.error('Dify 检索失败',e.message);process.exitCode=1})
