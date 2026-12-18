const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const live=process.argv.includes('--live')
if(!live){
 for(const k of Object.keys(process.env))if(/^(LLM_|DIFY_|VISION_)/.test(k))delete process.env[k]
 Object.assign(process.env,{DB_PATH:':memory:',VISION_API_URL:'https://fixture.invalid',VISION_API_KEY:'mock',VISION_MODEL:'fixture'})
}
const vision=require('../../vision'),review=require('../../review-engine')
async function run(){
 if(live&&!vision.enabled)throw Error('请先配置 VISION_API_URL、VISION_MODEL 和 VISION_API_KEY')
 const rows=[]
 for(const x of require('./cases.json')){
  const image='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,x.file)).toString('base64')
  if(!live)global.fetch=async(url,o)=>{
   assert.equal(JSON.parse(o.body).messages[1].content[1].image_url.url,image)
   const data={ocr:x.expected_text,brands:x.kind==='brand'?[x.expected_text]:[],claims:x.kind==='claim'?[x.expected_text]:[],consistency:x.expected_consistency,reason:'fixture'}
   return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(data)}}]})}
  }
  const r=await review({market:'US',product_title:x.title,product_category:'',product_description:'',image})
  const v=r.visual
  const tags=[...(v?.claims.length?['CLAIM']:[]),...(v?.brands.length?['BRAND']:[]),...(v&&v.consistency!=='MATCH'?[v.consistency]:[])]
  const text=x.expected_text?v?.ocr.toUpperCase().includes(x.expected_text):v?.ocr.trim()===''
  const policies=r.image_policy_ids
  const field=x.kind==='brand'?v?.brands.includes(x.expected_text):x.kind==='claim'?v?.claims.some(c=>c.toUpperCase().includes(x.expected_text)):true
  const passed=!r.errors.length&&text&&field&&x.expected_consistency===v?.consistency&&x.expected_tags.every(t=>tags.includes(t))&&x.expected_policies.every(id=>policies.includes(id))&&r.decision===x.expected_decision
  rows.push({...x,tags,policies,observed:v,decision:r.decision,errors:r.errors,passed:!!passed})
  if(!live){
   assert.ok(text&&field&&x.expected_tags.every(t=>tags.includes(t))&&x.expected_policies.every(id=>policies.includes(id)))
   assert.equal(r.errors.length,0)
   assert.equal(r.decision,'REVIEW') // dictionary-only fallback without a text model
  }
 }
 if(live){
  fs.mkdirSync('evaluation-results',{recursive:true})
  fs.writeFileSync('evaluation-results/vision-'+Date.now()+'.json',JSON.stringify(rows,null,2))
 }
 console.log(live?'Live vision':'Mock vision agreement (text model disabled)',rows.filter(x=>x.passed).length,'/',rows.length)
}
run()
