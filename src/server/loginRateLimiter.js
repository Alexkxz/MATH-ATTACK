'use strict';

const ACCOUNT_WINDOW_MS=10*60*1000;
const ACCOUNT_THRESHOLD=5;
const ACCOUNT_BASE_COOLDOWN_MS=1000;
const ACCOUNT_MAX_COOLDOWN_MS=30*1000;
const IP_WINDOW_MS=2*60*1000;
const IP_THRESHOLD=60;
const IP_COOLDOWN_MS=15*1000;

function createLoginRateLimiter({now=()=>Date.now()}={}){
  const accounts=new Map();
  const addresses=new Map();

  function accountKey(value){return String(value??'').trim().toLocaleLowerCase();}
  function addressKey(value){return String(value??'unknown').trim()||'unknown';}
  function requestKey({account,ip}={}){return {account:accountKey(account),ip:addressKey(ip)};}
  function stateFor(map,key,windowMs){
    let state=map.get(key);
    if(!state||now()-state.startedAt>=windowMs){state={startedAt:now(),failures:0,blockedUntil:0};map.set(key,state);}
    return state;
  }
  function check(request){
    const keys=requestKey(request),time=now();
    const account=accounts.get(keys.account),ip=addresses.get(keys.ip);
    const retryAfterMs=Math.max(0,account?.blockedUntil-time||0,ip?.blockedUntil-time||0);
    return {allowed:retryAfterMs===0,retryAfterMs};
  }
  function recordFailure(request){
    const keys=requestKey(request),time=now();
    const account=stateFor(accounts,keys.account,ACCOUNT_WINDOW_MS);
    account.failures++;
    if(account.failures>=ACCOUNT_THRESHOLD){
      const cooldown=Math.min(ACCOUNT_MAX_COOLDOWN_MS,ACCOUNT_BASE_COOLDOWN_MS*2**(account.failures-ACCOUNT_THRESHOLD));
      account.blockedUntil=Math.max(account.blockedUntil,time+cooldown);
    }
    const ip=stateFor(addresses,keys.ip,IP_WINDOW_MS);
    ip.failures++;
    if(ip.failures>=IP_THRESHOLD)ip.blockedUntil=Math.max(ip.blockedUntil,time+IP_COOLDOWN_MS);
    prune();
    return check(request);
  }
  function recordSuccess(request){accounts.delete(requestKey(request).account);}
  function prune(){
    const time=now();
    for(const [key,state] of accounts)if(time-state.startedAt>=ACCOUNT_WINDOW_MS&&state.blockedUntil<=time)accounts.delete(key);
    for(const [key,state] of addresses)if(time-state.startedAt>=IP_WINDOW_MS&&state.blockedUntil<=time)addresses.delete(key);
    while(accounts.size>50000)accounts.delete(accounts.keys().next().value);
    while(addresses.size>10000)addresses.delete(addresses.keys().next().value);
  }
  return {check,recordFailure,recordSuccess};
}

module.exports={createLoginRateLimiter};
