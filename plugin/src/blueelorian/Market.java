package blueelorian;

import com.google.gson.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * The safe behind trading and bounties. Items and money are always taken first and kept here, then handed over in one step,
 * so no player ever has to trust another one. Every step is written to disk before anything is given out.
 */
class Market {
    interface Bank { boolean take(UUID who, double sum); boolean give(UUID who, double sum); }
    static final int MAX_OWN = 5, MAX_ALL = 200, MAX_BOUNTY = 3; static final long MAX_PRICE = 10_000_000, MIN_BOUNTY = 1000, MAX_SUM = 1_000_000, WEEK = 604_800_000L, DAY = 86_400_000L;
    static final class Goods { String data = "", label = "", type = ""; int count; List<String> ench = new ArrayList<>(); }
    static final class Offer { int id; String seller, name; Goods goods; long price, at, ends; }
    static final class Bounty { int id; String target, targetName, by, byName, why; long sum, at, ends; }
    static final class State { int next = 1; boolean on; List<Offer> offers = new ArrayList<>(); List<Bounty> bounties = new ArrayList<>(); Map<String, List<Goods>> mail = new HashMap<>(); Map<String, Long> owed = new HashMap<>(), pairs = new HashMap<>(); Set<String> frozen = new HashSet<>(); List<JsonObject> log = new ArrayList<>(); }

    final Path file; final Bank bank; State s = new State(); boolean changed = true, broken; private final Gson gson = new Gson();
    Market(File folder, Bank bank) {
        this.bank = bank; file = folder.toPath().resolve("trades.json");
        if (Files.exists(file)) try { State x = gson.fromJson(Files.readString(file, StandardCharsets.UTF_8), State.class); if (x == null || x.offers == null || x.mail == null || x.owed == null || x.bounties == null) throw new JsonParseException("empty"); s = x; }
        catch (IOException | RuntimeException e) { broken = true; } // never start with an empty safe when the old one cannot be read
    }
    /** Writes to a second file first, then swaps them, so a crash can never leave half a file. */
    boolean save() {
        if (broken) return false;
        try { Files.createDirectories(file.getParent()); Path t = file.resolveSibling("trades.tmp"); try (FileOutputStream o = new FileOutputStream(t.toFile())) { o.write(gson.toJson(s).getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); } Files.move(t, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE); return true; }
        catch (IOException | RuntimeException e) { return false; }
    }
    void note(String what, String a, String b, String item, long sum, String flag, long now) {
        JsonObject o = new JsonObject(); o.addProperty("id", UUID.randomUUID().toString().substring(0, 13)); o.addProperty("t", what); o.addProperty("a", a); o.addProperty("b", b); o.addProperty("x", item); o.addProperty("n", sum); o.addProperty("f", flag); o.addProperty("at", now); s.log.add(o); if (s.log.size() > 1000) s.log.remove(0); changed = true;
        try { Files.writeString(file.resolveSibling("trades.log"), java.time.Instant.ofEpochMilli(now) + " " + what + " | " + a + " | " + b + " | " + item + " | $" + sum + (flag.isEmpty() ? "" : " | " + flag) + "\n", StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND); } catch (IOException ignored) { /* the website keeps the list too */ }
    }
    /** Money that is on its way out. When the bank does not answer it stays in the safe and is tried again. */
    void pay(String who, long sum) { s.owed.merge(who, sum, Long::sum); save(); settle(who); }
    void settle(String who) { Long sum = s.owed.get(who); if (sum == null) return; s.owed.remove(who); if (!save()) { s.owed.put(who, sum); return; } if (!bank.give(UUID.fromString(who), sum)) { s.owed.put(who, sum); save(); } }
    void post(String who, Goods g) { s.mail.computeIfAbsent(who, k -> new ArrayList<>()).add(g); }
    Offer offer(int id) { for (Offer o : s.offers) if (o.id == id) return o; return null; }
    long own(String who) { return s.offers.stream().filter(o -> o.seller.equals(who)).count(); }

