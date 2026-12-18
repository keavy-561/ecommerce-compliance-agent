const {createHash}=require('node:crypto')
module.exports=function(samples,version='unspecified'){
 function hash(rows){
  const sorted=rows.map(({id,title,category='',description='',expected,policies=[]})=>
   [id.trim(),title,category,description,expected,[...new Set(policies.map(p=>p.trim()))].sort()]
  ).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)
  return createHash('sha256').update(JSON.stringify([version,sorted])).digest('hex')
 }
 return {annotation_version:version,dataset_fingerprint:hash(samples),valid_fingerprint:hash(samples.filter(x=>!x.error))}
}
