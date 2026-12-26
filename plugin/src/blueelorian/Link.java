package blueelorian;

import com.google.gson.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.bukkit.*;
import org.bukkit.command.*;
import org.bukkit.configuration.file.*;
import org.bukkit.entity.*;
import org.bukkit.event.*;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.player.*;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.profile.PlayerTextures;

/** Sends server news to the website. The website can never run a command here. */
public final class Link extends JavaPlugin implements Listener {
    static final int MAX_KILLS = 20;
    File dataFile; YamlConfiguration data;
    int votes, mobs, blocks, minutes, beat;          // counted since the last message that arrived
    final List<JsonObject> kills = new ArrayList<>();
    final Map<String, String> codes = new LinkedHashMap<>(); final Map<String, Long> asked = new HashMap<>(); // sign-in codes for the website
    final Map<String, JsonObject> given = new LinkedHashMap<>(); // orders that were delivered, told to the website
    final Map<String, Integer> there = new HashMap<>();          // how many beats each player has been online
    static final java.security.SecureRandom LUCK = new java.security.SecureRandom();
    static final int TOP_PAY = 300000;
    final Set<String> paid = new LinkedHashSet<>();  // mission rewards that were paid, told to the website
    final Set<String> shown = new HashSet<>();       // players whose stats were sent since they joined
    final Map<String, JsonObject> left = new LinkedHashMap<>(); // stats of players who just left
    List<String> bosses = new ArrayList<>();
    JsonObject waiting;                              // a message that has not arrived yet, sent again with the same id
    final Deque<OfflinePlayer> past = new ArrayDeque<>(); // everyone who played before, sent a few at a time so nothing lags
    boolean listed; boolean busy; String state = "not connected yet"; String lastProblem = ""; String teamState = "no team plugin found"; Sea sea; Trade trade;

    @Override public void onEnable() {
        saveDefaultConfig();
        dataFile = new File(getDataFolder(), "data.yml"); data = YamlConfiguration.loadConfiguration(dataFile);
        votes = data.getInt("votes"); mobs = data.getInt("mobs"); blocks = data.getInt("blocks"); minutes = data.getInt("minutes");
        trade = new Trade(this); getServer().getPluginManager().registerEvents(this, this); hookVotes();
        if (getConfig().getInt("hide-passwords", 1) != 0) try { Hide.begin(); } catch (RuntimeException | LinkageError e) { getLogger().warning("Login passwords could not be hidden from the console: " + e); }
        getServer().getScheduler().runTaskTimer(this, this::tick, 100L, 600L); // every 30 seconds
        if (key().isEmpty()) getLogger().info("Not connected. Make a key on the website, then type: belink key YOUR_KEY");
    }
    @Override public void onDisable() { giveBack(); save(); try { Hide.finish(); } catch (RuntimeException | LinkageError ignored) { /* the server is stopping */ } }

    String key() { return String.valueOf(getConfig().getString("key", "")).trim(); }
    void save() {
        data.set("votes", votes); data.set("mobs", mobs); data.set("blocks", blocks); data.set("minutes", minutes); if (sea != null) data.set("roster", sea.save());
        try { data.save(dataFile); } catch (IOException e) { getLogger().warning("Could not save data.yml: " + e.getMessage()); }
    }
    /** Puts the counts of an unsent message back, so nothing is lost when the server stops. */
    void giveBack() {
        if (waiting == null) return; if (trade != null) trade.again(waiting); JsonObject c = waiting.getAsJsonObject("counts");
        votes += c.get("votes").getAsInt(); mobs += c.get("mobs").getAsInt(); blocks += c.get("blocks").getAsInt(); minutes += c.get("minutes").getAsInt(); waiting = null;
    }

