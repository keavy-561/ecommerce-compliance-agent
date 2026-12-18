const assert=require('node:assert/strict')
process.env.DB_PATH=':memory:'
process.env.DIFY_WORKFLOW_KEY='mock'
process.env.DIFY_DATASET_ID='test'
process.env.DIFY_API_KEY='mock'
const cloud=require('./dify-cloud'),review=require('./server'),store=require('./storage')
const {rules}=require('./workflow')
const fs=require('node:fs')
async function test(){
 const rule=rules.find(h=>h.id==='RS-02')
 const chunks=fs.readFileSync(__dirname+'/'+rule.file,'utf8').trim().split(/\r?\n\s*\n/).map((content,i)=>({content,id:'s'+i,position:i}))
 const hit={segment:{...chunks[0],document_id:'d1'},score:.8}
 let mismatch=false,fail=false,calls=[]
 const facts={category:'',brand:[],purpose:'',claims:[],risk_keywords:['vape'],risk_categories:[rule.topic],search_query:'vape'}
 const judgement={decision:'BLOCK',risk_level:'HIGH',reason:'测试',recommendation:'测试',findings:[{policy_id:rule.id,policy_basis:rule.policy,risk_category:rule.domain,status:'CONFIRMED',evidence:['vape'],guidance_analysis:'测试',violation_analysis:'测试',exception_analysis:'无适用例外'}]}
 let emptyStatus, prefix=""
 global.fetch=async(url,o)=>{
  calls.push(url)
  const ok=x=>({ok:true,json:async()=>x})
  if(url.endsWith('/workflows/run')){
   if(!emptyStatus)assert.equal(JSON.parse(o.body).inputs.product_title,'vape')
   if(emptyStatus)return ok({workflow_run_id:'wr',data:{status:'succeeded',outputs:{match_status:emptyStatus,match_facts:JSON.stringify({...facts,risk_keywords:[],risk_categories:[],search_query:'普通商品'})}}})
   if(fail)return {ok:false,status:502}
   return ok({workflow_run_id:'wr',data:{status:'succeeded',outputs:{[prefix+'facts']:facts,[prefix+'judgement']:judgement,[prefix+'chunks']:[{metadata:{document_id:'d1',segment_id:'s0'},content:chunks[0].content}]}}})
  }
  if(url.endsWith('/retrieve'))return ok({records:[hit,hit]})
  const page=Number(new URL(url).searchParams.get('page'))
  assert.ok([1,2].includes(page))
  const data=page===1?chunks.slice(0,5):chunks.slice(4)
  if(mismatch&&page===2)data[1]={...data[1],content:'修改后的规则'}
  return ok({page,total:chunks.length,data,has_more:page===1})
 }
 assert.equal((await cloud.retrieve('vape','vape')).length,1)
 assert.equal(calls.length,3)
 mismatch=true
 await assert.rejects(cloud.retrieve('vape','vape'),/分段/)
 mismatch=false
 const r=await review('vape')
 assert.equal(r.workflow_run_id,'wr')
 assert.equal(r.decision,'BLOCK')
 judgement.findings[0].evidence=['product_title=vape','market=US']
 assert.deepEqual((await review('vape')).findings[0].evidence,['vape'])
 for(const bad of ['market=US','market=CA','product_category=vape','product_title=fake','product_title=']){
  judgement.findings[0].evidence=[bad]
  assert.equal((await review('vape')).decision,'REVIEW')
 }
 judgement.findings[0].evidence=['vape']
 for(const decision of ['BLOCK','REVIEW']){
  prefix=decision.toLowerCase()+'_'
  judgement.decision=decision
  const result=await cloud.run({product_title:'vape'},'vape','test')
  assert.equal(result.judgement.decision,decision)
  assert.deepEqual(result.facts,facts)
 }
 emptyStatus='NO_MATCH'
 assert.equal((await review('白毛巾')).retrieval_status,'NO_MATCH')
 assert.equal((await review('vape')).retrieval_status,'POLICY_GAP')
 emptyStatus='POLICY_GAP'
 assert.equal((await review('白毛巾')).decision,'REVIEW')
 emptyStatus=null
 fail=true
 const bad=await review('vape')
 assert.equal(bad.decision,'REVIEW')
 assert.equal(bad.errors[0].kind,'WORKFLOW')
 const d={model:'test',dataset:'fixture',policy_version:'1',human_labeled:true,samples:['PASS','PASS','BLOCK','BLOCK','BLOCK'].map((expected,i)=>({id:String(i),title:'样本'+i,expected,predicted:['PASS','BLOCK','PASS','REVIEW','BLOCK'][i]}))}
 const a=store.evaluate(d).result
 assert.deepEqual([a.tp,a.tn,a.fp,a.fn,a.accuracy,a.exact],[2,1,1,1,.6,.4])
 assert.equal(a.f1,2/3)
 assert.throws(()=>store.evaluate({...d,human_labeled:false}))
 assert.equal(store.evaluate({...d,model:'test2',samples:d.samples.reverse()}).result.fingerprint,a.fingerprint)
 assert.equal(store.comparisons().length,2)
 assert.equal(store.analytics().total,0)
 console.log('pagination, mismatch, workflow, fallback and metrics OK')
}
test()
