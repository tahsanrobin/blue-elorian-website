package blueelorian;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Sets up the four store ranks with one console command:  belink ranks go */
final class Ranks {
    /** The LuckPerms commands. Running them twice changes nothing. */
    static List<String> commands() { return commands(Set.of()); }
    /** Groups in have already exist: their tag and weight stay as the owner made them, only the perks are added. */
    static List<String> commands(Set<String> have) {
        List<String> l = new ArrayList<>(); String fx = "ultracosmetics.particleeffects.", pet = "ultracosmetics.pets.";
        rank(l, "vip", 10, "&a[VIP] &r", null, fx + "snowcloud");
        rank(l, "vip+", 20, "&3[VIP+] &r", "vip", fx + "flamerings", fx + "greensparks", pet + "dog", pet + "kitty", "essentials.chat.color");
        rank(l, "mvp", 30, "&b[MVP] &r", "vip+", fx + "inlove", fx + "enderaura", fx + "angelwings", pet + "fox", pet + "panda", "blueelorian.joinmessage");
        rank(l, "mvp+", 40, "&6[MVP+] &r", "mvp", fx + "*", pet + "*");
        l.removeIf(c -> have.stream().anyMatch(g -> c.equals("lp creategroup " + g) || c.startsWith("lp group " + g + " setweight ") || c.startsWith("lp group " + g + " meta ")));
        return l;
    }
    private static void rank(List<String> l, String g, int weight, String prefix, String parent, String... perms) {
        l.add("lp creategroup " + g); l.add("lp group " + g + " setweight " + weight); l.add("lp group " + g + " meta setprefix " + weight + " \"" + prefix + "\""); if (parent != null) l.add("lp group " + g + " parent add " + parent);
        for (String p : perms) l.add("lp group " + g + " permission set " + p + " true");
    }
    static List<String> deliveries() { List<String> l = new ArrayList<>(); for (String g : List.of("vip", "vip+", "mvp", "mvp+")) l.add("lp user {player} parent add " + g); return l; }

    /** Leaves only pets and particle trails on in UltraCosmetics. Everything else in the file stays as it is. */
    static String cosmetics(String text) {
        StringBuilder o = new StringBuilder(); String top = ""; Set<String> off = Set.of("Gadgets", "Mounts", "Morphs", "Hats", "Suits", "Emotes", "Projectile-Effects", "Death-Effects");
        for (String line : text.split("\n", -1)) {
            String bare = line.replace("\r", ""); if (bare.matches("[A-Za-z][A-Za-z0-9-]*:.*")) top = bare.substring(0, bare.indexOf(':'));
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("^  ([A-Za-z-]+): true\\s*$").matcher(bare);
            if (m.find() && (top.equals("Categories-Enabled") && off.contains(m.group(1)) || top.equals("TreasureChests") && m.group(1).equals("Enabled"))) line = "  " + m.group(1) + ": false";
            else if (bare.matches("Pets-Drop-Items: true\\s*")) line = "Pets-Drop-Items: false";
            o.append(line).append('\n');
        }
        return o.substring(0, o.length() - 1);
    }
    /** Changes the UltraCosmetics settings file and keeps a copy of the old one next to it. Returns what happened, for the console. */
    static String cosmeticsFile(File folder) {
        Path f = folder.toPath().resolve("config.yml"); if (!Files.isRegularFile(f)) return "UltraCosmetics is not installed yet. Install it, start the server once, then run this again.";
        try {
            String old = Files.readString(f, StandardCharsets.UTF_8), now = cosmetics(old); if (old.equals(now)) return "UltraCosmetics was already set up.";
            Path copy = f.resolveSibling("config-before-belink.yml"); if (!Files.exists(copy)) Files.copy(f, copy); Files.writeString(f, now, StandardCharsets.UTF_8); return "UltraCosmetics now shows only pets and particle trails. Restart the server to finish.";
        } catch (IOException e) { return "The UltraCosmetics settings could not be changed: " + e.getMessage(); }
    }

    /** Checks a join message. Returns null when it is fine, or the reason. */
    static String refuse(String t) {
        String c = Link.clean(t).trim(); if (c.length() < 3 || c.length() > 60) return "Use 3 to 60 letters.";
        if (t.matches("(?i).*&k.*")) return "The &k style is not allowed."; if (c.matches("(?i).*(https?:|www\\.|discord\\.gg|\\b[a-z0-9-]+\\.(com|net|org|gg|xyz|me|io|fun|online|store|shop|bd)\\b|\\d+\\.\\d+\\.\\d+\\.\\d+).*")) return "Links and server addresses are not allowed."; return null;
    }
    static String paint(String t) { return t.replace("\u00a7", "").replaceAll("&([0-9a-fA-Fl-oL-OrR])", "\u00a7$1"); }
}
