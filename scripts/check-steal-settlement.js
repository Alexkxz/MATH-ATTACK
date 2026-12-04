'use strict';

const assert=require('node:assert/strict');
const {settleStealPenalty}=require('../src/server/ws/stealSettlement');

const players=[{idx:0},{idx:1},{idx:2},{idx:3}];
const scores=new Map([[0,{score:0}],[1,{score:101}],[2,{score:30}],[3,{score:20}]]);
const result=settleStealPenalty(players,scores,1);
assert.deepEqual(result,{stolen:25,scores:{0:9,1:76,2:38,3:28},shares:{0:9,2:8,3:8}});
assert.equal(Object.values(result.shares).reduce((sum,value)=>sum+value,0),result.stolen);
assert.deepEqual(settleStealPenalty(players,new Map([[1,{score:3}]]),1),{
  stolen:0,scores:{0:0,1:3,2:0,3:0},shares:{0:0,2:0,3:0},
});
console.log('OK: el servidor reparte exactamente el cuarto entre todos los rivales.');
