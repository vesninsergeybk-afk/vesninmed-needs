// Deliberately restricted, dependency-free ESM-to-classic-script adapter.
// This is not a general JavaScript bundler. Unsupported syntax must fail the build.
const id='[$A-Z_a-z][$\\w]*';
const binding=new RegExp('^('+id+')(?:[ \\t]+as[ \\t]+('+id+'))?$');
const namedImport=/^import[ \t]+\{([^}]+)\}[ \t]+from[ \t]+['"]\.\/([a-z0-9-]+)\.mjs['"];[ \t]*$/;
const namedExport=/^export[ \t]+\{([^}]+)\};[ \t]*$/;
const functionExport=new RegExp('^export[ \\t]+function[ \\t]+('+id+')\\s*\\(');
function parse(name,raw){
 // The existing core uses none of these multiline lexical forms. Refuse them
 // rather than mistake text inside them for a module declaration.
 if(/`|\/\*|\\\n|\r|\u2028|\u2029/.test(raw))throw Error('Unsupported multiline syntax in '+name);
 const imports=[],exports=new Map(),lines=[];
 const addExport=(local,alias)=>{if(exports.has(alias))throw Error('Duplicate export '+alias+' in '+name);exports.set(alias,local);};
 const pairs=list=>list.split(',').map(part=>{const m=binding.exec(part.trim());if(!m)throw Error('Unsupported named binding in '+name+': '+part);return [m[1],m[2]??m[1]];});
 for(const line of raw.split('\n')){
  let m=namedImport.exec(line);
  if(m){const dep=m[2],bindings=pairs(m[1]);imports.push({dep,bindings});lines.push('const {'+bindings.map(([remote,local])=>remote===local?remote:remote+':'+local).join(',')+'}=modules['+JSON.stringify(dep)+'];');continue;}
  m=functionExport.exec(line);
  if(m){addExport(m[1],m[1]);lines.push(line.replace(/^export[ \t]+/,''));continue;}
  m=namedExport.exec(line);
  if(m){for(const [local,alias] of pairs(m[1])){if(!new RegExp('^(?:export[ \\t]+)?(?:const|function)[ \\t]+'+local.replace(/\$/g,'\\$')+'(?![$\\w])','m').test(raw))throw Error('Named export must be a local const or function in '+name+': '+local);addExport(local,alias);}continue;}
  if(/^\s*(?:import|export)\b/.test(line))throw Error('Unsupported ESM declaration in '+name+': '+line);
  lines.push(line);
 }
 if(/\bimport\s*[.(]/.test(raw))throw Error('Dynamic import or import.meta unsupported in '+name);
 if(!exports.size)throw Error('No supported exports in '+name);
 return {imports,exports,body:lines.join('\n')};
}
export function assembleRestrictedBundle(sources,publicApi){
 const parsed=new Map([...sources].map(([name,raw])=>[name,parse(name,raw)]));
 const emitted=new Set(),visiting=new Set(),order=[];
 function visit(name){
  if(emitted.has(name))return;
  if(visiting.has(name))throw Error('Cyclic module dependency: '+name);
  const m=parsed.get(name);if(!m)throw Error('Module not in build inputs: '+name);
  visiting.add(name);
  for(const {dep,bindings} of m.imports){visit(dep);for(const [remote] of bindings)if(!parsed.get(dep).exports.has(remote))throw Error('Missing export '+remote+' from '+dep+' imported by '+name);}
  visiting.delete(name);emitted.add(name);order.push(name);
 }
 for(const name of parsed.keys())visit(name);
 let code='const NeedsResearch = (() => { const modules = Object.create(null);\n';
 for(const name of order){const m=parsed.get(name);code+='modules['+JSON.stringify(name)+']=(function(){\n"use strict";\n'+m.body+'\nreturn Object.freeze({'+[...m.exports].map(([alias,local])=>'['+JSON.stringify(alias)+']:'+local).join(',')+'});\n})();\n';}
 const names=new Set(),entries=[];
 for(const [name,selection] of publicApi){const m=parsed.get(name);if(!m)throw Error('Unknown public module '+name);for(const key of selection??m.exports.keys()){if(!m.exports.has(key))throw Error('Unknown public export '+name+'.'+key);if(names.has(key))throw Error('Duplicate public export '+key);names.add(key);entries.push('['+JSON.stringify(key)+']:modules['+JSON.stringify(name)+']['+JSON.stringify(key)+']');}}
 return code+'return Object.freeze({'+entries.join(',')+'});})();\n';
}
