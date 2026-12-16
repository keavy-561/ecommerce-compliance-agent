const db=require('./db')
const stmt=sql=>db.prepare(sql)
function save(r){
 db.exec('BEGIN IMMEDIATE')
 try{
  stmt('INSERT INTO reviews VALUES(?,?,?,?,?,?,?)').run(r.task_id,r.time,r.item.market,+!!r.item.poc,r.decision,+!!r.errors.length,JSON.stringify(r))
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
 return rows.map(row=>({...JSON.parse(row.result),feedback:JSON.parse(row.latest)}))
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
 return {...summary,risk:markets.reduce((n,m)=>n+m.n,0),markets,categories:group('category',risk),policies:group('policy_id','1'),mock:stmt('SELECT count(*) n FROM reviews WHERE poc=1').get().n}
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
 const ids=new Set(),cases=[],truth=[]
 let tp=0,tn=0,fp=0,fn=0,review=0,exact=0
 for(const row of samples){
  const {id,title,category='',description='',expected,predicted}=row||{}
  if(!valid(id)||ids.has(id.trim())||typeof title!=='string'||!title.trim()||typeof category!=='string'||typeof description!=='string'||![expected,predicted].every(x=>['PASS','REVIEW','BLOCK'].includes(x)))throw Error('invalid sample')
  ids.add(id.trim())
  truth.push([id.trim(),title,category,description,expected])
  if(predicted==='REVIEW')review++
  if(expected===predicted)exact++
  else cases.push({id,title,category,description,expected,predicted,type:expected==='PASS'?'FP':predicted==='PASS'?'FN':'风险分流不一致'})
  if(expected==='PASS'){if(predicted==='PASS')tn++;else fp++}
  else if(predicted==='PASS')fn++;else tp++
 }
 const size=samples.length,ratio=(a,b)=>b?a/b:null
 const fingerprint=require('node:crypto').createHash('sha256').update(JSON.stringify(truth.sort((a,b)=>a[0]<b[0]?-1:1))).digest('hex')
 const result={model,policy_version,human_labeled,size,fingerprint,tp,tn,fp,fn,review,
  precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),accuracy:(tp+tn)/size,f1:ratio(2*tp,2*tp+fp+fn),
  fpr:ratio(fp,fp+tn),fnr:ratio(fn,fn+tp),exact:exact/size,cases,
  samples:samples.map(({id,title,category,description,expected,predicted})=>({id,title,category,description,expected,predicted}))}
 saveEvaluation(dataset,result)
 return evaluation()
}
function comparisons(){
 return stmt("SELECT id,dataset,created_at,json_remove(result,'$.samples','$.cases') AS metrics FROM evaluation_runs ORDER BY id DESC LIMIT 100").all().map(({metrics,...r})=>({...r,...JSON.parse(metrics)}))
}
module.exports.evaluate=evaluate
module.exports.comparisons=comparisons