    /** null = fine. The item must already be out of the hands of the seller. */
    String sell(UUID who, String name, Goods g, long price, long now) {
        String u = who.toString(); if (price < 1 || price > MAX_PRICE) return "The price must be from $1 to $10,000,000."; if (own(u) >= MAX_OWN) return "You can offer " + MAX_OWN + " things at the same time."; if (s.offers.size() >= MAX_ALL) return "The market is full right now. Please try later.";
        Offer o = new Offer(); o.id = s.next++; o.seller = u; o.name = name; o.goods = g; o.price = price; o.at = now; o.ends = now + WEEK; s.offers.add(o); if (!save()) { s.offers.remove(o); return "The market could not save this. Nothing was taken."; }
        note("offer", name, "", g.label, price, "", now); save(); return null;
    }
    String buy(UUID who, String name, int id, long seen, boolean sameNet, long now) {
        String u = who.toString(); Offer o = offer(id); if (o == null || o.ends <= now) return "This offer is gone."; if (o.price != seen) return "The price is different now. Look again."; if (o.seller.equals(u)) return "This is your own offer. Take it back with /market cancel " + id;
        if (s.frozen.contains(o.seller)) return "This offer is on hold while staff look at it."; if (!bank.take(who, o.price)) return "You do not have enough money.";
        s.offers.remove(o); post(u, o.goods); s.owed.merge(o.seller, o.price, Long::sum); // money and item change hands in one saved step
        if (!save()) { s.offers.add(o); List<Goods> m = s.mail.get(u); m.remove(o.goods); s.owed.merge(o.seller, -o.price, Long::sum); if (s.owed.get(o.seller) == 0) s.owed.remove(o.seller); if (!bank.give(who, o.price)) s.owed.merge(u, o.price, Long::sum); return "The market could not save this. Your money is back."; }
        settle(o.seller); note("sale", name, o.name, o.goods.label, o.price, sameNet ? "same internet connection" : "", now); save(); return null;
    }
    String cancel(UUID who, int id, long now) { Offer o = offer(id); if (o == null || !o.seller.equals(who.toString())) return "You have no offer with this number."; return back(o, "taken back", now); }
    String back(Offer o, String why, long now) { s.offers.remove(o); post(o.seller, o.goods); if (!save()) { s.offers.add(o); s.mail.get(o.seller).remove(o.goods); return "The market could not save this. Nothing changed."; } note(why, o.name, "", o.goods.label, o.price, "", now); save(); return null; }
    /** Takes one thing out of the mailbox. It is gone from the file before the player gets it, so it can never exist twice. */
    Goods next(UUID who) { List<Goods> m = s.mail.get(who.toString()); if (m == null || m.isEmpty()) return null; Goods g = m.remove(0); if (m.isEmpty()) s.mail.remove(who.toString()); if (!save()) { s.mail.computeIfAbsent(who.toString(), k -> new ArrayList<>()).add(0, g); return null; } return g; }
    int waiting(UUID who) { return s.mail.getOrDefault(who.toString(), List.of()).size(); }

