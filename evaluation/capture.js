const fs=require('fs'),cloud=require('../dify-cloud')
const rows=require('./dataset.json').samples.concat(require('./challenge.json').samples)
if(!cloud.workflow)throw Error('DIFY_WORKFLOW_KEY required')
const folder='evaluation-results/raw'
fs.mkdirSync(folder,{recursive:true})
async function capture(){
 for(const x of rows){
 if(!/^[A-Za-z0-9-]+$/.test(x.id))throw Error('invalid id')
 const p=folder+'/'+x.id+'.json'
 if(fs.existsSync(p)||process.argv.length>2&&!process.argv.slice(2).includes(x.id))continue
 const inputs={product_title:x.title,product_description:x.description,product_category:x.category,market:'US'}
 await new Promise(resolve=>setTimeout(resolve,2000))
 const start=Date.now()
 try{
 const flow=await cloud.run(inputs,[x.title,x.description,x.category].filter(Boolean).join('\n'),'eval-'+x.id)
 fs.writeFileSync(p,JSON.stringify({inputs,flow,ms:Date.now()-start}))
 console.log(x.id,flow.judgement?.decision,flow.hits.map(h=>h.id))
 }catch(e){
  const error=require('../workflow').auditError('workflow',e).code
  fs.writeFileSync(p+'.'+Date.now()+'.error',JSON.stringify({inputs,error,ms:Date.now()-start}))
  console.log(x.id,error)
  process.exitCode=1
  if(/401|403|429|QUOTA/.test(error))return
 }
 }
}
capture()
