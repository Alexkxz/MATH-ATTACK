(function(root,factory){
  const themes=factory();
  if(typeof module==='object'&&module.exports)module.exports=themes;
  if(root)root.MATH_ATTACK_THEMES=themes;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  return Object.freeze([
    Object.freeze({id:'purple',name:'Morado',price:0,accent:'#a78bfa',rgb:'167,139,250',dark:'#7c3aed',darkRgb:'124,58,237',light:'#ddd6fe',background:'#1a1033',surface:'#2e1f57',ownedByDefault:true}),
    Object.freeze({id:'green',name:'Verde',price:100,accent:'#4ade80',rgb:'74,222,128',dark:'#15803d',darkRgb:'21,128,61',light:'#bbf7d0',background:'#0c1912',surface:'#172b20'}),
    Object.freeze({id:'blue',name:'Azul',price:100,accent:'#60a5fa',rgb:'96,165,250',dark:'#2563eb',darkRgb:'37,99,235',light:'#bfdbfe',background:'#0c1422',surface:'#17263b'}),
    Object.freeze({id:'pink',name:'Rosa',price:150,accent:'#f472b6',rgb:'244,114,182',dark:'#be185d',darkRgb:'190,24,93',light:'#fbcfe8',background:'#1b1019',surface:'#2b1a28'}),
    Object.freeze({id:'cyan',name:'Cian',price:150,accent:'#22d3ee',rgb:'34,211,238',dark:'#0e7490',darkRgb:'14,116,144',light:'#a5f3fc',background:'#0b171b',surface:'#15272d'}),
    Object.freeze({id:'orange',name:'Naranja',price:150,accent:'#fb923c',rgb:'251,146,60',dark:'#c2410c',darkRgb:'194,65,12',light:'#fed7aa',background:'#1b130e',surface:'#2c2017'}),
    Object.freeze({id:'black',name:'Negro',price:150,accent:'#d4d4d8',rgb:'212,212,216',dark:'#52525b',darkRgb:'82,82,91',light:'#f4f4f5',background:'#09090b',surface:'#18181b'}),
    Object.freeze({id:'white',name:'Blanco',price:200,accent:'#475569',rgb:'71,85,105',dark:'#1e293b',darkRgb:'30,41,59',light:'#334155',background:'#f1f5f9',surface:'#ffffff',mode:'light',text:'#172033',muted:'#475569'}),
    Object.freeze({id:'gold',name:'Dorado',price:250,accent:'#facc15',rgb:'250,204,21',dark:'#a16207',darkRgb:'161,98,7',light:'#fef08a',background:'#1b1608',surface:'#2b220d'}),
  ]);
});