    // ---------- bounties ----------
    static final Map<String, String> WHY = Map.of("challenge", "A fair challenge", "revenge", "Revenge", "raid", "Lost battle", "fun", "Just for fun");
    String bounty(UUID by, String byName, UUID target, String targetName, long sum, String why, boolean sameNet, long now) {
        String a = by.toString(), t = target.toString(); if (a.equals(t)) return "You cannot put a bounty on yourself."; if (!WHY.containsKey(why)) return "Choose a reason: challenge, revenge, raid or fun."; if (sum < MIN_BOUNTY || sum > MAX_SUM) return "A bounty is from $1,000 to $1,000,000.";
        if (sameNet) return "You cannot do this with a player on your own internet connection."; if (s.bounties.stream().anyMatch(b -> b.by.equals(a) && b.target.equals(t))) return "You already have a bounty on this player."; if (s.bounties.stream().filter(b -> b.by.equals(a)).count() >= MAX_BOUNTY) return "You can have " + MAX_BOUNTY + " bounties at the same time."; if (s.bounties.size() >= 100) return "The wanted board is full right now.";
        if (!bank.take(by, sum)) return "You do not have enough money."; Bounty b = new Bounty(); b.id = s.next++; b.target = t; b.targetName = targetName; b.by = a; b.byName = byName; b.why = why; b.sum = sum; b.at = now; b.ends = now + WEEK; s.bounties.add(b);
        if (!save()) { s.bounties.remove(b); if (!bank.give(by, sum)) s.owed.merge(a, sum, Long::sum); return "The board could not save this. Your money is back."; } note("bounty", byName, targetName, WHY.get(why), sum, "", now); save(); return null;
    }
    /** What the killer gets. 0 = nothing. Friends, teams, the same connection and the same pair twice in a week are not paid. */
    long killed(UUID killer, String killerName, UUID target, String targetName, String blocked, long now) {
        String k = killer.toString(), t = target.toString(), pair = k + ">" + t; List<Bounty> l = s.bounties.stream().filter(b -> b.target.equals(t) && b.ends > now && !b.by.equals(k)).toList(); if (l.isEmpty() || k.equals(t)) return 0; long sum = l.stream().mapToLong(b -> b.sum).sum();
        String no = blocked != null ? blocked : s.frozen.contains(k) || s.frozen.contains(t) ? "account on hold" : now - s.pairs.getOrDefault(pair, 0L) < WEEK ? "same two players twice in a week" : null; if (no != null) { note("not paid", killerName, targetName, "Bounty", sum, no, now); save(); return -1; }
        s.bounties.removeAll(l); s.pairs.put(pair, now); s.owed.merge(k, sum, Long::sum); if (!save()) { s.bounties.addAll(l); s.pairs.remove(pair); s.owed.merge(k, -sum, Long::sum); if (s.owed.get(k) == 0) s.owed.remove(k); return 0; } settle(k); note("bounty won", killerName, targetName, "Bounty", sum, "", now); save(); return sum;
    }
    String drop(Bounty b, String why, long now) { s.bounties.remove(b); s.owed.merge(b.by, b.sum, Long::sum); if (!save()) { s.bounties.add(b); s.owed.merge(b.by, -b.sum, Long::sum); if (s.owed.get(b.by) == 0) s.owed.remove(b.by); return "Could not be saved. Nothing changed."; } settle(b.by); note(why, b.byName, b.targetName, "Bounty", b.sum, "", now); save(); return null; }
    String unbounty(UUID by, String target, long now) { for (Bounty b : s.bounties) if (b.by.equals(by.toString()) && b.targetName.equalsIgnoreCase(target)) return now - b.at < DAY ? "You can take a bounty back after 24 hours." : drop(b, "bounty taken back", now); return "You have no bounty on this player."; }

    void clean(long now) { for (Offer o : List.copyOf(s.offers)) if (o.ends <= now) back(o, "time over", now); for (Bounty b : List.copyOf(s.bounties)) if (b.ends <= now) drop(b, "bounty time over", now); s.pairs.values().removeIf(t -> now - t > WEEK); for (String w : List.copyOf(s.owed.keySet())) settle(w); }
    JsonObject view() { // the public list for the website, without the names of those who set a bounty
        JsonObject r = new JsonObject(); JsonArray a = new JsonArray(), w = new JsonArray(); r.addProperty("on", s.on && !broken);
        for (Offer o : s.offers) { if (s.frozen.contains(o.seller)) continue; JsonObject x = new JsonObject(); x.addProperty("id", o.id); x.addProperty("s", o.name); x.addProperty("x", o.goods.label); x.addProperty("type", o.goods.type); x.addProperty("n", o.goods.count); x.addProperty("p", o.price); x.addProperty("ends", o.ends); JsonArray e = new JsonArray(); o.goods.ench.stream().limit(12).forEach(e::add); x.add("e", e); a.add(x); }
        Map<String, JsonObject> by = new LinkedHashMap<>(); for (Bounty b : s.bounties) { JsonObject x = by.computeIfAbsent(b.target, k -> new JsonObject()); x.addProperty("t", b.targetName); x.addProperty("sum", (x.has("sum") ? x.get("sum").getAsLong() : 0) + b.sum); x.addProperty("c", (x.has("c") ? x.get("c").getAsInt() : 0) + 1); x.addProperty("why", WHY.get(b.why)); x.addProperty("ends", Math.max(x.has("ends") ? x.get("ends").getAsLong() : 0, b.ends)); } by.values().forEach(w::add);
        r.add("offers", a); r.add("wanted", w); return r;
    }
}
