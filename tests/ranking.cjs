const s=require('fs').readFileSync('index.html','utf8').split('\n'), assert=require('node:assert/strict');
let db={teams:[{id:1,name:'B'},{id:2,name:'A'}],results:[]};
const state=()=>db;
const rank=Function('state',s.find(l=>l.startsWith('function placement(pos)'))+';return ranking')(state);
const pts=Function(s.find(l=>l.startsWith('function N(v)'))+'\n'+s.find(l=>l.startsWith('function pontos(s,pos,kills)'))+';return pontos')()
assert.equal(rank()[0].t.name,'A')
db.results=[{teamId:1,place:1,kills:1,total:13,placePts:12},{teamId:2,place:2,kills:4,total:13,placePts:9}]
assert.equal(rank()[0].t.name,'B')
db.results.push({teamId:2,place:2,kills:0,total:9,placePts:9})
assert.equal(rank()[0].pts,22)
assert.equal(pts({},1,3),15); assert.equal(pts({scores:[5],killPoint:2},1,3),11);assert.equal(pts({},12,0),0)
console.log('6 OK')
