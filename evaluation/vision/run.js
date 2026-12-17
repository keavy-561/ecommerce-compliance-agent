const fs=require('node:fs'),path=require('node:path')
const vision=require('../../vision'),cases=require('./cases.json')
async function run(){
 const live=process.argv.includes('--live')
 if(live&&!vision.enabled)throw Error('请先配置 VISION_API_URL、VISION_MODEL 和 VISION_API_KEY')
 const rows=[]
 for(const x of cases){
  const image=fs.readFileSync(path.join(__dirname,x.file))
  if(image.toString('hex',0,8)!=='89504e470d0a1a0a')throw Error(x.file)
  if(!live)continue
  try{
   const result=await vision.inspect('data:image/png;base64,'+image.toString('base64'),x.title)
   const match=s=>s.toUpperCase().includes(x.expected_text)
   const text=x.kind==='blur'?!result.ocr.trim():match(result.ocr)
   const field=x.kind==='brand'?result.brands.some(match):x.kind==='claim'?result.claims.some(match):null
   rows.push({...x,result,text,field,consistent:result.consistency===x.expected_consistency})
  }catch{rows.push({...x,error:'VISION_FAILED'})}
 }
 if(!live)return console.log(cases.length+' PNG fixtures checked, no model called')
 fs.mkdirSync('evaluation-results',{recursive:true})
 fs.writeFileSync('evaluation-results/vision-'+Date.now()+'.json',JSON.stringify(rows,null,2))
 console.log({total:rows.length,errors:rows.filter(x=>x.error).length,text:rows.filter(x=>x.text).length,consistent:rows.filter(x=>x.consistent).length})
}
run()
