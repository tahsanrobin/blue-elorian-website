// Starting items, prices (in taka) and texts. After the owner saves a change in
// Staff area > Shop or Pages, the saved version in the database is used instead.
// cmd = console command staff run after payment. {player} becomes the player name.
// Only the ranks have a command (for the LuckPerms plugin). Leave '' to give an item by hand.
export const CATS = [['ranks','Ranks'],['bundles','Bundles'],['keys','Crate keys'],['coins','Coins'],['cosmetics','Cosmetics'],['skins','Armor and tool skins'],['boosters','Boosters']];
export const ITEMS = [
  {id:'frost',cat:'ranks',n:'Frost',p:150,img:'frost',d:['Frost chat tag','1 particle trail','Discord role'],cmd:'lp user {player} parent add frost'},
  {id:'glacier',cat:'ranks',n:'Glacier',p:300,img:'glacier',d:['Everything in Frost','Coloured chat','2 pets'],cmd:'lp user {player} parent add glacier'},
  {id:'lunar',cat:'ranks',n:'Lunar',p:500,img:'lunar',d:['Everything in Glacier','Custom join message','4 pets'],cmd:'lp user {player} parent add lunar'},
  {id:'elorian',cat:'ranks',n:'Elorian',p:900,img:'elorian',d:['Everything in Lunar','Animated name tag','All pets and trails'],cmd:'lp user {player} parent add elorian'},
  {id:'b-start',cat:'bundles',n:'Starter bundle',p:199,was:260,img:'starter',d:['Frost rank','1 moon crate key','500 moon coins'],cmd:'lp user {player} parent add frost'},
  {id:'b-moon',cat:'bundles',n:'Lunar bundle',p:699,was:850,img:'bundlemoon',d:['Lunar rank','5 moon crate keys','1,200 moon coins'],cmd:'lp user {player} parent add lunar'},
  {id:'b-elo',cat:'bundles',n:'Elorian bundle',p:1299,was:1650,img:'bundleelorian',d:['Elorian rank','10 moon crate keys','3,000 moon coins','Ice wings'],cmd:'lp user {player} parent add elorian'},
  {id:'b-win',cat:'bundles',n:'Winter bundle',p:299,was:380,img:'winter',d:['Snow fox pet','Ice wings','Wizard hat']},
  {id:'k1',cat:'keys',n:'1 moon key',p:60,img:'key',d:['Opens one moon crate','Cosmetic rewards only','Drop chances shown in game']},
  {id:'k5',cat:'keys',n:'5 moon keys',p:250,was:300,img:'key10',d:['Opens five moon crates','Cosmetic rewards only','Drop chances shown in game']},
  {id:'k10',cat:'keys',n:'10 moon keys',p:450,was:600,img:'chest',d:['Opens ten moon crates','Cosmetic rewards only','Drop chances shown in game']},
  {id:'c1',cat:'coins',n:'500 moon coins',p:50,img:'coin1',d:['Spend on cosmetics in the in-game shop']},
  {id:'c2',cat:'coins',n:'1,200 moon coins',p:100,was:120,img:'coin2',d:['Spend on cosmetics in the in-game shop']},
  {id:'c3',cat:'coins',n:'3,000 moon coins',p:220,was:300,img:'coin3',d:['Spend on cosmetics in the in-game shop']},
  {id:'hat',cat:'cosmetics',n:'Wizard hat',p:80,img:'hat',d:['Worn over your helmet','Looks only']},
  {id:'wings',cat:'cosmetics',n:'Ice wings',p:180,img:'wings',d:['Back cosmetic','Looks only, no flight']},
  {id:'fox',cat:'cosmetics',n:'Snow fox pet',p:120,img:'fox',d:['Follows you around','Does not fight or carry items']},
  {id:'tag',cat:'cosmetics',n:'Custom name tag',p:100,img:'tag',d:['Your own short tag','Checked by staff first']},
  {id:'s-armor',cat:'skins',n:'Moonsteel armor skin',p:200,img:'armor',d:['New look for armor you already own','No extra power']},
  {id:'s-sword',cat:'skins',n:'Frostblade skin',p:120,img:'sword',d:['New look for a sword you already own','No extra damage']},
  {id:'s-pick',cat:'skins',n:'Ice pick skin',p:120,img:'pick',d:['New look for a pickaxe you already own','No extra speed']},
  {id:'boost',cat:'boosters',n:'Server booster, 1 hour',p:150,img:'booster',d:['Bonus XP for everyone online','Your name is shown in chat']}];
