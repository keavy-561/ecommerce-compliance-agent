const db=require('./db')
const stmt=sql=>db.prepare(sql)
function save(r){
 db.exec('BEGIN IMMEDIATE')
 try{
  stmt('INSERT INTO reviews VALUES(?,?,?,?,?,?,?)').run(r.task_id,r.time,r.item.market,+(r.item.poc||r.item.demo?1:0),r.decision,+!!r.errors.length,JSON.stringify(r))
  const insert=stmt('INSERT INTO review_findings VALUES(?,?,?,?,?)')
  for(const h of r.hits){
   const f=r.findings.find(x=>x.policy_id===h.id)
   insert.run(r.task_id,h.id,h.domain,f?.status||'RETRIEVED',JSON.stringify({hit:h,finding:f}))
  }
  db.exec('COMMIT')
  return r
 }catch(e){db.exec('ROLLBACK');throw e}
}
function history(id,offset=0){
 const rows=stmt('SELECT result, (SELECT json_object(\'decision\',decision,\'reason\',reason,\'time\',created_at) FROM feedback f WHERE f.task_id=r.task_id ORDER BY id DESC LIMIT 1) AS latest FROM reviews r WHERE (? IS NULL OR task_id=?) ORDER BY created_at DESC,rowid DESC LIMIT 50 OFFSET ?').all(id,id,offset)
 return rows.map(row=>{
  const r=JSON.parse(row.result),feedback=JSON.parse(row.latest)
  return {...r,feedback,ai_decision:r.decision,human_decision:feedback?.decision||null,final_decision:feedback?.decision||r.decision,disagreement:!!feedback&&feedback.decision!==r.decision}
 })
}
function feedback({task_id,decision,reason}){
 if(typeof task_id!=='string'||!['PASS','REVIEW','BLOCK'].includes(decision)||typeof reason!=='string'||!reason.trim()||reason.length>2000||!stmt('SELECT 1 FROM reviews WHERE task_id=?').get(task_id))throw Error('invalid feedback')
 const time=new Date().toISOString()
 stmt('INSERT INTO feedback(task_id,decision,reason,created_at) VALUES(?,?,?,?)').run(task_id,decision,reason.trim(),time)
 return {time,decision,reason:reason.trim()}
}
function analytics(){
 const summary=stmt("SELECT count(*) total,count(*) FILTER(WHERE decision='REVIEW') manual,count(*) FILTER(WHERE failed=1) failed,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM feedback f WHERE f.task_id=r.task_id)) labeled FROM reviews r WHERE poc=0").get()
 const group=(field,where)=>stmt("SELECT "+field+" AS label,count(DISTINCT r.task_id) AS n FROM reviews r JOIN review_findings f USING(task_id) WHERE r.poc=0 AND "+where+" GROUP BY "+field+" ORDER BY n DESC").all()
 const risk="f.status='CONFIRMED'"
 const markets=group('market',risk)
 const timing=stmt("SELECT avg(json_extract(result,'$.elapsed_ms')) elapsed, avg(json_extract(result,'$.retrieval_ms')) retrieval FROM reviews WHERE poc=0").get()
 const queue=stmt("WITH q AS (SELECT decision ai,(SELECT decision FROM feedback WHERE task_id=r.task_id ORDER BY id DESC LIMIT 1) human FROM reviews r WHERE poc=0) SELECT count(*) FILTER(WHERE coalesce(human,ai)='REVIEW') pending,count(*) FILTER(WHERE human!=ai) conflicts FROM q").get()
 return {...timing,...queue,...summary,risk:markets.reduce((n,m)=>n+m.n,0),markets,categories:group('category',risk),policies:group('policy_id','1'),mock:stmt('SELECT count(*) n FROM reviews WHERE poc=1').get().n}
}
function evaluation(){
 const run=stmt('SELECT * FROM evaluation_runs ORDER BY id DESC LIMIT 1').get()
 return run?{...run,result:JSON.parse(run.result)}:null
}
function saveEvaluation(dataset,result){
 if(!dataset||result?.human_labeled!==true||!Number.isInteger(result.size)||result.size<=0)throw Error('需要人工标注评测集')
 stmt('INSERT INTO evaluation_runs(dataset,created_at,result) VALUES(?,?,?)').run(dataset,new Date().toISOString(),JSON.stringify(result))
}
module.exports={save,history,feedback,analytics,evaluation,saveEvaluation}
function evaluate(data){
 const {dataset,model,policy_version,human_labeled,samples}=data||{}
 const valid=s=>typeof s==='string'&&s.trim()&&s.length<=160
 if(![dataset,model,policy_version].every(valid)||human_labeled!==true||!Array.isArray(samples)||samples.length<1||samples.length>2000)throw Error('invalid dataset')
 const ids=new Set(),cases=[],truth=[],failed=[]
 const annotation_version=data.annotation_version??'unspecified'
 if(!valid(annotation_version))throw Error('invalid dataset')
 const versions={}
 for(const k of ['model_version','prompt_version','workflow_version','policy_version','retrieval_mode','top_k','rerank','threshold','config_source']){
  const v=data.versions?.[k]??data[k]??null
  if(v!==null&&!['boolean','number','string'].includes(typeof v))throw Error('invalid dataset')
  versions[k]=v
 }
 if(versions.policy_version!==policy_version)throw Error('invalid dataset')
 let tp=0,tn=0,fp=0,fn=0,review=0,exact=0
 for(const row of samples){
  const {id,title,category='',description='',expected,predicted}=row||{}
  if(!valid(id)||ids.has(id.trim())||typeof title!=='string'||!title.trim()||typeof category!=='string'||typeof description!=='string'||!(row.error?[expected]:[expected,predicted]).every(x=>['PASS','REVIEW','BLOCK'].includes(x)))throw Error('invalid sample')
  ids.add(id.trim())
  const policies=row.policies??[]
  if(!Array.isArray(policies)||!policies.every(valid))throw Error('invalid sample')
  if(row.error){
   if(typeof row.error!=='string'||row.predicted!=null)throw Error('invalid sample')
   failed.push({id,error:row.error.slice(0,120)})
   continue
  }
  truth.push(id)
  if(predicted==='REVIEW')review++
  if(expected===predicted)exact++
  else cases.push({id,title,category,description,expected,predicted,type:expected==='PASS'?'FP':predicted==='PASS'?'FN':'风险分流不一致'})
  if(expected==='PASS'){if(predicted==='PASS')tn++;else fp++}
  else if(predicted==='PASS')fn++;else tp++
 }
 const size=truth.length,ratio=(a,b)=>b?a/b:null
 if(!size)throw Error('invalid dataset')
 const {dataset_fingerprint:fingerprint,valid_fingerprint}=require('./evaluation/fingerprints')(samples,annotation_version)
 const targets=samples.filter(x=>!x.error&&Array.isArray(x.policies)&&x.policies.length&&Array.isArray(x.got))
 const policyRecall=targets.length?targets.filter(x=>x.policies.every(p=>x.got.includes(p))).length/targets.length:null
 const result={...versions,versions,failed,total:samples.length,errors:failed.length,policyRecall,reviewRate:review/size,model,policy_version,human_labeled,size,fingerprint,dataset_fingerprint:fingerprint,valid_fingerprint,annotation_version,tp,tn,fp,fn,review,
  precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),accuracy:(tp+tn)/size,f1:ratio(2*tp,2*tp+fp+fn),
  fpr:ratio(fp,fp+tn),fnr:ratio(fn,fn+tp),exact:exact/size,cases,
  samples:samples.map(({id,title,category,description,expected,predicted,policies,got,error,status,workflow_run_id,missing})=>({id,title,category,description,expected,predicted,policies,got,error,status,workflow_run_id,missing}))}
 saveEvaluation(dataset,result)
 return evaluation()
}
function comparisons(){
 return stmt("SELECT id,dataset,created_at,json_remove(result,'$.samples','$.cases') AS metrics FROM evaluation_runs ORDER BY id DESC LIMIT 100").all().map(({metrics,...r})=>({...r,...JSON.parse(metrics)}))
}
module.exports.evaluate=evaluate
module.exports.comparisons=comparisons
function strategies(){
 const result=new Map()
 for(const row of stmt('SELECT * FROM strategy_events ORDER BY rowid').all()){
  const history=result.get(row.id)?.history||[]
  const {snapshot,...meta}=row
  const rule=JSON.parse(snapshot)
  history.push({...meta,rule})
  const live=['Published','Disabled'].includes(row.status)?row.status==='Published'?{...rule,id:row.id,version:row.version,effective:row.created}:null:result.get(row.id)?.live
  result.set(row.id,{...rule,...meta,history,live})
 }
 return [...result.values()].reverse()
}
function change(data){
 const {actor,reason,op,id,version}=data
 const valid=x=>typeof x==='string'&&x.trim()&&x.length<2000
 if(!valid(actor)||!valid(reason))throw Error('需要操作人和原因')
 const old=strategies().find(x=>x.id===id)
 if(id&&(!old||old.version!==version))throw Error('版本已变更')
 let rule=old?.history.at(-1).rule,status
 if(op==='edit'){
  rule=Object.fromEntries(['domain','policy','guidance','violation','exception','action','url','keyword'].map(k=>[k,data[k]]))
  if(!Object.values(rule).every(valid)||new URL(rule.url).protocol!=='https:')throw Error('请填写五项和 HTTPS 来源')
  Object.assign(rule,{market:'US',platform:'TikTok Shop',requires_human_review:true})
  status='Draft'
 }else if(op==='test'&&old?.status==='Draft'&&valid(data.input)&&data.input.toLowerCase().includes(rule.keyword.toLowerCase())){
  status='Pending Review'
  const tests=[]
  for(const [kind,value,expected] of [['正样本',data.input,true],['负样本',data.negative,false],['例外样本',data.example,false]]){
   if(kind!=='正样本'&&!value)continue
   if(!valid(value)||kind==='例外样本'&&!value.toLowerCase().includes(rule.keyword.toLowerCase()))throw Error('检查测试文本')
   const hit=value.toLowerCase().includes(rule.keyword.toLowerCase())
   tests.push({kind,value,expected,hit,passed:hit===expected})
  }
  rule={...rule,test:data.input,tests}
 }else if(op==='publish'&&old?.status==='Pending Review'){
  if(!rule.tests?.some(t=>t.kind==='正样本')||!rule.tests.every(t=>t.passed===true))
   throw Error('策略测试未通过，请调整草稿并重新测试后发布')
  status='Published'
 }
 else if(op==='disable'&&old?.live){rule=old.history.find(h=>h.version===old.live.version).rule;status='Disabled'}
 else if(op==='rollback'&&old){
  rule=old.history.find(x=>x.version===data.target&&x.status==='Published')?.rule
  if(!rule)throw Error('无该版本')
  status='Draft'
 }else throw Error('操作不适用')
 stmt('INSERT INTO strategy_events VALUES(?,?,?,?,?,?,?)').run(id||'LOCAL-'+require('node:crypto').randomUUID().slice(0,8),(version||0)+1,status,actor,reason,JSON.stringify(rule),new Date().toISOString())
 return strategies()
}
module.exports.strategies=strategies
module.exports.change=change

module.exports.gaps=()=>stmt("SELECT j.value AS topic,count(DISTINCT r.task_id) AS n,max(r.created_at) AS latest FROM reviews r,json_each(r.result,'$.unmapped_topics') j WHERE r.poc=0 AND r.failed=0 GROUP BY j.value ORDER BY n DESC LIMIT 50").all()
