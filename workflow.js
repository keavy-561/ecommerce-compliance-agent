const fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'dify')
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n/g,'\n').trim()
const aliases=JSON.parse(read('aliases.json'))
const ids=new Set()
function load(folder){
 return fs.readdirSync(path.join(root,folder)).filter(n=>n.endsWith('.md')).sort().map(name=>{
  const file=folder+'/'+name, text=read(file)
  const [,id,domain]=text.match(/^# ([A-Z]+-\d+) \| (.+)$/m)||[]
  const [,source,url]=text.match(/^美国 US · TikTok Shop · (.+?)(?: · (https:\/\/\S+))?$/m)||[]
  const keywords=text.match(/^检索词 · (.+)$/m)?.[1].trim().split(/\s+/)
  const mock=folder==='mock'
  if(!id||ids.has(id)||name!==id+'.md'||!source||(!mock&&!url)||!keywords?.[0])throw Error('检查规则编号、来源和检索词 '+file)
  ids.add(id)
  const fields={}
  for(const match of text.matchAll(/^\*\*(Policy|Guidance|Violation|Exception|Action) [^*\n]+\*\*[ \t　]*([\s\S]*?)(?=^\*\*|^检索词 · )/gm)){
   const k=match[1].toLowerCase()
   if(fields[k]||!match[2].trim())throw Error('检查字段 '+file)
   fields[k]=match[2].trim()
  }
  if(Object.keys(fields).length!==5)throw Error('规则缺少五项字段 '+file)
  const terms=[aliases[id],...keywords.map(x=>x.replace(/[.*+?^$()|[\]\\]/g,'\\$&'))].filter(Boolean).join('|')
  new RegExp(terms,'i')
  return {id,domain,source,url,...require("./dify/metadata.json")[id],...fields,topic:keywords[0],terms,mock,file:'dify/'+file}
 })
}
// Only the JSON Schema keywords used by the two bundled contracts.
function validate(s,x){
 if(s.enum&&!s.enum.includes(x))throw Error('enum')
 if(s.type==='string'&&(typeof x!=='string'||x.trim().length<(s.minLength||0)))throw Error('string')
 if(s.type==='array'){
  if(!Array.isArray(x))throw Error('array')
  x.forEach(v=>validate(s.items,v))
 }
 if(s.type==='object'){
  if(!x||typeof x!=='object'||Array.isArray(x)||s.required.some(k=>!Object.hasOwn(x,k)))throw Error('required')
  for(const [k,v] of Object.entries(x)){
   if(Object.hasOwn(s.properties,k))validate(s.properties[k],v)
   else if(s.additionalProperties===false)throw Error('additional')
  }
 }
}
function node(promptFile,schemaFile){
 const schema=JSON.parse(read(schemaFile))
 const prompt=read(promptFile)+'\n严格遵守 JSON Schema：'+JSON.stringify(schema)
 return {prompt,check:x=>validate(schema,x)}
}
module.exports={rules:load('policies'),mocks:load('mock'),extract:node('prompt.txt','schema.json'),judge:node('judge.txt','judge-schema.json')}
const {createHash,randomUUID}=require('node:crypto')
module.exports.startAudit=function(library,model){
 const policy_version=createHash('sha256').update(JSON.stringify(library)).digest('hex').slice(0,16)
 return {prompt_version:createHash('sha256').update(module.exports.extract.prompt+module.exports.judge.prompt).digest('hex').slice(0,12),task_id:randomUUID(),policy_version,model,started_at:new Date().toISOString(),errors:[]}
}
module.exports.auditError=function(stage,e){
 const message=String(e.message)
 const kind=stage==='retrieval'?'DIFY':stage==='evidence'?'EVIDENCE':stage.endsWith('_schema')||e instanceof SyntaxError?'SCHEMA':'MODEL'
 const code=/^HTTP [0-9]{3}$/.test(message)?message:
  ['MODEL_QUOTA','政策版本或分段不匹配','配置不完整','响应格式错误'].includes(message)?message:
  e.name==='TimeoutError'?'TIMEOUT':kind==='SCHEMA'?'INVALID_OUTPUT':kind==='EVIDENCE'?'INVALID_CITATION':'REQUEST_FAILED'
 return {stage,kind,code}
}

// Cloud versions must refer to the published app, never the local template.
module.exports.versions=function(remote,cloud,model,audit){
 const e=process.env
 if(remote)return {
  model_version:e.DIFY_MODEL_VERSION||'unknown',prompt_version:e.DIFY_PROMPT_VERSION||'unknown',
  workflow_version:e.DIFY_WORKFLOW_VERSION||'unknown',retrieval_mode:e.DIFY_WORKFLOW_RETRIEVAL_MODE||'unknown',
  top_k:Number(e.DIFY_WORKFLOW_TOP_K)||null,
  rerank:['true','false'].includes(e.DIFY_WORKFLOW_RERANK)?e.DIFY_WORKFLOW_RERANK==='true':null,
  threshold:e.DIFY_WORKFLOW_THRESHOLD?.trim()?Number(e.DIFY_WORKFLOW_THRESHOLD):null,config_source:'operator'
 }
 const db=cloud.state!=='未配置'
 return {model_version:model||'dictionary',prompt_version:model?audit.prompt_version:null,workflow_version:'engine-0.9',
 retrieval_mode:db?'hybrid_search':'keyword',top_k:db?cloud.topK:5,rerank:db&&cloud.rerank,threshold:db?cloud.threshold:null,config_source:'runtime'}
}
module.exports.prediction=function(r){
 const versions=Object.fromEntries(['model_version','prompt_version','workflow_version','policy_version','retrieval_mode','top_k','rerank','threshold','config_source'].map(k=>[k,r[k]]))
 return {...versions,versions,model:r.model||'dictionary',got:r.retrieved_ids,missing:r.missing_policy_ids,
  status:r.retrieval_status,workflow_run_id:r.workflow_run_id,predicted:r.errors.length?null:r.decision,
  error:r.errors[0]?.code,reason:r.reason}
}
