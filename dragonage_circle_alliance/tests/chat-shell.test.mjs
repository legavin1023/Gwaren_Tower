import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parse} from '@vue/compiler-sfc';
import {baseParse} from '@vue/compiler-dom';
test('authenticated shell mounts the chat dock outside every modal and routed page',async()=>{
 const {descriptor}=parse(await readFile(new URL('../src/Shell.vue',import.meta.url),'utf8'));
 const ast=baseParse(descriptor.template.content),found=[];
 function visit(node,ancestors=[]){if(node.tag==='ChatDock')found.push({node,ancestors});for(const child of node.children||[])visit(child,node.tag?[...ancestors,node]:ancestors);}
 visit(ast);assert.equal(found.length,1);
 const {ancestors}=found[0];assert.equal(ancestors.length,1,'chat must be a direct child of the authenticated shell, outside modal and route conditions');
 assert.ok(ancestors[0].props.some(prop=>prop.name==='class'&&prop.value?.content==='app-shell'));
 assert.ok(ancestors[0].props.some(prop=>prop.name==='else'));
 assert.ok(!ancestors.some(node=>node.props?.some(prop=>prop.name==='if'&&/modal|deleteTarget/.test(prop.exp?.content||''))));
});
