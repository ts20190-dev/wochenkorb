import {spawn} from 'node:child_process';
const args=process.argv.slice(2);
const flag=(name,fallback)=>args.includes(name) ? args[args.indexOf(name)+1] : fallback;
const server=spawn('python3',['-m','http.server',flag('--port','8000'),'--bind',flag('--host','127.0.0.1'),'--directory','app'],{stdio:'inherit'});
server.on('exit',code=>{process.exitCode=code??0;});
