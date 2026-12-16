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
