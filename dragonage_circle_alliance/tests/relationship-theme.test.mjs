import test from 'node:test';import assert from 'node:assert/strict';
import {relationshipColor,relationshipStyle,relationshipPalette} from '../src/relationship-theme.mjs';
import {graphElements} from '../src/domain.mjs';
test('relationship categories share colors, legacy enemies stay red and graph edges carry the palette',()=>{
 const blue=relationshipPalette[0].value,pink=relationshipPalette[1].value,red=relationshipPalette[2].value;
 for(const kind of ['친구','동료','사제','가족'])assert.equal(relationshipColor({kind}),blue);
 for(const kind of ['라이벌','증오','적대','숙적'])assert.equal(relationshipColor({kind}),red);
 assert.equal(relationshipColor({kind:'연인'}),pink);assert.equal(relationshipColor({kind:'악우',color:pink}),pink);
 assert.equal(relationshipColor({kind:'악우',color:'url(evil)'}),'#777d87');assert.equal(relationshipStyle({kind:'증오'})['--relationship-color'],red);
 assert.equal(relationshipColor({kind:'악우'}),'#777d87');
 const edges=graphElements([{id:'a'},{id:'b'}],[{id:'r',source_id:'a',target_id:'b',kind:'증오',directed:true,status:'approved'}]).filter(item=>item.data.source);
 assert.equal(edges[0].data.relationshipColor,red);assert.equal(edges[0].data.directed,true);
});
