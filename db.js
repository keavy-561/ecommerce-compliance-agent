const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs'),path=require('node:path')
// Keep private records outside the repository and release archive.
const location=process.env.DB_PATH||path.join(__dirname,'..','compliance-data','reviews.sqlite')
if(location!==':memory:')fs.mkdirSync(path.dirname(location),{recursive:true})
const db=new DatabaseSync(location)
db.exec(fs.readFileSync(path.join(__dirname,'data/schema.sql'),'utf8'))
module.exports=db
