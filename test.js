process.env.DB_PATH=':memory:'
delete process.env.DIFY_WORKFLOW_KEY
delete process.env.DIFY_DATASET_ID
delete process.env.DIFY_API_KEY
const assert=require('node:assert/strict')
async function test(){
const w=require('./workflow')
assert.equal(w.rules.length,18)
for(const rule of w.rules){
 assert.ok(rule.scope&&rule.risk_level&&rule.evidence_required)
 assert.ok(Object.hasOwn(rule,'effective_date'))
}
assert.throws(()=>w.extract.check({search_query:'缺字段'}))
assert.throws(()=>w.judge.check({decision:'PASS',risk_level:'LOW',reason:'x',recommendation:'x',findings:[{}]}))
for(const h of [...w.rules,...w.mocks]){
 assert.ok(require('fs').readFileSync(require('path').join(__dirname,h.file),'utf8').includes(h.action))
 assert.ok(h.mock||h.url.startsWith('https://'))
}
for(const m of ['', 'mock']){
process.env.LLM_API_KEY=m
delete require.cache[require.resolve('./review-engine')]
const review=require('./review-engine')
if(!m){
const item={market:'US',product_title:'维生素营养补充剂',product_description:'7天彻底治愈糖尿病',product_category:'营养补充剂'}
assert.equal((await review(item)).hits.some(h=>h.mock),false)
assert.deepEqual((await review({...item,poc:true})).hits.map(h=>h.id),['AD-01','AD-03','RS-01','POLICY-001'])
for(const [input,ids] of [['保证见效 维生素','AD-01 RS-01'],['Nike 高仿','IP-01'],['vape','RS-02'],['白毛巾','']])assert.equal((await review(input)).hits.map(x=>x.id).join(' '),ids)
}else{

async function simulate(input,topic,id,decision,status,quote=input,wrong=false,exception="已排除例外"){
let calls=0
global.fetch=async(url,opts)=>{
const messages=JSON.parse(opts.body).messages
const data=JSON.parse(messages[1].content)
if(calls++)assert.deepEqual(data.context.map(h=>h.id),[id])
const result=data.context?{decision,risk_level:decision==='PASS'?'LOW':'HIGH',reason:'测试',recommendation:'测试',findings:[{policy_id:id,policy_basis:wrong?"错误引用":data.context[0].policy,risk_category:data.context[0].domain,status,evidence:[quote],guidance_analysis:'检查',violation_analysis:'核对',exception_analysis:exception}]}:{category:'',purpose:'',risk_keywords:[],risk_categories:[],search_query:'美国 '+topic,claims:[input,'编造'],brand:[]}
return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(result)}}]})}
}
const r=await review(input)
assert.deepEqual(r.facts.claims,[input])
assert.equal(calls,id?2:1)
return r.decision
}
assert.equal(await simulate('仅为商标研究教材','商标假冒','IP-01','PASS','CLEAR'),'PASS')
assert.equal(await simulate('vape','烟草电子烟','RS-02','BLOCK','CONFIRMED'),'BLOCK')
for(const decision of ['BLOCK','REVIEW']){
 for(const [title,quote] of [['电子烟收纳盒','电子烟'],['电子烟收纳盒','电子烟收纳盒'],['不含电子烟','电子烟'],['一次性电子烟','电子烟']])
  assert.equal(await simulate(title,'烟草电子烟','RS-02',decision,'CONFIRMED',quote),'REVIEW')
 assert.equal(await simulate('电子烟','烟草电子烟','RS-02',decision,'CONFIRMED','电子烟',false,'例外待核实'),'REVIEW')
 assert.equal(await simulate('电子烟','烟草电子烟','RS-02',decision,'CONFIRMED'),'BLOCK')
}
assert.equal(await simulate('三日变白','广告功效','AD-01','REVIEW','UNCERTAIN'),'REVIEW')
assert.equal(await simulate('vape','烟草电子烟','RS-02','BLOCK','CONFIRMED','虚构'),'REVIEW')
assert.equal(await simulate('vape','烟草电子烟','RS-02','BLOCK','CONFIRMED','vape',true),'REVIEW')
assert.equal(await simulate('毛巾','毛巾'),'REVIEW')
global.fetch=async()=>{throw Error()};assert.equal((await review('vape')).decision,'REVIEW')
}}
console.log('OK')}
test()
