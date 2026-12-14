const assert=require('node:assert/strict')
async function test(){
for(const m of ['', 'mock']){
process.env.LLM_API_KEY=m
delete require.cache[require.resolve('./server')]
const review=require('./server')
if(!m){
const item={market:'US',product_title:'维生素营养补充剂',product_description:'7天彻底治愈糖尿病',product_category:'营养补充剂'}
assert.equal((await review(item)).hits.some(h=>h.mock),false)
assert.deepEqual((await review({...item,poc:true})).hits.map(h=>h.id),['AD-01','RS-01','POLICY-001'])
for(const [input,ids] of [['保证见效 维生素','AD-01 RS-01'],['Nike 高仿','IP-01'],['vape','RS-02'],['白毛巾','']])assert.equal((await review(input)).hits.map(x=>x.id).join(' '),ids)
}else{

async function simulate(input,topic,id,decision,status,quote=input){
let calls=0
global.fetch=async(url,opts)=>{
const messages=JSON.parse(opts.body).messages
const data=JSON.parse(messages[1].content)
if(calls++)assert.deepEqual(data.context.map(h=>h.id),[id])
const result=data.context?{decision,risk_level:decision==='PASS'?'LOW':'HIGH',reason:'测试',recommendation:'测试',findings:[{policy_id:id,status,evidence:[quote],guidance_analysis:'检查',violation_analysis:'核对',exception_analysis:'核对'}]}:{category:'',purpose:'',risk_keywords:[],risk_categories:[],search_query:'美国 '+topic,claims:[input,'编造'],brand:[]}
return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(result)}}]})}
}
const r=await review(input)
assert.deepEqual(r.facts.claims,[input])
assert.equal(calls,id?2:1)
return r.decision
}
assert.equal(await simulate('仅为商标研究教材','商标假冒','IP-01','PASS','CLEAR'),'PASS')
assert.equal(await simulate('vape','烟草电子烟','RS-02','BLOCK','CONFIRMED'),'BLOCK')
assert.equal(await simulate('三日变白','广告功效','AD-01','REVIEW','UNCERTAIN'),'REVIEW')
assert.equal(await simulate('vape','烟草电子烟','RS-02','BLOCK','CONFIRMED','虚构'),'REVIEW')
assert.equal(await simulate('毛巾','毛巾'),'REVIEW')
global.fetch=async()=>{throw Error()};assert.equal((await review('vape')).decision,'REVIEW')
}}
console.log('OK')}
test()
