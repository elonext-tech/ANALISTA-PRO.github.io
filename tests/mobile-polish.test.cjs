const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');

test('Camada de acabamento profissional permanece única e dentro do head',()=>{
 const matches=[...html.matchAll(/<style id="ap-quality-polish">/g)];
 assert.equal(matches.length,1);
 assert.ok(html.indexOf(matches[0][0])<html.indexOf('</head>'));
 assert.ok(html.includes('</style>'));
});
test('A camada visual preserva acessibilidade de teclado e foco visível',()=>{
 assert.match(html,/button:focus-visible/);
 assert.match(html,/a:focus-visible/);
 assert.match(html,/input:focus-visible/);
 assert.match(html,/outline:2px solid/);
});
test('A navegação móvel permite rolagem horizontal sem esconder páginas',()=>{
 assert.match(html,/\.nav\{width:100%;flex-wrap:nowrap;overflow-x:auto/);
 assert.match(html,/\.nav button\{scroll-snap-align:start/);
 assert.match(html,/\.page\.active\{display:block\}/);
});
test('Movimento reduzido e áreas de toque são respeitados',()=>{
 assert.match(html,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(html,/touch-action:manipulation/);
 assert.match(html,/min-height:42px/);
});
test('A camada não substitui conteúdo nem remove módulos existentes',()=>{
 for(const token of ['id="dashboard"','id="ranking"','id="campeonatos"','id="ponto-corrido"','id="sensi-lab"','live-player.js','live-admin.js','transmitir.html']){
  assert.ok(html.includes(token),'Módulo ausente: '+token);
 }
});
