// Retain the old standalone launch command.
import {makeServer} from './server.js'
makeServer().listen(Number(process.env.PORT||5174),'0.0.0.0')
