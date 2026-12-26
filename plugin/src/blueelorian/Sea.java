package blueelorian;

import com.google.gson.*;
import java.util.*;
import java.util.function.BiFunction;
import java.util.regex.*;
import org.bukkit.OfflinePlayer;

/** Teams of the SeaTeams plugin. It has no public code interface, so the list is put together from its PlaceholderAPI texts, a few players at a time. */
final class Sea {
    static final Set<String> NONE = Set.of("", "none", "noteam", "no team", "n/a", "na", "-", "--", "---", "null", "false", "no", "unknown", "empty", "no_team");
    static final Pattern NUM = Pattern.compile("(\\d[\\d,]*(?:\\.\\d+)?)\\s*([kmbt]?)", Pattern.CASE_INSENSITIVE), HEX = Pattern.compile("#([0-9a-fA-F]{6})"), CODE = Pattern.compile("[\u00a7&]([0-9a-fA-F])");
    final BiFunction<OfflinePlayer, String, String> ask;           // asks PlaceholderAPI for one text
    final Map<String, JsonObject> who = new TreeMap<>();            // player name in small letters -> what is known
    final Deque<OfflinePlayer> queue = new ArrayDeque<>();
    OfflinePlayer any;                                             // some player, because the top list may need one
    boolean offline, listed, ready;                                 // offline: SeaTeams also answers for players who are away
    Sea(BiFunction<OfflinePlayer, String, String> ask, String saved) {
        this.ask = ask; try { if (saved != null && !saved.isEmpty()) for (Map.Entry<String, JsonElement> e : JsonParser.parseString(saved).getAsJsonObject().entrySet()) who.put(e.getKey(), e.getValue().getAsJsonObject()); } catch (RuntimeException ignored) { who.clear(); }
    }
    static String clean(String s) { return Link.clean(s).replaceAll("<[^<>]*>", "").replaceAll("\\s+", " ").trim(); }
    static boolean none(String s) { String c = s == null ? "" : clean(s).toLowerCase(Locale.ROOT); return c.contains("%") || NONE.contains(c) || c.startsWith("no team") || c.startsWith("not in"); }
    static double number(String s) {
        Matcher m = NUM.matcher(s == null || s.contains("%") ? "" : clean(s)); if (!m.find()) return 0; double v = Double.parseDouble(m.group(1).replace(",", ""));
        return v * switch (m.group(2).toLowerCase(Locale.ROOT)) { case "k" -> 1e3; case "m" -> 1e6; case "b" -> 1e9; case "t" -> 1e12; default -> 1; };
    }
    static String color(String s) { Matcher h = HEX.matcher(s); if (h.find()) return "#" + h.group(1).toLowerCase(Locale.ROOT); Matcher c = CODE.matcher(s); return c.find() ? Link.HEX[Character.digit(c.group(1).charAt(0), 16)] : ""; }
    static String role(String s) {
        String r = s == null ? "" : clean(s).toLowerCase(Locale.ROOT); if (r.matches(".*(co-|co |coleader|coowner|vice|deputy|sub|mate|admin|officer|mod|manager).*")) return "ADMIN"; return r.matches(".*(owner|leader|captain|admiral).*") ? "OWNER" : "";
    }
    String get(OfflinePlayer p, String key) { return ask.apply(p, "%seateams_" + key + "%"); }
    void look(OfflinePlayer p, boolean on) {
        String n = p.getName(); if (n == null) return; String raw = get(p, "name"), k = n.toLowerCase(Locale.ROOT); if (raw == null) return;
        if (none(raw)) { if (on || offline) who.remove(k); return; } if (!on) offline = true;
        JsonObject o = new JsonObject(); o.addProperty("n", n); o.addProperty("team", clean(raw)); o.addProperty("color", color(raw)); o.addProperty("r", role(get(p, "role"))); o.addProperty("score", number(get(p, "score"))); o.addProperty("level", number(get(p, "level"))); o.addProperty("money", Math.floor(number(get(p, "bank")))); o.addProperty("at", System.currentTimeMillis()); who.put(k, o);
    }
    /** Asks for everyone online and four players who are away. */
    void step(Collection<? extends OfflinePlayer> online, java.util.function.Supplier<OfflinePlayer[]> all) {
        for (OfflinePlayer p : online) { look(p, true); any = p; }
        if (queue.isEmpty()) { if (listed) ready = offline; listed = true; int c = 0; for (OfflinePlayer p : all.get()) if (p.getName() != null && c++ < 3000) queue.add(p); }
        for (int i = 0; i < 4 && !queue.isEmpty(); i++) { OfflinePlayer p = queue.poll(); if (any == null) any = p; if (!p.isOnline()) look(p, false); }
    }
    JsonArray teams() {
        Map<String, JsonObject> t = new LinkedHashMap<>(); Map<String, String> boss = new HashMap<>(); Map<String, Long> at = new HashMap<>();
        for (int i = 1; i <= 10; i++) { String raw = get(any, "top_" + i + "_name"); if (raw == null || none(raw)) break; JsonObject o = team(t, clean(raw), color(raw)); o.addProperty("score", number(get(any, "top_" + i + "_score"))); o.addProperty("fixed", true); String l = clean(String.valueOf(get(any, "top_" + i + "_leader"))); if (!none(l) && l.matches("\\.?[A-Za-z0-9_]{2,20}")) boss.put(clean(raw).toLowerCase(Locale.ROOT), l); }
        for (JsonObject p : who.values()) {
            String name = p.get("team").getAsString(), k = name.toLowerCase(Locale.ROOT); JsonObject o = team(t, name, p.get("color").getAsString()); long when = p.get("at").getAsLong();
            if (when >= at.getOrDefault(k, 0L)) { at.put(k, when); if (!o.has("fixed")) o.addProperty("score", p.get("score").getAsDouble()); o.addProperty("level", p.get("level").getAsDouble()); o.addProperty("money", p.get("money").getAsDouble()); }
            String r = p.get("r").getAsString(), l = boss.get(k); if (l != null) r = l.equalsIgnoreCase(p.get("n").getAsString()) ? "OWNER" : r.equals("OWNER") ? "ADMIN" : r; JsonObject m = new JsonObject(); m.addProperty("n", p.get("n").getAsString()); m.addProperty("r", r); o.getAsJsonArray("members").add(m); if (r.equals("OWNER")) boss.put(k, m.get("n").getAsString() + "\n");
        }
        List<JsonObject> l = new ArrayList<>(t.values());
        for (JsonObject o : l) { // the leader of a top team is known even before the player was looked up
            String b = boss.get(o.get("name").getAsString().toLowerCase(Locale.ROOT)); if (b != null && !b.endsWith("\n")) { JsonObject m = new JsonObject(); m.addProperty("n", b); m.addProperty("r", "OWNER"); o.getAsJsonArray("members").add(m); } o.remove("fixed");
            List<JsonElement> s = new ArrayList<>(o.getAsJsonArray("members").asList()); s.sort(Comparator.comparing(e -> { JsonObject m = e.getAsJsonObject(); String r = m.get("r").getAsString(); return (r.equals("OWNER") ? "0" : r.equals("ADMIN") ? "1" : "2") + m.get("n").getAsString().toLowerCase(Locale.ROOT); })); JsonArray a = new JsonArray(); for (JsonElement e : s) if (a.size() < 40) a.add(e); o.add("members", a);
        }
        l.sort((a, b) -> { int c = Double.compare(b.get("score").getAsDouble(), a.get("score").getAsDouble()); return c != 0 ? c : a.get("name").getAsString().compareToIgnoreCase(b.get("name").getAsString()); });
        JsonArray r = new JsonArray(); for (JsonObject o : l) if (r.size() < 60) r.add(o); return r;
    }
    static JsonObject team(Map<String, JsonObject> t, String name, String color) {
        return t.computeIfAbsent(name.toLowerCase(Locale.ROOT), k -> { JsonObject o = new JsonObject(); o.addProperty("id", UUID.nameUUIDFromBytes(("seateams:" + k).getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString().replace("-", "").substring(0, 12)); o.addProperty("name", name); o.addProperty("tag", ""); o.addProperty("color", color); o.addProperty("score", 0); o.addProperty("level", 0); o.addProperty("money", 0); o.add("members", new JsonArray()); return o; });
    }
    String save() { JsonObject o = new JsonObject(); who.forEach(o::add); return o.toString(); }
}
