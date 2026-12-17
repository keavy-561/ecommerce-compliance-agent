function metrics(rows){
 const valid=rows.filter(r=>!r.error),targets=valid.filter(r=>r.policies.length)
 const ratio=(a,b)=>b?a/b:null
 const judged=valid.filter(r=>r.predicted)
 const count=fn=>judged.filter(fn).length
 const tp=count(r=>r.expected!=='PASS'&&r.predicted!=='PASS'),tn=count(r=>r.expected==='PASS'&&r.predicted==='PASS')
 const fp=count(r=>r.expected==='PASS'&&r.predicted!=='PASS'),fn=count(r=>r.expected!=='PASS'&&r.predicted==='PASS')
 return {total:rows.length,errors:rows.length-valid.length,targets:targets.length,
 policyRecall:ratio(targets.filter(r=>r.policies.every(p=>r.got.includes(p))).length,targets.length),
 extra:valid.reduce((n,r)=>n+r.got.filter(p=>!r.policies.includes(p)).length,0),
 avgMs:ratio(valid.reduce((n,r)=>n+r.ms,0),valid.length),
 decisions:judged.length,confusion:judged.length?{tp,tn,fp,fn}:null,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),accuracy:ratio(tp+tn,judged.length),f1:ratio(2*tp,2*tp+fp+fn),
 reviewRate:ratio(count(r=>r.predicted==='REVIEW'),judged.length),exact:ratio(count(r=>r.predicted===r.expected),judged.length)}
}
module.exports=metrics
