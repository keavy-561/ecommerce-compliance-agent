const e=process.env,fs=require('fs')
async function api(path,body){
 const r=await fetch('https://api.dify.ai/v1/datasets'+path,{headers:{Authorization:'Bearer '+e.DIFY_API_KEY,'Content-Type':'application/json'},method:body?'POST':'GET',body:JSON.stringify(body)})
 const x=await r.json()
 if(!r.ok)throw Error(r.status+' '+x.code+' '+String(x.message).slice(0,100))
 return x
}
async function run(){

 const src=await api('/'+e.DIFY_DATASET_ID)
 if(src.name!=='agent')throw Error('unexpected source')
 const d=src
 const p='/'+d.id
 const docs=async()=> (await api(p+'/documents?limit=100')).data
 const old=await docs()
 if(process.argv.includes("--upload"))for(const rule of require('./workflow').rules){
 const name=rule.id+'.md'
 if(old.some(x=>x.name===name))continue
 await new Promise(resolve=>setTimeout(resolve,6500))
 await api(p+'/document/create-by-text',{name,text:fs.readFileSync(rule.file,'utf8'),indexing_technique:'high_quality',process_rule:{mode:'custom',rules:{pre_processing_rules:[],segmentation:{separator:'---END---',max_tokens:1024}}}})
 console.log(name)
 }
 if(process.argv.includes('--upload'))await new Promise(resolve=>setTimeout(resolve,6000))
 console.log((await docs()).map(x=>[x.name,x.indexing_status]))
}
run()
