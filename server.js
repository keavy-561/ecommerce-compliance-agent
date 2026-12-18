const http=require('node:http'), fs=require('node:fs'), path=require('node:path')
const config=path.join(__dirname,'.env')
if(require.main===module && fs.existsSync(config))process.loadEnvFile(config)
const cloud=require("./dify-cloud")
const {rules,mocks}=require('./workflow')
const key=process.env.LLM_API_KEY?.trim()
const model=process.env.LLM_MODEL||'deepseek-flash'
const endpoint=process.env.LLM_API_URL||'https://api.deepseek.com/chat/completions'
function failure(e){return /^HTTP [0-9]{3}$/.test(e.message)?e.message:'连接超时、配置或响应异常'}
const vision=require('./vision')
const health={requests:0,failed:0,writesFailed:0}
const review=require('./review-engine')
module.exports=review
const storage=require('./storage')
function createServer(){return http.createServer(async(req,res)=>{
 try{
 if(req.url==='/review'){health.requests++;res.once('finish',()=>{if(res.statusCode>=400)health.failed++})}
 if(req.headers.host!=='127.0.0.1:'+req.socket.localPort)throw Error()
 res.setHeader('Cache-Control','no-store')
 const send=value=>{res.setHeader('Content-Type','application/json;charset=utf-8');res.end(JSON.stringify(value))}
 if(req.method==='GET'){
  const url=new URL(req.url,'http://127.0.0.1:8731')
  if(url.pathname==='/history'){
   const offset=Number(url.searchParams.get('offset')||0)
   if(!Number.isSafeInteger(offset)||offset<0)throw Error()
   return send(storage.history(url.searchParams.get('task_id'),offset))
  }
  if(req.url==='/gaps')return send(storage.gaps())
  if(req.url==='/analytics')return send({...storage.analytics(),health})
  if(req.url==='/strategies')return send(storage.strategies())
  if(req.url==='/probe'){
   try{const hits=await cloud.retrieve('营养补充剂 类目准入','');return send({ok:hits.some(h=>h.id==='RS-01')})}catch{return send({ok:false})}
  }
  if(req.url==='/evaluation')return send(storage.evaluation())
  if(req.url==='/evaluation/runs')return send(storage.comparisons())
 }
 if(req.method==='GET'&&req.url==='/policies'){
  res.setHeader('Content-Type','application/json;charset=utf-8')
  return res.end(JSON.stringify([...rules,...mocks].map(({terms,...r})=>r)))
 }
 if(req.method==='GET'&&/^\/ui\/[a-z0-9_-]+\.(html|css|js|woff2)$/.test(req.url)){
  const mime={html:'text/html',css:'text/css',js:'application/javascript',woff2:'font/woff2'}
  res.setHeader('Content-Type',mime[req.url.split('.').pop()])
  return res.end(fs.readFileSync(path.join(__dirname,req.url)))
 }
 if(req.url==='/status')return res.end(JSON.stringify({dify:cloud.state,invalidWorkflow:cloud.invalidWorkflow,vision:vision.enabled,workflow:cloud.workflow,configured:!!key,model,host:new URL(endpoint).hostname}))
 if(req.url==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'index.html')))}
 if(!['/strategies','/review','/retrieve','/feedback','/evaluation','/evaluation/predict'].includes(req.url)){res.statusCode=404;return send({error:'接口不存在'})}
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')throw Error()
 const limit=req.url==='/evaluation'?2000000:req.url==='/review'?7100000:30000
 let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>limit)throw Error()}
 if(req.url==='/evaluation/predict'){
  const {title,category='',description=''}=JSON.parse(body)
  if(![title,description,category].every(x=>typeof x==='string')||!title.trim()){res.statusCode=422;return send({error:'商品字段不完整'})}
  if(!key&&!cloud.workflow){res.statusCode=422;return send({error:'未配置模型'})}
  const r=await review({product_title:title,product_description:description,product_category:category,market:'US'})
  return send(require('./workflow').prediction(r))
 }
 if(req.url==='/evaluation'){
  const payload=JSON.parse(body)
  try{return send(storage.evaluate(payload))}
  catch(e){
   if(!['invalid dataset','invalid sample'].includes(e.message))throw e
   res.statusCode=422;return send({error:'核对人工标注声明、版本、样本 ID 和标签格式'})
  }
 }
 if(req.url==='/strategies')return send(storage.change(JSON.parse(body)))
 if(req.url==='/feedback')return send(storage.feedback(JSON.parse(body)))
 if(req.url==='/retrieve'){
  const q=JSON.parse(body).query?.trim()
  if(!q||q.length>500)throw Error()
  const local=cloud.state==='未配置'
  try{
   const hits=local?rules.filter(r=>new RegExp(r.terms,'i').test(q)||r.policy.includes(q)):await cloud.retrieve(q,q)
   return res.end(JSON.stringify({source:local?'本地政策':'Dify Cloud',hits:hits.map(({terms,...r})=>r)}))
  }catch(e){res.writeHead(e.name==="TimeoutError"?504:502);return res.end(JSON.stringify({error:failure(e)}))}
 }
 const data=JSON.parse(body),input=typeof data.input==='string'?data.input:data
 const result=await review(input)
 try{return send(storage.save(result))}catch{health.writesFailed++;res.writeHead(500);res.end()}
 }catch(e){res.writeHead(e.code?.startsWith("ERR_SQLITE")?500:400);res.end()}
})}
module.exports.createServer=createServer
if(require.main===module)createServer().listen(8731,'127.0.0.1',()=>console.log('http://127.0.0.1:8731'))
if(require.main===module && process.argv.includes('--open'))setTimeout(()=>require('node:child_process').execFile('explorer.exe',['http://127.0.0.1:8731']),500)
