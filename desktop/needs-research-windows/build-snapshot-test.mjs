import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {openBuildSnapshot} from './build-snapshot.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'needs-build-snapshot-'));
const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','pipe'],encoding:'utf8'}).trim();
const file=path.join(root,'rule.mjs');
try{
 git('init','-q');git('config','user.name','Synthetic fixture');git('config','user.email','fixture@example.invalid');git('config','core.autocrlf','false');
 fs.writeFileSync(file,'export const rule=1;\n');git('add','rule.mjs');git('commit','-qm','Initial fixture');
 const s=openBuildSnapshot(root);
 assert.equal(s.commit,git('rev-parse','HEAD'));
 assert.equal(s.text(file),'export const rule=1;\n');
 fs.writeFileSync(file,'export const rule=1;\r\n');assert.equal(s.text(file),'export const rule=1;\n');
 fs.writeFileSync(file,'export const rule=2;\n');assert.throws(()=>s.read(file),/differs from commit/);
 assert.equal(git('rev-parse','HEAD'),s.commit);assert.notEqual(fs.readFileSync(file,'utf8'),git('show','HEAD:rule.mjs')+'\n');
 fs.writeFileSync(file,Buffer.from([0xff]));assert.throws(()=>s.read(file));
 fs.writeFileSync(file,'export const rule=2;\n');git('add','rule.mjs');assert.throws(()=>s.read(file),/differs from commit/);
 const untracked=path.join(root,'new.mjs');fs.writeFileSync(untracked,'new');assert.throws(()=>s.read(untracked),/not in commit/);
 assert.throws(()=>s.read(path.join(root,'..','outside')),/outside repository/);
 git('commit','-qm','Second fixture');assert.throws(()=>s.read(file),/differs from commit/);
 const next=openBuildSnapshot(root);assert.notEqual(next.commit,s.commit);assert.equal(next.text(file),'export const rule=2;\n');
 console.log('PASS: clean snapshot, CRLF, dirty and staged input rejection, untracked/outside rejection, immutable commit and new snapshot');
}finally{fs.rmSync(root,{recursive:true,force:true});}