// Earned by playing, never sold for real money.
export const GEAR = [
  {n:'Moonsteel armor',img:'armor',d:'Drops from bosses. Upgrade it in the in-game shop and it grows with you.'},
  {n:'Frostblade',img:'sword',d:'A rare mob drop with its own power. Level it up with game money.'},
  {n:'Ice pick',img:'pick',d:'Buy it in the in-game shop with money you earn by mining.'},
  {n:'Mob spawners',img:'cage',d:'Buy them in the in-game shop with money from farming and trading.'}];
export const PERKS = [['Chat tag',1],['Discord role',1],['Particle trails',['1','3','6','All']],['Pets',['0','2','4','All']],['Coloured chat',2],['Custom join message',3],['Monthly moon keys',['0','1','2','4']],['Animated name tag',4]];
export const RULES = [['Be kind','No insults, hate speech or bullying, in chat or in voice.'],['No cheating','X-ray, kill aura, fly and auto-clickers mean a ban.'],['No griefing or stealing','Do not break or take what is not yours, claimed or not.'],['No duping or bug abuse','Report bugs in a ticket. Keeping quiet about one counts as abuse.'],['No advertising','Do not post other servers or shop links.'],['No lag machines','Keep farms reasonable. Staff may ask you to shrink one.'],['Keep trades honest','Scamming is punished the same way as stealing.'],['Listen to staff','Disagree with a decision? Open a ticket, not an argument in chat.']];
export const STAFF = [['Owner','Xenoryx_yt','Runs the server and makes the final decisions.'],['Admin','Position open','Handles orders, reports and appeals.'],['Officer','Position open','Helps players and adds new ones. No panel access and no OP.'],['Builder','Position open','Builds spawn, arenas and event maps.']];
// Shown in the staff area. These depend on your plugins, so check each one before you rely on it.
export const COMMANDS = [['officer','/warn {player} {reason}','Give a warning'],['officer','/mute {player} 1h {reason}','Mute for one hour'],['officer','/kick {player} {reason}','Remove from the server'],['admin','/tempban {player} 3d {reason}','Ban for three days'],['admin','/ban {player} {reason}','Ban until an appeal'],['admin','/unban {player}','Lift a ban'],['owner','/lp user {player} parent add {rank}','Give a rank (LuckPerms)'],['owner','/lp user {player} parent remove {rank}','Take a rank away (LuckPerms)']];
export const METHODS = [['bkash','bKash'],['nagad','Nagad'],['rocket','Rocket'],['discord','Discord ticket']];

