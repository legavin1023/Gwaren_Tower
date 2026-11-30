import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {parse,compileScript} from '@vue/compiler-sfc';
export async function compileComponent(name,prefix,files=[],mockApi=false){
 const folder=new URL('../.wrangler/component-tests/',import.meta.url);await mkdir(folder,{recursive:true});
 const output=new URL(prefix+'-'+name+'-'+process.pid+'.mjs',folder);
 const {descriptor}=parse(await readFile(new URL('../src/'+name+'.vue',import.meta.url),'utf8'));
 let code=compileScript(descriptor,{id:name,inlineTemplate:true}).content;
 const dependencies=[...code.matchAll(/from ['"]\.\/([^'"]+)\.vue['"]/g)].map(match=>match[1]);
 for(const dependency of dependencies){const file=await compileComponent(dependency,prefix,files,mockApi);code=code.replaceAll('./'+dependency+'.vue',file.href);}
 code=code.replace(/from ['"]\.\/api['"]/g,"from '"+new URL('../src/api.js',import.meta.url).href+"'");
 if(mockApi)code=code.replace(/import\s*\{([^}]+)\}\s*from ['"][^'"]*\/api\.js['"];?/g,(_,names)=>'const {'+names+'}=globalThis.__componentApi;');
 code=code.replace(/from ['"]\.\/([^'"]+\.mjs)['"]/g,(_,file)=>"from '"+new URL('../src/'+file,import.meta.url).href+"'");
 await writeFile(output,code);files.push(output);return output;
}
