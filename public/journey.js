// Passport levels and stamps, and the first chapters of the lore archive. Used by the server and the pages.
const LEVELS = [[1,'Newcomer'],[4,'Settler'],[8,'Explorer'],[13,'Adventurer'],[19,'Guardian'],[26,'Hero'],[34,'Legend of Elorian']];
const at = l => 60 * (l - 1) * (l - 1); // points for a level
export function passport(p) {
  const pts = Math.floor(p.play / 6) + Math.floor(Math.min(p.mobs, 30000) / 20) + p.missions * 40 + p.gifts * 15 + p.bosses * 120 + p.hunts * 250 + p.champ * 300 + p.wars * 200, level = Math.floor(Math.sqrt(pts / 60)) + 1;
  let h = 7; for (const c of p.n.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) % 9999991; // always the same number for the same name
  const s = (id, img, name, text, have, need) => ({id, img, name, text, have:Math.min(have, need), need, ok:have >= need});
  return {...p, no:'BE' + String(h).padStart(7, '0'), pts, level, title:LEVELS.findLast(l => level >= l[0])[1], from:at(level), next:at(level + 1), stamps:[
    s('first','house','First steps','Joined Blue Elorian',1,1), s('day','phone','One full day','Play for 24 hours',Math.floor(p.play / 60),24), s('week','elorian','A week of life','Play for 168 hours',Math.floor(p.play / 60),168), s('walk','starter','Long road','Walk 100,000 blocks',p.walk,100000),
    s('hunt','sword','Night watch','Defeat 5,000 mobs',p.mobs,5000), s('miss','key','Helper','Finish 5 missions',p.missions,5), s('gift','chest','Seven days','Open 7 daily gifts in a row',p.run,7), s('rich','coin3','Merchant','Own $1,000,000',p.money,1e6),
    s('team','armor','Banner','Be in a team',p.team ? 1 : 0,1), s('boss','cage','Boss breaker','Beat a boss',p.bosses,1), s('treasure','bundlemoon','Treasure hunter','Finish a treasure hunt',p.hunts,1), s('war','bundleelorian','War winner','Win a team war',p.wars,1), s('champ','lunar','Champion','Be number 1 of a month',p.champ,1)
  ]};
}
export const LORE = [
  {t:'The night of the blue moon', x:'Long before the first house stood here, a blue moon rose over a frozen lake and did not set for three nights.\n\nThe travellers who saw it had lost their way. In its light they found clear water, soft ground and iron in the hills. They named the place Elorian, the land that waited.'},
  {t:'The lantern keepers', x:'The first winter was dark, and every night monsters came down from the hills. Seven friends promised that one lantern would always burn at the lake.\n\nThey took turns, one night each. Nobody ever asked who had the seventh night, because the lantern was never out.'},
  {t:'The city below', x:'Miners who dug for diamonds heard a slow knocking in the stone. Deeper down they found streets, stairs and a gate with no key.\n\nThey closed the tunnel and drew no map. But one of them marked the wall with a small blue moon.'},
  {t:'The two banners', x:'When the village grew, two groups wanted to lead it. They did not burn a single house. They fought for one week with tools, traps and courage, and the winner had to feed everybody.\n\nThat is why teams still go to war every week, and why they still share a table after it.'},
  {t:'What the seventh keeper wrote', sealed:true, x:'"I never lit the lantern. On my night I only sat beside it, and it burned by itself.\n\nThe moon under the ground is the same moon as the one above. When you find the gate, do not look for a key. Bring a light, and bring a friend."'}
];
