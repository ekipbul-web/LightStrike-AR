// Deterministic, host-authoritative match state. Every phone derives the same targets from seed.
export const makeMatch = (players = 2) => ({
  phase: 'LIVE', round: 1, time: 60, seed: Math.floor(Math.random() * 0x7fffffff),
  scores: Array(players).fill(0), health: Array(players).fill(100), hits: Array(players).fill(0),
  misses: Array(players).fill(0), seq: []
});
export function targetsFor(seed, round) {
  let n = (seed ^ (round * 0x45d9f3b)) >>> 0;
  const next = () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
  return Array.from({length:5},(_,i)=>({id:i,x:13+next()*74,y:20+next()*55,size:42+next()*22,kind:i%3===0?'elite':'drone'}));
}
export function applyShot(match, player, x, y) {
  if (!match || match.phase !== 'LIVE' || player < 0 || player >= match.scores.length) return {match,hit:false,points:0};
  const targets=targetsFor(match.seed,match.round);
  const found=targets.find(t=>Math.hypot((t.x-x)*8,(t.y-y)*5)<t.size*.78);
  const scores=[...match.scores],hits=[...match.hits],misses=[...match.misses],health=[...match.health];
  const points=found?(found.kind==='elite'?250:100):0;
  if(found){scores[player]+=points;hits[player]++;}else{misses[player]++;health[player]=Math.max(0,health[player]-5);}
  return {match:{...match,scores,hits,misses,health,seq:[...match.seq,player].slice(-8)},hit:!!found,points};
}
export function nextRound(match) {
  const round=match.round+1;
  return {...match,round,seed:(Math.imul(match.seed ^ round,1664525)+1013904223)>>>0};
}
