process.env.DB_PATH=':memory:'
delete process.env.DIFY_WORKFLOW_KEY
const assert=require('node:assert/strict')
process.env.DIFY_API_KEY='test-only'
process.env.DIFY_DATASET_ID='example'
delete process.env.LLM_API_KEY
const review=require('./server')
async function test(){
 let records=[{segment:{id:'s1',content:require('fs').readFileSync(__dirname+'/dify/policies/RS-01.md','utf8')},score:.85}]
 global.fetch=async(url,o)=>{
  assert.equal(url,'https://api.dify.ai/v1/datasets/example/retrieve')
  assert.equal(JSON.parse(o.body).query,'营养补充剂')
  return {ok:true,json:async()=>({records})}
 }
 const r=await review('营养补充剂')
 assert.equal(r.hits[0].segment_id,'s1')
 assert.equal(r.decision,'REVIEW')
 records=[]
 assert.equal((await review('营养补充剂')).retrieval_status,'POLICY_GAP')
 records=[{segment:{content:'RS-01 | 不完整'}}]
 assert.match((await review('营养补充剂')).reason,/分段/)
 global.fetch=async()=>({ok:false,status:401})
 assert.match((await review('营养补充剂')).reason,/401/)
 console.log('Dify mock OK')
}
test()
