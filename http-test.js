const assert=require('node:assert/strict')
for(const k of Object.keys(process.env))if(/^(LLM_|DIFY_|VISION_)/.test(k))delete process.env[k]
Object.assign(process.env,{DB_PATH:':memory:',DIFY_WORKFLOW_KEY:'fixture',DIFY_API_KEY:'mock',DIFY_DATASET_ID:'mock'})
const cloud=require('./dify-cloud'),review=require('./review-engine'),store=require('./storage')
const server=require('./server').createServer()
const rule=require('./workflow').rules.find(r=>r.id==='AD-01')
const facts={brand:[],claims:[],purpose:'',category:'',risk_keywords:[],risk_categories:[],search_query:'广告'}
const clear={decision:'PASS',risk_level:'LOW',reason:'ok',recommendation:'ok',findings:[{policy_id:rule.id,risk_category:rule.domain,policy_basis:rule.policy,evidence:['vape'],status:'CLEAR',guidance_analysis:'g',violation_analysis:'v',exception_analysis:'e'}]}
const run=cloud.run
async function test(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const post=async(path,body)=>{
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  assert.equal(r.status,200)
  return r.json()
 }
 try{
  cloud.run=async()=>({facts,judgement:clear,hits:[{...rule,evidence:[]}],workflow_version:'fixture-v1'})
  const a=await post('review',{input:'vape'})
  assert.deepEqual(a.errors,[])
  assert.equal(a.decision,'REVIEW')
  assert.deepEqual(a.retrieved_ids,['AD-01'])
  assert.deepEqual(a.missing_policy_ids,['RS-02'])
  assert.equal(a.retrieval_status,'POLICY_GAP')
  assert.ok(a.hits.some(x=>x.id==='RS-02'))
  clear.findings[0].policy_basis+=rule.violation
  assert.deepEqual((await review('vape')).errors,[])
  clear.findings[0].policy_basis+='虚构例外'
  assert.equal((await review('vape')).errors[0].code,'INVALID_CITATION')
  clear.findings[0].policy_basis=rule.policy
  cloud.run=async()=>({facts:{...facts,risk_categories:['儿童安全']},hits:[{...rule,evidence:[]}],judgement:{...clear,findings:[{...clear.findings[0],evidence:['儿童纽扣电池']}]}})
  const battery=await post('review',{input:'儿童纽扣电池'})
  assert.equal(battery.decision,'REVIEW')
  assert.equal(battery.retrieval_status,'POLICY_GAP')
  assert.deepEqual(battery.unmapped_topics,['儿童安全'])
  assert.deepEqual(battery.errors,[])
  cloud.run=async()=>({facts,judgement:clear,hits:[{...rule,evidence:[]}],workflow_version:'fixture-v1'})
  const pred=await post('evaluation/predict',{title:'vape'})
  assert.equal(pred.versions.workflow_version,'fixture-v1')
  assert.deepEqual(pred.got,['AD-01'])
  cloud.run=async()=>({facts,status:'NO_MATCH',hits:[]})
  const plain=await post('review',{input:'白毛巾'})
  assert.equal(plain.decision,'PASS')
  assert.equal(plain.retrieval_status,'NO_MATCH')
  const meta={actor:'tester',reason:'regression',input:'白毛巾'}
  let [h]=await post('strategies',{...meta,op:'edit',keyword:'白毛巾',domain:'textile',policy:'p',guidance:'g',violation:'v',exception:'e',action:'a',url:'https://example.com'})
  for(const op of ['test','publish']) [h]=await post('strategies',{...meta,op,id:h.id,version:h.version})
  const online=await post('review',meta),offline=await review('白毛巾'),sample=await post('evaluation/predict',{title:'白毛巾'})
  assert.notEqual(plain.policy_version,online.policy_version)
  for(const r of [online,offline,sample]){
   assert.equal(r.policy_version,online.policy_version)
   assert.equal(r.predicted||r.decision,'REVIEW')
  }
  assert.ok(offline.hits.some(r=>r.id===h.id))
  cloud.run=async()=>{throw Error('HTTP 502')}
  const failed=await post('evaluation/predict',{title:'vape'})
  assert.equal(failed.status,'TECHNICAL_ERROR')
  assert.equal(failed.predicted,null)
  const ev=await post('evaluation',{dataset:'test',human_labeled:true,...sample,samples:[{...sample,id:'1',title:'白毛巾',expected:'REVIEW'},{...failed,id:'2',title:'vape',expected:'BLOCK'}]})
  assert.deepEqual([ev.result.size,ev.result.errors,ev.result.total],[1,1,2])
  assert.deepEqual(ev.result.versions,sample.versions)
  assert.equal(store.analytics().total,4)
  assert.equal(store.gaps()[0].topic,'儿童安全')
  const score=(policies,annotation_version='a',error=false)=>store.evaluate({dataset:'a',model:'mock',policy_version:'1',human_labeled:true,annotation_version,samples:[{id:'1',title:'a',expected:'REVIEW',predicted:'REVIEW',policies,got:['AD-01']},{id:'2',title:'b',expected:'PASS',predicted:error?null:'PASS',error:error?'timeout':undefined}]}).result
  const base=score(['AD-01']),partial=score(['AD-01'],'a',true)
  assert.notEqual(base.fingerprint,score(['RS-02']).fingerprint)
  assert.notEqual(base.fingerprint,score(['AD-01'],'b').fingerprint)
  assert.equal(base.fingerprint,partial.fingerprint)
  assert.notEqual(base.valid_fingerprint,partial.valid_fingerprint)
  console.log('HTTP, missing policy, version parity and partial scoring OK')
 }finally{cloud.run=run;server.close()}
}
test()