// Pictures that can be chosen for an item in the staff area.
export const IMGS = ['frost','glacier','lunar','elorian','starter','bundlemoon','bundleelorian','winter','key','key10','chest','coin1','coin2','coin3','hat','wings','fox','tag','armor','sword','pick','booster','cage','house','phone'];
// Season by date in Bangladesh time. Eid follows the Islamic calendar by itself (start may differ by a day from the moon sighting).
let moon; const islamic = t => { try { moon ||= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {month:'numeric', day:'numeric', timeZone:'Asia/Dhaka'}); const p = moon.formatToParts(t), g = k => Number(p.find(x => x.type === k)?.value); return [g('month'), g('day')]; } catch { return [0, 0]; } };
export function seasonAt(t) {
  const d = new Date(t + 6 * 36e5), k = (d.getUTCMonth() + 1) * 100 + d.getUTCDate(), [m, n] = islamic(t);
  if (m === 9 && n >= 27 || m === 10 && n <= 6 || m === 12 && n >= 7 && n <= 14) return 'eid';
  return k >= 1214 && k <= 1216 ? 'bijoy' : k >= 1217 || k <= 131 ? 'winter' : k >= 1024 && k <= 1031 ? 'halloween' : k >= 615 && k <= 831 ? 'rain' : '';
}
export const seasonNow = (set, now) => { const s = set.season || 'auto'; return s === 'auto' ? seasonAt(now) : s === 'off' ? '' : s; };
export const OFFERS = {winter:'Winter', eid:'Eid', halloween:'Halloween', bijoy:'Victory Day', rain:'Rainy season'};
export function saleNow(set, now) { // the owner's own sale first, then the offer of the season
  if (Number(set.salePct) > 0 && Date.parse(set.saleEnds) > now) return {pct:Number(set.salePct), ends:Date.parse(set.saleEnds), name:''};
  const s = seasonNow(set, now), pct = s ? Number(set['off_' + s]) || 0 : 0; if (!pct) return {pct:0};
  let ends = 0; if ((set.season || 'auto') === 'auto') { const d0 = Math.floor((now + 6 * 36e5) / 864e5) * 864e5 - 6 * 36e5; for (let i = 1; i < 120; i++) if (seasonAt(d0 + i * 864e5) !== s) { ends = d0 + i * 864e5; break; } }
  return {pct, ends, name:OFFERS[s]};
}
export const GOALS = [['votes','Votes','votes'],['mobs','Mobs defeated','mobs'],['blocks','Blocks mined','blocks'],['minutes','Hours played together','hours'],['hand','Counted by staff','points']];
export function quote(cart, settings, coupon, now, items = ITEMS) {
  let sub = 0; const lines = [];
  for (const [id, q] of Object.entries(cart || {})) {
    const i = items.find(x => x.id === id && !x.off), n = Number(q);
    if (!i || !Number.isInteger(n) || n < 1 || n > 20) return null;
    sub += i.p * n; lines.push({id, n:i.n, q:n, p:i.p});
  }
  if (!lines.length) return null;
  const sale = saleNow(settings, now).pct;
  const pct = Math.min(90, Math.max(sale, coupon ? coupon.pct : 0)); // the bigger discount counts, they do not add up
  const off = Math.floor(sub * pct / 100);
  return {lines, sub, pct, off, total: sub - off};
}
export const ABOUT = 'Blue Elorian SMP is a survival server for friends who want a world that lasts. Build, trade, fight bosses and grow your gear at your own pace. Java and Bedrock players join the same world, so nobody is left out.';
export const FEATURES = [['phone','Java and Bedrock together','Play from a PC, a phone or a console in one shared world.'],['sword','Gear that grows','Special weapons and armor get stronger as you upgrade them.'],['chest','Mob and boss drops','The best gear drops from fights, not from a wallet.'],['coin3','In-game shop','Spend the money you earn on tools, spawners and upgrades.'],['elorian','Ranks and cosmetics','Tags, pets and trails that change your look, not your power.'],['tag','Active staff','Send a ticket on this site and follow the answer here.']];
export const FAQ = [['How do I join?','Open the Join page, pick Java or Bedrock and copy the address.'],['Which version do I need?','Java players need version 26.3. Bedrock players need the newest version from their app store.'],['Can Java and Bedrock friends play together?','Yes. Everyone joins the same world, with the same chat and economy.'],['It says "Outdated client" or "Outdated server"','In the Java launcher, pick version 26.3 under Installations. On Bedrock, update the game.'],['How do I pay?','Choose an item, send the money with one of the shown methods and enter the transaction ID. Staff check each payment by hand.'],['When do I get my item?','After staff confirm your payment. You can follow the order on the Support page.'],['Can I buy strong armor, tools or spawners?','No. You earn those in game, so everyone has the same chance. The store sells skins that change only the look.'],['How do I report a player or appeal a ban?','Send a ticket on the Support page and choose the right topic.'],['Is this an official Minecraft server?','No. Blue Elorian is run by its own team and is not connected with Mojang or Microsoft.']];
export const BOARDS = [['money','Money','$'],['kills','Kills',''],['playtime','Playtime in hours','']];
// Shown in the gallery together with the pictures that staff upload.
export const SHOTS = [['bg/night.jpg','Night by the frozen lake'],['bg/sunset.jpg','Sunrise over the water'],['bg/day.jpg','Flowers above the sea']];
