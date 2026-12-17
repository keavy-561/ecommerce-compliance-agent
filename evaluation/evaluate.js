const fs=require('fs'),path=require('path'),metrics=require('./metrics')
const mode=process.argv[2]||'local'
if(!['local','hybrid','rerank','agent'].includes(mode))throw Error('local | hybrid | rerank | agent')
if(mode==='local'){for(const k of ['DIFY_DATASET_ID','DIFY_API_KEY','DIFY_WORKFLOW_KEY','LLM_API_KEY'])delete process.env[k]}
const review=require('../server'),cloud=require('../dify-cloud')
const dataset=JSON.parse(fs.readFileSync(process.argv[3]||path.join(__dirname,'dataset.json'),'utf8'))
async function run(){
 const rows=[]
 for(const x of dataset.samples){
  const start=Date.now(),query=[x.title,x.category,x.description].filter(Boolean).join(' ')
  try{
   const r=['local','agent'].includes(mode)?await review({market:'US',product_title:x.title,product_description:x.description,product_category:x.category}):null
   if(r?.errors.length)throw Error(r.errors[0].code)
   const hits=r?r.hits:await cloud.retrieve(query,query,cloud.topK,mode==='rerank')
   const got=hits.map(h=>h.id),predicted=r?.decision
   const issue=x.policies.some(p=>!got.includes(p))?'漏召回':predicted&&predicted!==x.expected?'分流不一致':got.some(p=>!x.policies.includes(p))?'额外候选':null
   rows.push({...x,got,predicted,issue,ms:Date.now()-start})
  }catch(e){rows.push({...x,error:e.message,ms:Date.now()-start})}
 }
 const result={mode,topK:cloud.topK,threshold:cloud.threshold,dataset:dataset.dataset,human_labeled:dataset.human_labeled===true,summary:metrics(rows),rows}
 const folder=path.join(__dirname,'reports')
 fs.mkdirSync(folder,{recursive:true})
 fs.writeFileSync(path.join(folder,mode+'-'+Date.now()+'.json'),JSON.stringify(result,null,2))
 console.log(mode,result.summary)
 if(result.summary.errors)process.exitCode=1
}
run()
