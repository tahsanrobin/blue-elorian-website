package blueelorian;

import com.google.gson.*;
import java.util.*;
import org.bukkit.*;
import org.bukkit.command.*;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.*;

/** The commands /market and /bounty. The rules and the safe are in Market. */
final class Trade {
    final Link link; final Market m; private final Map<UUID, long[]> asked = new HashMap<>(); private final Map<UUID, Long> last = new HashMap<>(); int beat;
    Trade(Link link) {
        this.link = link; m = new Market(link.getDataFolder(), new Market.Bank() {
            public boolean take(UUID w, double x) { return link.eco("withdrawPlayer", who(w), x); }
            public boolean give(UUID w, double x) { return link.eco("depositPlayer", who(w), x); }
        });
        if (m.broken) link.getLogger().severe("trades.json could not be read. The market stays closed so that nothing gets lost. Please send this file to the person who takes care of the plugin.");
    }
    OfflinePlayer who(UUID w) { Player p = link.getServer().getPlayer(w); return p != null ? p : link.getServer().getOfflinePlayer(w); }
    static String money(long n) { return "$" + String.format(Locale.ROOT, "%,d", n); }
    static long number(String t) { java.util.regex.Matcher x = java.util.regex.Pattern.compile("\\$?([0-9]{1,9})([kKmM]?)").matcher(t.replace(",", "")); return x.matches() ? Long.parseLong(x.group(1)) * (x.group(2).isEmpty() ? 1 : x.group(2).equalsIgnoreCase("k") ? 1000 : 1_000_000) : -1; }
    static void say(CommandSender p, String t) { p.sendMessage(ChatColor.AQUA + t); } static void warn(CommandSender p, String t) { p.sendMessage(ChatColor.GOLD + t); }
    static String nice(String id) { StringBuilder b = new StringBuilder(); for (String w : id.toLowerCase(Locale.ROOT).split("_")) b.append(b.length() > 0 ? " " : "").append(w.isEmpty() ? "" : Character.toUpperCase(w.charAt(0)) + w.substring(1)); return b.toString(); }
    static String roman(int n) { return n > 0 && n < 11 ? new String[]{"I","II","III","IV","V","VI","VII","VIII","IX","X"}[n - 1] : String.valueOf(n); }

    /** Describes an item by what it really is. A made-up name is shown in quotes behind the real one, so nobody can dress up a cheap item. */
    static Market.Goods goods(ItemStack i) {
        Market.Goods g = new Market.Goods(); g.type = i.getType().name(); g.count = i.getAmount(); StringBuilder t = new StringBuilder(i.getAmount() + " x " + nice(g.type)); Map<org.bukkit.enchantments.Enchantment, Integer> all = new LinkedHashMap<>(i.getEnchantments());
        if (i.hasItemMeta()) { ItemMeta x = i.getItemMeta(); if (x instanceof EnchantmentStorageMeta b) all.putAll(b.getStoredEnchants()); if (x.hasDisplayName()) { String n = Link.clean(x.getDisplayName()).replaceAll("[^\\p{L}\\p{N} _.,!'+-]", "").trim(); if (!n.isEmpty()) t.append(" \"").append(n, 0, Math.min(30, n.length())).append('"'); }
            int max = i.getType().getMaxDurability(); if (max > 0 && x instanceof Damageable d && d.hasDamage()) t.append(", ").append(Math.max(1, 100 - d.getDamage() * 100 / max)).append("% durability"); }
        all.forEach((e, n) -> g.ench.add(nice(e.getKey().getKey()) + " " + roman(n))); g.label = t.toString(); g.data = Base64.getEncoder().encodeToString(i.serializeAsBytes()); return g;
    }
    /** Things that could hide something else, or carry a text. */
    static String refuse(ItemStack i) {
        if (i == null || i.getType() == Material.AIR || i.getAmount() < 1) return "Hold the item in your hand first."; if (i.getType().name().matches("WRITTEN_BOOK|WRITABLE_BOOK")) return "Written books cannot be sold here.";
        if (i.hasItemMeta()) { ItemMeta x = i.getItemMeta(); if (x instanceof BundleMeta b && b.hasItems()) return "Empty the bundle first, so the buyer sees everything."; if (x instanceof BlockStateMeta b && b.hasBlockState() && b.getBlockState() instanceof org.bukkit.block.Container c && !c.getInventory().isEmpty()) return "Empty the box first, so the buyer sees everything."; }
        return null;
    }
    boolean open(Player p) {
        if (m.broken) { warn(p, "The market is closed. Staff have to look at it first."); return false; } if (!m.s.on && !p.isOp()) { warn(p, "The market is not open yet."); return false; } if (m.s.frozen.contains(p.getUniqueId().toString())) { warn(p, "Your trading is on hold. Please open a ticket on the Support page of our website."); return false; }
        if (link.there.getOrDefault(p.getName(), 0) < 1) { warn(p, "Please wait half a minute after you join."); return false; } if (p.getGameMode() != GameMode.SURVIVAL) { warn(p, "This works in survival mode only."); return false; } return true;
    }
    boolean slow(Player p) { long t = System.currentTimeMillis(); if (t - last.getOrDefault(p.getUniqueId(), 0L) < 3000) { warn(p, "Please wait 3 seconds."); return true; } last.put(p.getUniqueId(), t); return false; }
    static boolean sameNet(OfflinePlayer a, OfflinePlayer b) { return a instanceof Player x && b instanceof Player y && x.getAddress() != null && y.getAddress() != null && x.getAddress().getAddress() != null && x.getAddress().getAddress().equals(y.getAddress().getAddress()); }

