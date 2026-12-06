import assert from 'node:assert/strict';
import {readReleaseVersion,releaseHtmlName} from './release-identity.mjs';
const project=v=>'<Project><PropertyGroup><Version>'+v+'</Version></PropertyGroup></Project>';
for(const v of ['0.8.7','0.8.8','1.0.0','1234.0.9999']){
 assert.equal(readReleaseVersion(project(v)),v);assert.equal(releaseHtmlName(v),'VesninMed-Needs-'+v+'-Research.html');
}
assert.equal(readReleaseVersion('<!-- <Version>0.0.1</Version> -->'+project('0.8.7')),'0.8.7');
for(const v of ['', '0.8','0.8.7.1','0.08.7','0.8.7-beta','../0.8.7','0.8.7\n',' 0.8.7','10000.0.0','$(VersionPrefix)']){
 assert.throws(()=>readReleaseVersion(project(v)));assert.throws(()=>releaseHtmlName(v));
}
for(const xml of ['<Project/>',project('0.8.7')+project('0.8.8'),'<Version Condition="true">0.8.7</Version>','<!-- <Version>0.8.7</Version> -->'])assert.throws(()=>readReleaseVersion(xml));
console.log('PASS: version authority, 4 version pairs, comment, 10 invalid values and 4 invalid project layouts');
