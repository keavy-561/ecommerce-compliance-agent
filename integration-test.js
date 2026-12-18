const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
for(const k of Object.keys(process.env))if(/^(LLM_|DIFY_|VISION_)/.test(k))delete process.env[k]
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'audit-test-'))
process.env.DB_PATH=path.join(dir,'test.sqlite')
Object.assign(process.env,{VISION_API_KEY:'fake',VISION_MODEL:'fixture',VISION_API_URL:'https://vision.invalid/test'})
const store=require('./storage'),review=require('./server')
async function run(){
 global.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({ocr:'治愈糖尿病',brands:[],claims:['治愈糖尿病'],consistency:'MISMATCH',reason:'包装含治疗承诺'})}}]})})
 const input={market:'US',product_title:'白毛巾',product_category:'',product_description:''}
 assert.equal((await review(input)).decision,'PASS')
 assert.equal((await review({...input,product_description:'未知成分'})).decision,'REVIEW')
 const r=await review({...input,image:'data:image/png;base64,iVBORw0KGgo='})
 assert.equal(r.decision,'REVIEW')
 assert.ok(r.hits.some(h=>h.id==='AD-01'))
 assert.ok(!JSON.stringify(r).includes('base64'))
 assert.ok(!r.input.includes('治愈'))
 assert.equal(r.facts.claims.length,0)
 assert.ok(r.evidence_records.some(x=>x.source==='image_ocr'&&x.verification_status==='unverified'))
 assert.ok(!r.evidence.length)
 for(let n=0;n<51;n++)store.save(await review({...input,demo:n===0}))
 assert.equal(store.history(null).length,50)
 assert.equal(store.history(null,50).length,1)
 assert.equal(store.analytics().total,50)
 const task_id=store.history(null)[0].task_id
 store.feedback({task_id,reason:'test',decision:'BLOCK'})
 assert.equal(store.history(task_id)[0].disagreement,true)
 const meta={actor:'test',reason:'test'}
 let [h]=store.change({...meta,op:'edit',keyword:'样本',domain:'测试',url:'https://example.com',policy:'p',guidance:'g',violation:'v',exception:'e',action:'a'})
 for(const samples of [{negative:'电子烟收纳盒'},{example:'不含电子烟'}]){
  const draft={...meta,op:'edit',keyword:'电子烟',domain:'测试',url:'https://example.com',policy:'p',guidance:'g',violation:'v',exception:'e',action:'a'}
  ;[h]=store.change({...draft,id:h.id,version:h.version})
  ;[h]=store.change({...meta,op:'test',id:h.id,version:h.version,input:'电子烟',...samples})
  assert.deepEqual(h.tests.map(t=>t.passed),[true,false])
  assert.throws(()=>store.change({...meta,op:'publish',id:h.id,version:h.version,tests:[]}),/测试未通过/)
  assert.ok(!store.strategies()[0].live)
 }
 ;[h]=store.change({...meta,...h.history.at(-1).rule,op:'edit',id:h.id,version:h.version,keyword:'样本'})
 const target=h.version+2
 for(const op of ['test','publish','disable','rollback']){
  ;[h]=store.change({...meta,op,id:h.id,version:h.version,input:'样本',negative:'白毛巾',target})
  if(op==='test')assert.deepEqual(h.tests.map(t=>t.passed),[true,true])
  assert.equal(!!h.live,op==='publish')
 }
 assert.equal(h.status,'Draft')
 ;[h]=store.change({...meta,op:'test',input:'样本',id:h.id,version:h.version})
 ;[h]=store.change({...meta,op:'publish',id:h.id,version:h.version})
 const published=h.live
 ;[h]=store.change({...meta,...published,op:'edit',id:h.id,version:h.version,keyword:'电子烟'})
 ;[h]=store.change({...meta,op:'test',id:h.id,version:h.version,input:'电子烟',negative:'电子烟收纳盒',example:'不含电子烟'})
 assert.deepEqual(h.tests.map(t=>t.passed),[true,false,false])
 assert.throws(()=>store.change({...meta,op:'publish',id:h.id,version:h.version}),/测试未通过/)
 assert.deepEqual(store.strategies()[0].live,published)
 assert.throws(()=>store.save(store.history(task_id)[0]))
 require('./db').close()
 assert.equal(require('node:child_process').execFileSync(process.execPath,['-e',"console.log(require('./storage').history('"+task_id+"')[0].final_decision)"],{cwd:__dirname,encoding:'utf8'}).trim(),'BLOCK')
 fs.unlinkSync(process.env.DB_PATH);fs.rmdirSync(dir)
 console.log('SQLite, pagination, feedback, vision and strategy tests OK')
}
run()
