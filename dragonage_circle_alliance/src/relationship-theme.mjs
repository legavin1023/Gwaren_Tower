export const relationshipPalette=[{value:'#467c9b',label:'파랑 · 친구·동료·사제'},{value:'#c45b8a',label:'핑크 · 연인'},{value:'#bd444d',label:'빨강 · 라이벌·증오·적대'}];
export function relationshipColor(row){
 if(relationshipPalette.some(color=>color.value===row?.color))return row.color;
 if(row?.kind==='연인')return relationshipPalette[1].value;
 if(['라이벌','증오','숙적','적대'].includes(row?.kind))return relationshipPalette[2].value;
 if(['친구','동료','사제','가족'].includes(row?.kind))return relationshipPalette[0].value;
 return '#777d87';
}
export const relationshipStyle=row=>({'--relationship-color':relationshipColor(row)});