    void claim(Player p, boolean loud) {
        int got = 0; while (m.waiting(p.getUniqueId()) > 0 && p.getInventory().firstEmpty() >= 0) {
            Market.Goods g = m.next(p.getUniqueId()); if (g == null) break; ItemStack i; try { i = ItemStack.deserializeBytes(Base64.getDecoder().decode(g.data)); } catch (RuntimeException e) { m.post("broken", g); m.save(); link.getLogger().severe("An item could not be read back, it is kept in trades.json: " + g.label + " for " + p.getName()); warn(p, "One item could not be read. Staff can see it, please open a ticket."); continue; }
            p.getInventory().addItem(i); got++; say(p, "You got: " + ChatColor.WHITE + g.label);
        }
        if (got > 0) p.saveData(); int n = m.waiting(p.getUniqueId()); if (n > 0) warn(p, n + " more waiting. Make room, then write /market claim"); else if (loud && got == 0) say(p, "Nothing is waiting for you.");
    }
    void show(Player p, Market.Offer o) { p.sendMessage(ChatColor.GOLD + "#" + o.id + " " + ChatColor.WHITE + o.goods.label + (o.goods.ench.isEmpty() ? "" : ChatColor.AQUA + " [" + String.join(", ", o.goods.ench) + "]") + ChatColor.GOLD + " " + money(o.price) + ChatColor.WHITE + " from " + o.name); }

