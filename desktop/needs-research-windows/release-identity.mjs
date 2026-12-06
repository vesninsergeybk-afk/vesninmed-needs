// The project's unconditional numeric Version is the release identity. The
// clinical core hash and source commit remain separate identifiers.
const validVersion=value=>typeof value==='string'&&value===value.trim()&&/^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/.test(value);
export function readReleaseVersion(xml){
 const clean=xml.replace(/<!--[\s\S]*?-->/g,'');
 const elements=[...clean.matchAll(/<Version\b[^>]*>/g)];
 const value=/<Version>([^<]*)<\/Version>/.exec(clean)?.[1];
 if(elements.length!==1||!validVersion(value))throw Error('Project must declare exactly one plain numeric Version');
 return value;
}
export function releaseHtmlName(version){
 if(!validVersion(version))throw Error('Invalid release version');
 return 'VesninMed-Needs-'+version+'-Research.html';
}
