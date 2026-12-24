const fs=require('node:fs'),repo=__dirname+'/assets'
const read=f=>fs.readFileSync(f,'utf8')
const data=(f,t='image/png')=>'data:'+t+';base64,'+fs.readFileSync(f).toString('base64')
module.exports={fs,repo,read,data}
