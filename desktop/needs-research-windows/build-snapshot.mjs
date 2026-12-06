import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

// Release inputs must be exactly attributable to one immutable commit.
// Permit checkout line-ending conversion, but never silently use dirty inputs.
const lf = bytes => new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes).replace(/\r\n/g, '\n');
export function openBuildSnapshot(cwd) {
 const git=(args,options={})=>execFileSync('git',args,{cwd,maxBuffer:8*1024*1024,...options});
 const root=git(['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
 const commit=git(['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 function read(file) {
  const relative=path.relative(root,path.resolve(file));
  if(!relative||path.isAbsolute(relative)||relative==='..'||relative.startsWith('..'+path.sep))throw Error('Build input outside repository: '+file);
  const name=relative.split(path.sep).join('/');
  let committed;
  try{committed=git(['show',commit+':'+name],{stdio:['ignore','pipe','pipe']});}
  catch{throw Error('Build input is not in commit '+commit+': '+name);}
  if(lf(fs.readFileSync(file))!==lf(committed))throw Error('Build input differs from commit '+commit+': '+name);
  return committed;
 }
 return Object.freeze({commit,read,text:file=>lf(read(file))});
}
