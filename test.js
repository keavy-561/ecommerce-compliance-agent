const assert=require('node:assert/strict')
async function test(){
for(const m of ['', 'mock']){
process.env.LLM_API_KEY=m
delete require.cache[require.resolve('./server')]
const review=require('./server')
if(!m){
for(const [input,ids] of [['保证见效 维生素','AD-01 RS-01'],['Nike 高仿','IP-01'],['vape','RS-02'],['白毛巾','']])assert.equal((await review(input)).hits.map(x=>x.id).join(' '),ids)
}else{
let n=0
global.fetch=async(url,opts)=>{assert.equal(opts.headers.Authorization,'Bearer mock');assert.equal(JSON.parse(opts.body).messages.length,2);return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(n++?{'AD-01':'需核实'}:{product:[],claims:['三日变白','虚构'],brand:[],credentials:[],signals:[{topic:'广告功效',quote:'三日变白'}]})}}]})}}
const r=await review('三日变白')
assert.deepEqual(r.facts.claims,['三日变白']);assert.equal(r.hits[0].analysis,'需核实')
global.fetch=async()=>{throw Error()};assert.equal((await review('vape')).hits.length,1)
}}
console.log('OK')}
test()
