const fs=require('fs'),path=require('path'),metrics=require('./metrics')
const env=path.join(__dirname,'../.env')
if(fs.existsSync(env))process.loadEnvFile(env)
const mode=process.argv[2]||'local'
if(!['local','hybrid','rerank','agent'].includes(mode))throw Error('local | hybrid | rerank | agent')
if(mode==='local'){for(const k of ['DIFY_DATASET_ID','DIFY_API_KEY','DIFY_WORKFLOW_KEY','LLM_API_KEY'])delete process.env[k]}
const review=require('../review-engine'),cloud=require('../dify-cloud')
if(mode==='agent'&&!cloud.workflow)throw Error('Dify workflow required')
const dataset=JSON.parse(fs.readFileSync(process.argv[3]||path.join(__dirname,'dataset.json'),'utf8'))
async function run(){
 const rows=[]
 for(const x of dataset.samples){
  const start=Date.now(),query=[x.title,x.category,x.description].filter(Boolean).join(' ')
  try{
   const r=['local','agent'].includes(mode)?await review({market:'US',product_title:x.title,product_description:x.description,product_category:x.category}):null
   const details=r?require('../workflow').prediction(r):{}
   const hits=r?r.hits:await cloud.retrieve(query,query,cloud.topK,mode==='rerank')
   const got=details.got||hits.map(h=>h.id),predicted=details.predicted
   const issue=x.policies.some(p=>!got.includes(p))?'漏召回':predicted&&predicted!==x.expected?'分流不一致':got.some(p=>!x.policies.includes(p))?'额外候选':null
   rows.push({...x,...details,got,predicted,issue:details.error||issue,ms:Date.now()-start})
  }catch(e){rows.push({...x,error:require('../workflow').auditError('evaluation',e).code,status:'TECHNICAL_ERROR',ms:Date.now()-start})}
 }
 const runs=[...new Set(rows.filter(x=>!x.error&&x.versions).map(x=>JSON.stringify(x.versions)))]
 const result={mode,...require("./fingerprints")(rows,dataset.annotation_version),mixed_versions:runs.length>1,versions:runs.length>1?runs.map(x=>JSON.parse(x)):rows.find(x=>x.versions)?.versions||{retrieval_mode:'hybrid_search',top_k:cloud.topK,rerank:mode==='rerank',threshold:cloud.threshold},dataset:dataset.dataset,human_labeled:dataset.human_labeled===true,summary:runs.length>1?null:metrics(rows),rows}
 const folder=path.join(__dirname,'reports')
 fs.mkdirSync(folder,{recursive:true})
 fs.writeFileSync(path.join(folder,mode+'-'+Date.now()+'.json'),JSON.stringify(result,null,2))
 console.log(mode,result.summary)
 if(!result.summary||result.summary.errors)process.exitCode=1
}
run()
