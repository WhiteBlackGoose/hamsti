import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'

const derive=promisify(scrypt)
function hash(password,salt){
  return derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
}
export async function generate(){
  const password=randomBytes(24).toString('base64url')
  const salt=randomBytes(24).toString('hex')
  return {password,verifier:{salt,digest:(await hash(password,salt)).toString('hex')}}
}
export async function verify(password,{salt,digest}){
  return timingSafeEqual(await hash(password,salt),Buffer.from(digest,'hex'))
}
// Only the verifier is sent to the game server.
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==4)throw Error('Provide new password and verifier file paths')
  const {password,verifier}=await generate()
  writeFileSync(process.argv[2],password+'\n',{mode:0o600,flag:'wx'})
  writeFileSync(process.argv[3],JSON.stringify(verifier),{mode:0o600,flag:'wx'})
}