    void market(Player p, String[] a) {
        String c = a.length == 0 ? "help" : a[0].toLowerCase(Locale.ROOT); long now = System.currentTimeMillis(); if (c.equals("help")) { say(p, "The safe market. The server keeps the item and the money, so nobody can cheat."); for (String l : List.of("/market sell <price>   sells what you hold", "/market list [page]", "/market buy <number>   then /market confirm", "/market cancel <number>   takes your offer back", "/market claim   gets waiting items")) p.sendMessage(ChatColor.WHITE + l); return; }
        if (!open(p)) return;
        switch (c) {
            case "list" -> { List<Market.Offer> l = m.s.offers.stream().filter(o -> !m.s.frozen.contains(o.seller)).toList(); if (l.isEmpty()) { say(p, "Nothing is for sale yet. Sell something with /market sell <price>"); return; } int pages = (l.size() + 7) / 8, g = a.length > 1 && a[1].matches("\\d{1,3}") ? Math.max(1, Math.min(pages, Integer.parseInt(a[1]))) : 1; say(p, "Market, page " + g + " of " + pages); l.stream().skip((g - 1) * 8L).limit(8).forEach(o -> show(p, o)); }
            case "sell" -> {
                long price = a.length > 1 ? number(a[1]) : -1; if (price < 1) { warn(p, "Hold the item and write the price: /market sell 5000"); return; } if (slow(p)) return; ItemStack i = p.getInventory().getItemInMainHand(); String no = refuse(i); if (no != null) { warn(p, no); return; }
                ItemStack keep = i.clone(); Market.Goods g; try { g = goods(keep); } catch (RuntimeException e) { warn(p, "This item cannot be sold here."); return; } if (g.data.length() > 24000) { warn(p, "This item cannot be sold here."); return; }
                p.getInventory().setItemInMainHand(null); no = m.sell(p.getUniqueId(), p.getName(), g, price, now); if (no != null) { p.getInventory().setItemInMainHand(keep); warn(p, no); return; } p.saveData(); say(p, "On the market: " + ChatColor.WHITE + g.label + ChatColor.GOLD + " for " + money(price)); p.sendMessage(ChatColor.WHITE + "The server keeps it for you. You get the money the moment it is sold."); }
            case "buy" -> { Market.Offer o = a.length > 1 && a[1].replace("#", "").matches("\\d{1,7}") ? m.offer(Integer.parseInt(a[1].replace("#", ""))) : null; if (o == null) { warn(p, "Write the number of the offer: /market buy 12"); return; } asked.put(p.getUniqueId(), new long[]{o.id, o.price, now}); show(p, o); say(p, "Buy this for " + money(o.price) + "? Write /market confirm within 30 seconds."); }
            case "confirm" -> { long[] q = asked.remove(p.getUniqueId()); if (q == null || now - q[2] > 30000) { warn(p, "Choose an offer first: /market buy <number>"); return; } if (slow(p)) { asked.put(p.getUniqueId(), q); return; } Market.Offer o = m.offer((int) q[0]); Player seller = o == null ? null : link.getServer().getPlayer(UUID.fromString(o.seller)); String no = m.buy(p.getUniqueId(), p.getName(), (int) q[0], q[1], sameNet(p, seller), now); if (no != null) { warn(p, no); return; } say(p, "Paid " + money(q[1]) + "."); claim(p, false); if (seller != null) say(seller, p.getName() + " bought your " + o.goods.label + ". You got " + money(o.price) + "."); }
            case "cancel" -> { if (a.length < 2 || !a[1].replace("#", "").matches("\\d{1,7}")) { warn(p, "Write the number: /market cancel 12"); return; } if (slow(p)) return; String no = m.cancel(p.getUniqueId(), Integer.parseInt(a[1].replace("#", "")), now); if (no != null) warn(p, no); else claim(p, false); }
            case "claim" -> { if (slow(p)) return; m.settle(p.getUniqueId().toString()); claim(p, true); }
            default -> market(p, new String[0]);
        }
    }
    void bounty(Player p, String[] a) {
        long now = System.currentTimeMillis(); String c = a.length == 0 ? "help" : a[0].toLowerCase(Locale.ROOT);
        if (c.equals("help")) { say(p, "The wanted board. Win a fair fight against a wanted player and the server pays you."); for (String l : List.of("/bounty list", "/bounty set <player> <money> <challenge|revenge|raid|fun>", "/bounty cancel <player>   after 24 hours, money back")) p.sendMessage(ChatColor.WHITE + l); return; } if (!open(p)) return;
        if (c.equals("list")) { JsonArray w = m.view().getAsJsonArray("wanted"); if (w.isEmpty()) say(p, "Nobody is wanted right now."); int n = 0; for (JsonElement e : w) if (n++ < 10) p.sendMessage(ChatColor.GOLD + money(e.getAsJsonObject().get("sum").getAsLong()) + ChatColor.WHITE + " " + e.getAsJsonObject().get("t").getAsString()); return; }
        if (c.equals("cancel") && a.length > 1) { if (slow(p)) return; String no = m.unbounty(p.getUniqueId(), a[1], now); if (no != null) warn(p, no); else say(p, "The bounty is gone and your money is back."); return; }
        if (!c.equals("set") || a.length < 3) { bounty(p, new String[0]); return; } if (slow(p)) return; OfflinePlayer t = link.getServer().getPlayerExact(a[1]); if (t == null) t = link.getServer().getOfflinePlayerIfCached(a[1]); if (t == null || t.getName() == null) { warn(p, "This player was never here."); return; }
        if (t.getStatistic(Statistic.PLAY_ONE_MINUTE) < 144000) { warn(p, "New players are protected for their first 2 hours."); return; } String why = a.length > 3 ? a[3].toLowerCase(Locale.ROOT) : "challenge"; long sum = number(a[2]); String no = m.bounty(p.getUniqueId(), p.getName(), t.getUniqueId(), t.getName(), sum, why, sameNet(p, t), now); if (no != null) { warn(p, no); return; }
        say(p, "The bounty is on the board. The server keeps your " + money(sum) + "."); if (t instanceof Player x) warn(x, "Somebody set a bounty of " + money(sum) + " on you. " + Market.WHY.get(why) + "!");
    }
    void killed(Player killer, Player target) {
        if (!m.s.on || m.broken || killer.getGameMode() != GameMode.SURVIVAL) return; String no = sameNet(killer, target) ? "same internet connection" : link.sameTeam(killer.getName(), target.getName()) ? "same team" : null; long sum = m.killed(killer.getUniqueId(), killer.getName(), target.getUniqueId(), target.getName(), no, System.currentTimeMillis());
        if (sum > 0) link.getServer().broadcastMessage(ChatColor.GOLD + killer.getName() + ChatColor.WHITE + " won the bounty on " + ChatColor.GOLD + target.getName() + ChatColor.WHITE + ": " + ChatColor.GOLD + money(sum)); else if (sum < 0) warn(killer, "This bounty is not paid. Friends, teams and the same two players twice in a week do not count. Staff can see it.");
    }
    void tick() { if (++beat % 10 == 3) m.clean(System.currentTimeMillis()); if (beat % 2 == 0) for (Player p : link.getServer().getOnlinePlayers()) if (link.there.getOrDefault(p.getName(), 0) == 2 && m.waiting(p.getUniqueId()) > 0) say(p, "Something waits for you on the market. Write /market claim"); }
    /** Adds the list and the newest steps to the message for the website. */
    void into(JsonObject o, int beat) { if (m.broken) return; if (m.changed || beat % 20 == 3) { m.changed = false; o.add("market", m.view()); } JsonArray l = new JsonArray(); while (!m.s.log.isEmpty() && l.size() < 25) l.add(m.s.log.remove(0)); if (!l.isEmpty()) { o.add("trades", l); if (!m.s.log.isEmpty()) m.changed = true; m.save(); } }
    void again(JsonObject o) { if (o.has("trades")) { int i = 0; for (JsonElement e : o.getAsJsonArray("trades")) m.s.log.add(i++, e.getAsJsonObject()); m.save(); } }
    /** Console:  belink market on|off|status|remove <number>|freeze <player>|free <player>   and   belink bounty clear <player> */
    boolean console(CommandSender s, String[] a) {
        long now = System.currentTimeMillis(); String c = a.length > 1 ? a[1].toLowerCase(Locale.ROOT) : "status";
        if (a[0].equalsIgnoreCase("bounty")) { if (a.length < 3 || !c.equals("clear")) { s.sendMessage("Write: belink bounty clear <player>"); return true; } int n = 0; for (Market.Bounty b : List.copyOf(m.s.bounties)) if (b.targetName.equalsIgnoreCase(a[2]) && m.drop(b, "removed by staff", now) == null) n++; s.sendMessage(n + " bounties removed, the money went back."); return true; }
        if (m.broken) { s.sendMessage("trades.json could not be read. The market is closed until this file is repaired."); return true; }
        if (c.equals("on") || c.equals("off")) { if (c.equals("on") && !link.hasEco()) { s.sendMessage("No economy was found through Vault, so the market cannot open."); return true; } m.s.on = c.equals("on"); m.changed = true; m.save(); s.sendMessage(m.s.on ? "The market and the wanted board are open for everyone." : "The market and the wanted board are closed. Only OPs can test them. Items and money stay safe."); return true; }
        if (c.equals("remove") && a.length > 2 && a[2].matches("\\d{1,7}")) { Market.Offer o = m.offer(Integer.parseInt(a[2])); if (o == null) s.sendMessage("No offer with this number."); else { String no = m.back(o, "removed by staff", now); s.sendMessage(no != null ? no : "Removed. The item went back to " + o.name + "."); } return true; }
        if ((c.equals("freeze") || c.equals("free")) && a.length > 2) { OfflinePlayer t = link.getServer().getOfflinePlayerIfCached(a[2]); if (t == null) { s.sendMessage("This player was never here."); return true; } if (c.equals("freeze")) m.s.frozen.add(t.getUniqueId().toString()); else m.s.frozen.remove(t.getUniqueId().toString()); m.note(c.equals("freeze") ? "on hold" : "free again", a[2], "", "", 0, "", now); m.save(); s.sendMessage(c.equals("freeze") ? a[2] + " cannot trade now, and the offers are hidden." : a[2] + " can trade again."); return true; }
        s.sendMessage("Market: " + (m.s.on ? "open" : "closed, only OPs can test") + " | Offers: " + m.s.offers.size() + " | Bounties: " + m.s.bounties.size() + " | Items waiting: " + m.s.mail.values().stream().mapToInt(List::size).sum() + " | On hold: " + m.s.frozen.size() + " | Economy: " + (link.hasEco() ? "found" : "not found")); s.sendMessage("belink market on | off | remove <number> | freeze <player> | free <player>    belink bounty clear <player>"); return true;
    }
}