    // ---------- counting ----------
    @SuppressWarnings("unchecked") void hookVotes() { // works with Votifier and NuVotifier, and without them
        try {
            org.bukkit.plugin.Plugin v = getServer().getPluginManager().getPlugin("Votifier"); if (v == null) v = getServer().getPluginManager().getPlugin("NuVotifier"); if (v == null) return;
            Class<? extends Event> c = (Class<? extends Event>) Class.forName("com.vexsoftware.votifier.model.VotifierEvent", true, v.getClass().getClassLoader());
            getServer().getPluginManager().registerEvent(c, this, EventPriority.MONITOR, (l, e) -> { if (c.isInstance(e)) votes++; }, this);
            getLogger().info("Votes are counted through " + v.getName() + ".");
        } catch (ReflectiveOperationException | LinkageError e) { getLogger().warning("Votes cannot be counted: " + e); }
    }
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true) public void onBreak(BlockBreakEvent e) { blocks++; }
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true) public void onDeath(EntityDeathEvent e) {
        LivingEntity m = e.getEntity(); Player p = m.getKiller(); if (p == null) return; if (m instanceof Player dead) { if (trade != null && dead != p) trade.killed(p, dead); return; } mobs++;
        if (m.getMaxHealth() < getConfig().getDouble("boss-min-health", 100)) return;
        String boss = bossName(m.getCustomName(), m.getType().name(), bosses); if (boss == null || kills.size() >= MAX_KILLS) return;
        JsonObject k = new JsonObject(); k.addProperty("boss", boss); k.addProperty("by", p.getName()); k.addProperty("at", System.currentTimeMillis()); kills.add(k);
    }
    @EventHandler public void onXp(PlayerExpChangeEvent e) { if (e.getAmount() > 0 && System.currentTimeMillis() < data.getLong("xp-until")) e.setAmount(e.getAmount() * 2); }
    @EventHandler public void onQuit(PlayerQuitEvent e) { shown.remove(e.getPlayer().getName()); if (left.size() < 40 && !hidden(e.getPlayer())) left.put(e.getPlayer().getName(), stats(e.getPlayer())); }

    /** A player's own join message, for ranks with the permission blueelorian.joinmessage. */
    @EventHandler(priority = EventPriority.HIGH) public void onJoin(PlayerJoinEvent e) {
        Player p = e.getPlayer(); String t = data.getString("join." + p.getUniqueId()); if (t == null || t.isEmpty() || e.getJoinMessage() == null || !p.hasPermission("blueelorian.joinmessage")) return; // no message from other plugins means the player is hidden
        e.setJoinMessage(ChatColor.GOLD + "\u00bb " + ChatColor.AQUA + p.getName() + ChatColor.WHITE + " " + Ranks.paint(t));
    }
    void joinMessage(Player p, String[] a) {
        String at = "join." + p.getUniqueId(), t = String.join(" ", a).trim(); if (!p.hasPermission("blueelorian.joinmessage")) { p.sendMessage(ChatColor.GOLD + "A join message comes with the MVP rank. See the store on our website."); return; }
        if (t.isEmpty()) { String now = data.getString(at); p.sendMessage(ChatColor.AQUA + "Your join message: " + ChatColor.WHITE + (now == null || now.isEmpty() ? "none" : Ranks.paint(now))); p.sendMessage(ChatColor.WHITE + "Change it: /joinmessage is here to win!   Turn it off: /joinmessage off"); return; }
        if (t.equalsIgnoreCase("off")) { data.set(at, null); save(); p.sendMessage(ChatColor.AQUA + "Your join message is off."); return; }
        String no = Ranks.refuse(t); if (no != null) { p.sendMessage(ChatColor.GOLD + no); return; } data.set(at, t); save(); p.sendMessage(ChatColor.AQUA + "Saved. Everyone sees: " + ChatColor.GOLD + "\u00bb " + ChatColor.AQUA + p.getName() + ChatColor.WHITE + " " + Ranks.paint(t));
    }
    /** Runs the setup one command after the other, so LuckPerms can keep up. */
    void setupRanks(CommandSender s) {
        List<String> l = Ranks.commands(groups()); int i = 0; for (String c : l) getServer().getScheduler().runTaskLater(this, () -> getServer().dispatchCommand(getServer().getConsoleSender(), c), 10L * ++i);
        Set<String> all = new LinkedHashSet<>(allowed()); all.addAll(Ranks.deliveries()); getConfig().set("deliver-commands", new ArrayList<>(all)); saveConfig();
        String uc = Ranks.cosmeticsFile(new File(getDataFolder().getAbsoluteFile().getParentFile(), "UltraCosmetics")); getServer().getScheduler().runTaskLater(this, () -> s.sendMessage("Ranks are ready: vip, vip+, mvp, mvp+. Automatic delivery is on for them. " + uc), 10L * ++i);
        s.sendMessage("Setting up the ranks. This takes about " + (l.size() / 2 + 1) + " seconds, please wait.");
    }
    static String plain(String s) { return s == null ? "" : s.replaceAll("(?i)[\u00a7&](x|#[0-9a-f]{6}|[0-9a-fk-or])", "").toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", ""); }
    static String bossName(String custom, String type, List<String> list) {
        String c = plain(custom), t = plain(type), best = null;
        for (String b : list) { String p = plain(b); if (!p.isEmpty() && (t.equals(p) || c.contains(p)) && (best == null || p.length() > plain(best).length())) best = b; }
        return best;
    }

    // ---------- the message ----------
    JsonObject stats(Player p) {
        JsonObject o = new JsonObject(); o.addProperty("n", p.getName()); o.addProperty("rank", rank(p));
        o.addProperty("play", p.getStatistic(Statistic.PLAY_ONE_MINUTE) / 1200); // this statistic is in ticks
        o.addProperty("kills", p.getStatistic(Statistic.PLAYER_KILLS)); o.addProperty("deaths", p.getStatistic(Statistic.DEATHS)); o.addProperty("mobs", p.getStatistic(Statistic.MOB_KILLS));
        more(o, p); o.addProperty("level", p.getLevel()); o.addProperty("first", p.getFirstPlayed()); Double m = money(p); if (m != null) o.addProperty("money", Math.floor(m));
        try {
            PlayerTextures t = p.getPlayerProfile().getTextures(); URL u = t.getSkin();
            if (u != null) { o.addProperty("skin", u.getPath().replaceAll(".*/", "")); o.addProperty("slim", t.getSkinModel() == PlayerTextures.SkinModel.SLIM); }
        } catch (RuntimeException ignored) { /* no skin data, the website draws a plain one */ }
        return o;
    }
    /** The names of the LuckPerms groups that already exist. */
    Set<String> groups() {
        Set<String> r = new HashSet<>();
        try {
            for (Class<?> c : getServer().getServicesManager().getKnownServices()) if (c.getName().equals("net.luckperms.api.LuckPerms")) {
                ClassLoader l = c.getClassLoader(); Object m = c.getMethod("getGroupManager").invoke(getServer().getServicesManager().load(c));
                for (Object g : (Iterable<?>) Class.forName("net.luckperms.api.model.group.GroupManager", true, l).getMethod("getLoadedGroups").invoke(m)) r.add(String.valueOf(Class.forName("net.luckperms.api.model.group.Group", true, l).getMethod("getName").invoke(g)));
            }
        } catch (ReflectiveOperationException | LinkageError e) { getLogger().warning("The LuckPerms groups could not be read: " + e); }
        return r;
    }
    /** The main LuckPerms group, or an empty text without LuckPerms. */
    String rank(Player p) {
        try {
            for (Class<?> c : getServer().getServicesManager().getKnownServices()) if (c.getName().equals("net.luckperms.api.LuckPerms")) {
                Object api = getServer().getServicesManager().load(c); ClassLoader l = c.getClassLoader();
                Object users = c.getMethod("getUserManager").invoke(api);
                Object user = Class.forName("net.luckperms.api.model.user.UserManager", true, l).getMethod("getUser", UUID.class).invoke(users, p.getUniqueId());
                return user == null ? "" : String.valueOf(Class.forName("net.luckperms.api.model.user.User", true, l).getMethod("getPrimaryGroup").invoke(user));
            }
        } catch (ReflectiveOperationException | LinkageError ignored) { /* rank stays empty */ }
        return "";
    }
    /** The balance from the economy plugin through Vault, or null without one. */
    Double money(OfflinePlayer p) {
        try {
            for (Class<?> c : getServer().getServicesManager().getKnownServices()) if (c.getName().equals("net.milkbowl.vault.economy.Economy")) {
                Object eco = getServer().getServicesManager().load(c); if (eco == null) return null;
                double v = ((Number) c.getMethod("getBalance", OfflinePlayer.class).invoke(eco, p)).doubleValue(); return Double.isFinite(v) ? v : null;
            }
        } catch (ReflectiveOperationException | RuntimeException | LinkageError ignored) { /* the card has no money then */ }
        return null;
    }
    static final String[] HEX = {"#5b6f9e","#5b7fff","#3fbf5f","#3fbfbf","#e05555","#c65fd6","#ffb02e","#c0c8d4","#8593a8","#7b8cff","#55ff7f","#55ffff","#ff7070","#ff7fe0","#ffff70","#ffffff"}; // &0 to &f, light enough to read on the website
    /** Teams of the BetterTeams plugin, or null without it. Sent every 10 minutes. */
    JsonArray teams() {
        org.bukkit.plugin.Plugin bt = getServer().getPluginManager().getPlugin("BetterTeams"); if (bt == null) return null;
        try {
            ClassLoader l = bt.getClass().getClassLoader(); Class<?> T = Class.forName("com.booksaw.betterTeams.Team", true, l), M = Class.forName("com.booksaw.betterTeams.team.TeamManager", true, l), P = Class.forName("com.booksaw.betterTeams.TeamPlayer", true, l);
            Map<?, ?> all = (Map<?, ?>) M.getMethod("getLoadedTeamListClone").invoke(T.getMethod("getTeamManager").invoke(null)); List<JsonObject> list = new ArrayList<>();
            for (Object t : all.values()) {
                JsonObject o = new JsonObject(); JsonArray m = new JsonArray(); o.addProperty("id", String.valueOf(T.getMethod("getID").invoke(t)).replace("-", "").substring(0, 12)); o.addProperty("name", clean(T.getMethod("getName").invoke(t))); o.addProperty("tag", clean(T.getMethod("getOriginalTag").invoke(t)));
                String c = String.valueOf(T.getMethod("getColor").invoke(t)); int k = c.length() == 2 ? "0123456789abcdef".indexOf(c.charAt(1)) : -1; if (k >= 0) o.addProperty("color", HEX[k]);
                o.addProperty("score", (Number) T.getMethod("getScore").invoke(t)); o.addProperty("level", (Number) T.getMethod("getLevel").invoke(t)); double cash = ((Number) T.getMethod("getMoney").invoke(t)).doubleValue(); o.addProperty("money", Double.isFinite(cash) ? Math.floor(cash) : 0);
                Object set = T.getMethod("getMembers").invoke(t); Map<String, JsonObject> sorted = new TreeMap<>(); // owners first, then by name, so the list only changes when the team changes
                for (Object p : (Iterable<?>) set.getClass().getMethod("getClone").invoke(set)) { String n = ((OfflinePlayer) P.getMethod("getPlayer").invoke(p)).getName(); if (n == null) continue; String r = String.valueOf(P.getMethod("getRank").invoke(p)); JsonObject x = new JsonObject(); x.addProperty("n", n); x.addProperty("r", r); sorted.put((r.equals("OWNER") ? "0" : r.equals("ADMIN") ? "1" : "2") + n.toLowerCase(Locale.ROOT), x); }
                for (JsonObject x : sorted.values()) if (m.size() < 40) m.add(x);
                o.add("members", m); list.add(o);
            }
            list.sort((a, b) -> b.get("score").getAsInt() != a.get("score").getAsInt() ? Integer.compare(b.get("score").getAsInt(), a.get("score").getAsInt()) : b.getAsJsonArray("members").size() != a.getAsJsonArray("members").size() ? b.getAsJsonArray("members").size() - a.getAsJsonArray("members").size() : a.get("id").getAsString().compareTo(b.get("id").getAsString()));
            JsonArray r = new JsonArray(); for (JsonObject o : list.subList(0, Math.min(60, list.size()))) r.add(o); teamState = String.valueOf(list.size()); return r;
        } catch (ReflectiveOperationException | RuntimeException | LinkageError e) { if (!teamState.equals("could not be read")) getLogger().warning("BetterTeams could not be read: " + e); teamState = "could not be read"; return null; }
    }
    /** Teams of the SeaTeams plugin, through PlaceholderAPI. Sent every 2 minutes. */
    void seaTeams(JsonObject o) {
        org.bukkit.plugin.PluginManager m = getServer().getPluginManager(); if (m.getPlugin("BetterTeams") != null || m.getPlugin("SeaTeams") == null) return;
        org.bukkit.plugin.Plugin papi = m.getPlugin("PlaceholderAPI"); if (papi == null) { teamState = "SeaTeams needs PlaceholderAPI"; return; }
        try {
            if (sea == null) { java.lang.reflect.Method f = Class.forName("me.clip.placeholderapi.PlaceholderAPI", true, papi.getClass().getClassLoader()).getMethod("setPlaceholders", OfflinePlayer.class, String.class); sea = new Sea((p, t) -> { try { return (String) f.invoke(null, p, t); } catch (ReflectiveOperationException e) { return null; } }, data.getString("roster")); }
            List<Player> on = new ArrayList<>(); for (Player p : getServer().getOnlinePlayers()) if (!hidden(p)) on.add(p); sea.step(on, () -> getServer().getOfflinePlayers());
            if (beat % 4 != 2 && beat > 2) return; JsonArray t = sea.teams(); teamState = t.size() + " (SeaTeams)"; if (t.size() > 0 || sea.ready) { o.add("teams", t); o.addProperty("teamsReady", sea.ready); }
        } catch (ReflectiveOperationException | RuntimeException | LinkageError e) { if (!teamState.equals("could not be read")) getLogger().warning("SeaTeams could not be read: " + e); teamState = "could not be read"; }
    }
    static String clean(Object s) { return s == null ? "" : String.valueOf(s).replaceAll("(?i)[\u00a7&](x|#[0-9a-f]{6}|[0-9a-fk-or])", ""); }
    /** Numbers for the missions on the website. */
    static void more(JsonObject o, OfflinePlayer p) {
        o.addProperty("fish", p.getStatistic(Statistic.FISH_CAUGHT)); o.addProperty("bred", p.getStatistic(Statistic.ANIMALS_BRED)); o.addProperty("trades", p.getStatistic(Statistic.TRADED_WITH_VILLAGER)); o.addProperty("enchants", p.getStatistic(Statistic.ITEM_ENCHANTED));
        o.addProperty("walk", ((long) p.getStatistic(Statistic.WALK_ONE_CM) + p.getStatistic(Statistic.SPRINT_ONE_CM)) / 100);
    }
    /** Highest money for one mission. 10000 was the old standard in version 1.3.0, so it counts as 300000 unless it was chosen with: belink max */
    int maxPay() { int m = getConfig().getInt("mission-max-money", TOP_PAY); return m == 10000 && !data.getBoolean("max-chosen") ? TOP_PAY : Math.max(0, Math.min(m, TOP_PAY)); }
    /** Pays the money for finished missions. Each mission has its own id, so nobody is paid twice. */
    void pay(JsonArray list) {
        List<String> done = new ArrayList<>(data.getStringList("paid")); boolean changed = false;
        for (JsonElement e : list) {
            JsonObject x = e.getAsJsonObject(); String id = x.get("id").getAsString(); if (done.contains(id)) { paid.add(id); continue; }
            int sum = Math.min(x.get("money").getAsInt(), maxPay()); if (sum <= 0) { paid.add(id); continue; }
            String name = x.get("n").getAsString(); Player on = getServer().getPlayerExact(name); OfflinePlayer p = on != null ? on : getServer().getOfflinePlayerIfCached(name); if (p == null) continue; // tried again later
            if (!deposit(p, sum)) continue;
            done.add(id); paid.add(id); changed = true; if (on != null) on.sendMessage(ChatColor.AQUA + "Mission done: " + ChatColor.WHITE + x.get("title").getAsString().replace('\u00a7', ' ') + ChatColor.GOLD + " +$" + String.format(Locale.ROOT, "%,d", sum));
        }
        if (changed) { data.set("paid", done.size() > 500 ? new ArrayList<>(done.subList(done.size() - 500, done.size())) : done); save(); }
    }
    boolean deposit(OfflinePlayer p, double sum) {
        try {
            for (Class<?> c : getServer().getServicesManager().getKnownServices()) if (c.getName().equals("net.milkbowl.vault.economy.Economy")) {
                Object eco = getServer().getServicesManager().load(c); if (eco == null) return false; Object r = c.getMethod("depositPlayer", OfflinePlayer.class, double.class).invoke(eco, p, sum);
                return Boolean.TRUE.equals(r.getClass().getMethod("transactionSuccess").invoke(r));
            }
        } catch (ReflectiveOperationException | RuntimeException | LinkageError e) { getLogger().warning("A mission reward could not be paid: " + e); }
        return false;
    }
    /** One step with the economy plugin. When its answer is unclear, the balance before and after decides, so no money can get lost. */
    boolean eco(String what, OfflinePlayer p, double sum) {
        boolean out = what.equals("withdrawPlayer"); Double before = money(p); if (before == null || !(sum > 0) || out && before < sum) return false; boolean yes = false;
        try {
            for (Class<?> c : getServer().getServicesManager().getKnownServices()) if (c.getName().equals("net.milkbowl.vault.economy.Economy")) {
                Object eco = getServer().getServicesManager().load(c); if (eco == null) return false; Object r = c.getMethod(what, OfflinePlayer.class, double.class).invoke(eco, p, sum); yes = Boolean.TRUE.equals(r.getClass().getMethod("transactionSuccess").invoke(r)); break;
            }
        } catch (ReflectiveOperationException | RuntimeException | LinkageError e) { getLogger().warning("The economy gave an unclear answer, the balance is checked: " + e); }
        Double after = money(p); if (after == null) return yes; double moved = out ? before - after : after - before; return Math.abs(moved - sum) < 0.02 + sum * 1e-9;
    }
    boolean hasEco() { for (Class<?> c : getServer().getServicesManager().getKnownServices()) if (c.getName().equals("net.milkbowl.vault.economy.Economy")) return true; return false; }
    boolean sameTeam(String a, String b) {
        JsonArray t = null; try { t = sea != null ? sea.teams() : teams(); } catch (RuntimeException ignored) { /* no teams known */ } if (t == null) return false;
        for (JsonElement e : t) { boolean x = false, y = false; for (JsonElement q : e.getAsJsonObject().getAsJsonArray("members")) { String n = q.getAsJsonObject().get("n").getAsString(); x |= n.equalsIgnoreCase(a); y |= n.equalsIgnoreCase(b); } if (x && y) return true; } return false;
    }
    List<String> allowed() { return getConfig().getStringList("deliver-commands"); }
    /** Gives paid orders. Only a command that this server's owner allowed with  belink allow  can run, so the website cannot make up its own. */
    void give(JsonArray list) {
        List<String> done = new ArrayList<>(data.getStringList("given"));
        for (JsonElement e : list) {
            JsonObject x = e.getAsJsonObject(), say = new JsonObject(); String id = x.get("id").getAsString(), n = x.get("n").getAsString(); say.addProperty("id", id); if (done.contains(id)) { given.put(id, say); continue; }
            if (!n.matches("\\.?[A-Za-z0-9_]{2,20}")) continue; List<String> cmds = new ArrayList<>(); String bad = null; for (JsonElement c : x.getAsJsonArray("cmds")) { if (!allowed().contains(c.getAsString())) bad = c.getAsString(); cmds.add(c.getAsString()); }
            if (bad != null) { say.addProperty("no", "Not allowed on the server: " + bad); given.put(id, say); continue; }
            Player p = getServer().getPlayerExact(n); if (p == null || there.getOrDefault(n, 0) < 2) continue; // waits until the player is in the game and signed in
            done.add(id); data.set("given", done.size() > 500 ? new ArrayList<>(done.subList(done.size() - 500, done.size())) : done); save(); // written down first, so nothing is given twice
            for (String c : cmds) getServer().dispatchCommand(getServer().getConsoleSender(), c.replace("{player}", n));
            p.sendMessage(ChatColor.AQUA + "Your order arrived: " + ChatColor.WHITE + x.get("what").getAsString().replace('\u00a7', ' ') + ChatColor.GOLD + " Thank you!"); getLogger().info("Order " + id + " given to " + n + "."); given.put(id, say);
        }
    }
    /** Numbers of a player who is not online now, so the top lists are complete. */
    JsonObject pastStats(OfflinePlayer p) {
        JsonObject o = new JsonObject(); o.addProperty("n", p.getName()); o.addProperty("off", true); o.addProperty("seen", p.getLastPlayed()); o.addProperty("first", p.getFirstPlayed());
        o.addProperty("play", p.getStatistic(Statistic.PLAY_ONE_MINUTE) / 1200); o.addProperty("kills", p.getStatistic(Statistic.PLAYER_KILLS)); o.addProperty("deaths", p.getStatistic(Statistic.DEATHS)); o.addProperty("mobs", p.getStatistic(Statistic.MOB_KILLS)); more(o, p);
        Double m = money(p); if (m != null) o.addProperty("money", Math.floor(m)); return o;
    }
    boolean hidden(Player p) { return p.hasMetadata("vanished"); } // set by the common vanish plugins
    void tick() {
        minutes += beat % 2 == 0 ? getServer().getOnlinePlayers().size() : 0; beat++;
        there.keySet().removeIf(n -> getServer().getPlayerExact(n) == null); for (Player p : getServer().getOnlinePlayers()) there.merge(p.getName(), 1, Integer::sum);
        if (trade != null) trade.tick(); push();
    }
    void push() {
        if (busy || key().isEmpty()) return;
        if (waiting == null) waiting = message();
        send(waiting);
    }
    JsonObject message() {
        World w = getServer().getWorld(String.valueOf(getConfig().getString("world", ""))); if (w == null) w = getServer().getWorlds().get(0);
        JsonObject o = new JsonObject(), c = new JsonObject(); JsonArray names = new JsonArray(), players = new JsonArray(), k = new JsonArray();
        o.addProperty("id", UUID.randomUUID().toString()); o.addProperty("v", 6); if (trade != null) trade.into(o, beat); JsonArray cs = new JsonArray(); codes.forEach((n, z) -> { JsonObject x = new JsonObject(); x.addProperty("n", n); x.addProperty("code", z); cs.add(x); }); codes.clear(); o.add("codes", cs); JsonArray gv = new JsonArray(), al = new JsonArray(); for (JsonObject g : given.values()) if (gv.size() < 6) gv.add(g); for (JsonElement x : gv) given.remove(x.getAsJsonObject().get("id").getAsString()); o.add("given", gv); for (String x : allowed()) al.add(x); o.add("allowed", al); if (beat % 20 == 1) { JsonArray t = teams(); if (t != null) o.add("teams", t); } seaTeams(o); JsonArray pd = new JsonArray(); for (String i : paid) pd.add(i); paid.clear(); o.add("paid", pd); o.addProperty("time", w.getTime()); o.addProperty("storm", w.hasStorm()); o.addProperty("thunder", w.isThundering());
        for (Player p : getServer().getOnlinePlayers()) { if (hidden(p)) continue; if (names.size() < 100) names.add(p.getName()); if ((beat % 10 == 1 || !shown.contains(p.getName())) && players.size() < 40) { players.add(stats(p)); shown.add(p.getName()); } } // stats every 5 minutes
        for (JsonObject s : left.values()) if (players.size() < 60) players.add(s); left.clear();
        if (!listed) { listed = true; int n = 0; for (OfflinePlayer p : getServer().getOfflinePlayers()) if (p.getName() != null && n++ < 3000) past.add(p); }
        for (int i = 0; i < 4 && !past.isEmpty(); i++) { OfflinePlayer p = past.poll(); try { if (!p.isOnline()) players.add(pastStats(p)); } catch (RuntimeException ignored) { /* a broken player file is skipped */ } }
        for (JsonObject x : kills) k.add(x); kills.clear();
        c.addProperty("votes", votes); c.addProperty("mobs", mobs); c.addProperty("blocks", blocks); c.addProperty("minutes", minutes); votes = mobs = blocks = minutes = 0;
        o.add("names", names); o.add("players", players); o.add("kills", k); o.add("counts", c); return o;
    }
    void send(JsonObject m) {
        busy = true; String body = m.toString(), key = key(), site = String.valueOf(getConfig().getString("site", "")).replaceAll("/+$", "");
        getServer().getScheduler().runTaskAsynchronously(this, () -> {
            int code = 0; String text = "";
            try {
                HttpURLConnection h = (HttpURLConnection) URI.create(site + "/api/server/push").toURL().openConnection();
                h.setConnectTimeout(8000); h.setReadTimeout(10000); h.setInstanceFollowRedirects(false); h.setRequestMethod("POST"); h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json"); h.setRequestProperty("Authorization", "Bearer " + key); h.setRequestProperty("User-Agent", "BlueElorianLink/1.8");
                try (OutputStream out = h.getOutputStream()) { out.write(body.getBytes(StandardCharsets.UTF_8)); }
                code = h.getResponseCode(); try (InputStream in = code < 400 ? h.getInputStream() : h.getErrorStream()) { if (in != null) text = new String(in.readNBytes(60000), StandardCharsets.UTF_8); }
            } catch (IOException | IllegalArgumentException e) { text = String.valueOf(e.getMessage()); }
            int c = code; String t = text; if (isEnabled()) getServer().getScheduler().runTask(this, () -> answer(c, t));
        });
    }
    void answer(int code, String text) {
        busy = false; String problem = "";
        if (code == 200) {
            waiting = null; state = "connected"; if (beat % 10 == 0) save();
            try { read(JsonParser.parseString(text).getAsJsonObject()); } catch (RuntimeException e) { problem = "The website sent an answer that could not be read."; }
        } else {
            problem = code == 401 ? "The key is wrong. Make a new one on the website." : code == 0 ? "The website could not be reached: " + text : "The website answered with error " + code + ".";
            if (code == 400 || code == 413) waiting = null; state = problem; // a refused message is not sent again
        }
        if (!problem.isEmpty() && !problem.equals(lastProblem)) getLogger().warning(problem); if (problem.isEmpty() && !lastProblem.isEmpty()) getLogger().info("Connected to the website again."); lastProblem = problem;
    }
    void read(JsonObject r) {
        List<String> b = new ArrayList<>(); for (JsonElement e : r.getAsJsonArray("bosses")) b.add(e.getAsString()); bosses = b;
        if (r.has("pay")) pay(r.getAsJsonArray("pay")); if (r.has("give")) give(r.getAsJsonArray("give"));
        if (!codes.isEmpty()) push(); // somebody asked for a code while the last message was on its way
        if (!r.has("reached") || r.get("reached").isJsonNull()) return; JsonObject g = r.getAsJsonObject("reached"); String id = g.get("id").getAsString();
        if (id.equals(data.getString("last-goal"))) return; data.set("last-goal", id);
        int m = Math.max(0, Math.min(1440, g.get("xp").getAsInt())); if (m > 0) data.set("xp-until", System.currentTimeMillis() + m * 60000L); save();
        String title = g.get("title").getAsString().replace('\u00a7', ' ');
        getServer().broadcastMessage(ChatColor.AQUA + "Community goal reached: " + ChatColor.WHITE + title + (m > 0 ? ChatColor.GOLD + " Double XP for " + m + " minutes!" : ""));
        for (String c : getConfig().getStringList("goal-commands")) getServer().dispatchCommand(getServer().getConsoleSender(), c); // only commands from this server's own config
    }

    @Override public boolean onCommand(CommandSender s, Command c, String label, String[] a) {
        if (c != null && c.getName().equalsIgnoreCase("weblogin")) {
            if (!(s instanceof Player p)) { s.sendMessage("Players use this command in the game."); return true; } if (key().isEmpty()) { p.sendMessage("The website is not connected yet."); return true; }
            long t = System.currentTimeMillis(); if (t - asked.getOrDefault(p.getName(), 0L) < 20000) { p.sendMessage(ChatColor.GOLD + "Please wait 20 seconds and try again."); return true; } asked.put(p.getName(), t);
            StringBuilder b = new StringBuilder(); while (b.length() < 6) b.append("ABCDEFGHJKMNPQRSTUVWXYZ23456789".charAt(LUCK.nextInt(31))); codes.put(p.getName(), b.toString()); push();
            p.sendMessage(ChatColor.AQUA + "Your website code: " + ChatColor.GOLD + b); p.sendMessage(ChatColor.WHITE + "Open the website, Menu, My account. The code works for 10 minutes."); p.sendMessage(ChatColor.GOLD + "Never give this code to anyone. Staff will never ask for it."); return true;
        }
        if (c != null && c.getName().equalsIgnoreCase("joinmessage")) { if (s instanceof Player p) joinMessage(p, a); else s.sendMessage("Players use this command in the game."); return true; }
        if (c != null && (c.getName().equalsIgnoreCase("market") || c.getName().equalsIgnoreCase("bounty"))) { if (!(s instanceof Player p)) s.sendMessage("Players use this command in the game."); else if (c.getName().equalsIgnoreCase("market")) trade.market(p, a); else trade.bounty(p, a); return true; }
        if (!(s instanceof ConsoleCommandSender)) { s.sendMessage("Use this command in the server console."); return true; }
        if (a.length == 2 && a[0].equalsIgnoreCase("key")) { getConfig().set("key", a[1].trim()); saveConfig(); state = "key saved, connecting"; lastProblem = ""; s.sendMessage("Key saved. The website gets its first data within 30 seconds. Check with: belink status"); }
        else if (a.length == 1 && a[0].equalsIgnoreCase("status")) s.sendMessage("Website: " + state + " | Bosses watched: " + bosses.size() + " | Highest mission reward: " + maxPay() + " | Teams: " + teamState + " | Allowed deliveries: " + allowed().size());
        else if (a.length == 2 && a[0].equalsIgnoreCase("max") && a[1].matches("\\d{1,6}") && Integer.parseInt(a[1]) <= TOP_PAY) { getConfig().set("mission-max-money", Integer.parseInt(a[1])); saveConfig(); data.set("max-chosen", true); save(); s.sendMessage("Highest mission reward is now " + maxPay() + "."); }
        else if (a.length == 2 && a[0].equalsIgnoreCase("ranks") && a[1].equalsIgnoreCase("go")) setupRanks(s);
        else if (a.length == 1 && a[0].equalsIgnoreCase("ranks")) s.sendMessage("This makes the LuckPerms groups vip, vip+, mvp and mvp+ with their tags, pets and trails (groups you already have keep their own tag), lets the website deliver them, and leaves only pets and trails on in UltraCosmetics. Start it with: belink ranks go");
        else if (a.length == 2 && a[0].equalsIgnoreCase("joinclear")) { OfflinePlayer p = getServer().getOfflinePlayerIfCached(a[1]); if (p == null) s.sendMessage("This player was never here."); else { data.set("join." + p.getUniqueId(), null); save(); s.sendMessage("Join message removed for " + a[1] + "."); } }
        else if (a.length > 0 && (a[0].equalsIgnoreCase("market") || a[0].equalsIgnoreCase("bounty"))) return trade.console(s, a);
        else if (a.length > 2 && a[0].equalsIgnoreCase("allow")) {
            String t = String.join(" ", Arrays.copyOfRange(a, 1, a.length)).trim(); if (t.startsWith("/")) t = t.substring(1); List<String> l = new ArrayList<>(allowed());
            if (!t.contains("{player}") || t.toLowerCase(Locale.ROOT).matches("(minecraft:)?(op|deop|stop|ban|ban-ip|pardon|whitelist|belink|reload|execute|sudo) .*") || t.contains("*")) { s.sendMessage("This command cannot be allowed. It needs {player} and must give an item or a rank."); return true; }
            if (!l.contains(t)) l.add(t); getConfig().set("deliver-commands", l); saveConfig(); s.sendMessage("Allowed for paid orders: " + t);
        }
        else if (a.length == 1 && a[0].equalsIgnoreCase("allowed")) { List<String> l = allowed(); s.sendMessage(l.isEmpty() ? "No command is allowed yet." : "Allowed for paid orders:"); for (int i = 0; i < l.size(); i++) s.sendMessage((i + 1) + ". " + l.get(i)); }
        else if (a.length == 2 && a[0].equalsIgnoreCase("deny") && a[1].matches("\\d{1,3}")) { List<String> l = new ArrayList<>(allowed()); int i = Integer.parseInt(a[1]) - 1; if (i < 0 || i >= l.size()) { s.sendMessage("Look at the numbers with: belink allowed"); return true; } String t = l.remove(i); getConfig().set("deliver-commands", l); saveConfig(); s.sendMessage("Not allowed any more: " + t); }
        else if (a.length == 1 && a[0].equalsIgnoreCase("vote")) { votes++; s.sendMessage("One vote counted."); } // for vote plugins that run console commands
        else return false;
        return true;
    }
}
