import {createHash} from 'node:crypto'
import {build} from 'esbuild'
import {readFile,mkdir,writeFile} from 'node:fs/promises'

const {outputFiles:[bundle]}=await build({
  entryPoints:['src/main.js'],bundle:true,minify:true,write:false,loader:{'.webp':'dataurl'}
})
const styles=await readFile('src/lobby.css','utf8')
const page=(await readFile('src/index.html','utf8')).replace('</style>',()=>styles+'\n</style>')
const license=(await readFile('node_modules/three/LICENSE','utf8')).replace(
  'Permission is hereby granted', 'qrcode-generator, Copyright (c) 2009 Kazuhiko Arase\n\nPermission is hereby granted'
)
const hash=createHash('sha256').update(page).update(bundle.contents)
for(const file of ['server.js','live.js','guard.js','package-lock.json'])hash.update(await readFile(file))
const version=hash.digest('hex').slice(0,16)
const game=page.replace('BUILD_VERSION',version).replace('<script src="game.js"></script>',()=>
  '<!-- Three.js\n'+license+'-->\n<script>'+bundle.text.replaceAll('</script','<\\/script')+'</script>')
await mkdir('dist',{recursive:true})
await Promise.all(['dist/index.html','index.html'].map(path=>writeFile(path,game)))
