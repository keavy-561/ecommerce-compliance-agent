// Replay only public synthetic captures. No network, business DB or secrets.
const fs=require('fs'),path=require('path'),metrics=require('./metrics')
for(const k of Object.keys(process.env))if(/^(LLM_|VISION_|DIFY_)/.test(k))delete process.env[k]
Object.assign(process.env,{DIFY_WORKFLOW_KEY:'replay',DIFY_API_KEY:'replay',DIFY_DATASET_ID:'replay',DB_PATH:':memory:'})
global.fetch=()=>{throw Error('network disabled')}
const root=path.resolve(process.argv[2]||'.')
const cloud=require(path.join(root,'dify-cloud.js')),review=require(path.join(root,'server.js'))
const policies=require(path.join(root,'workflow.js')).rules
const folder='evaluation-results/raw/'
async function replay(data){
 const rows=[]
 for(const x of data.samples){
  const file=folder+x.id+'.json'
  if(!fs.existsSync(file)){rows.push({...x,error:'NO_VALID_RUN'});continue}
  const {inputs,flow,ms}=JSON.parse(fs.readFileSync(file))
  if(inputs.product_title!==x.title||inputs.product_category!==x.category||inputs.product_description!==x.description)throw Error('Input changed '+x.id)
  cloud.run=async()=>({...flow,hits:flow.hits.map(h=>{
   const current=policies.find(r=>r.id===h.id)
   if(!current||current.policy!==h.policy)throw Error('policy changed')
   return {...current,evidence:[...new Set(Object.values(inputs).join(' ').match(new RegExp(current.terms,'gi'))||[])]}
  })})
  const r=await review(inputs)
  rows.push({...x,ms,got:flow.hits.map(h=>h.id),raw:flow.judgement?.decision,predicted:r.errors.length?null:r.decision,error:r.errors[0]?.code,
   versions:r.retrieval_status?require(path.join(root,'workflow.js')).prediction(r).versions:undefined,status:r.retrieval_status,missing:r.missing_policy_ids,run:flow.run_id,version:flow.workflow_version,policy_version:r.policy_version})
 }
 console.log(data.dataset,metrics(rows))
 fs.writeFileSync('evaluation-results/'+data.dataset+'-'+(process.argv[3]||'current')+'.json',JSON.stringify(rows,null,2))
}
async function main(){for(const data of [require('./dataset.json'),require('./challenge.json')])await replay(data)}
main()
