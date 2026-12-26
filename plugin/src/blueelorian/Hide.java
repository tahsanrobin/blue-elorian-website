package blueelorian;

import java.util.regex.Pattern;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.core.*;
import org.apache.logging.log4j.core.config.LoggerConfig;
import org.apache.logging.log4j.core.filter.AbstractFilter;

/** Keeps login passwords out of the console and the log files. */
final class Hide extends AbstractFilter {
    static final Pattern SECRET = Pattern.compile("issued server command: /(?:[a-z0-9_-]+:)?(?:login|l|register|reg|changepass|changepassword|changepw|cp|unregister|delacc|2fa|enable2fa|disable2fa)(?:\\s|$)", Pattern.CASE_INSENSITIVE);
    static Hide on;
    @Override public Result filter(LogEvent e) { return e != null && e.getMessage() != null && SECRET.matcher(String.valueOf(e.getMessage().getFormattedMessage())).find() ? Result.DENY : Result.NEUTRAL; }
    static void begin() { if (on != null) return; on = new Hide(); on.start(); for (LoggerConfig c : all()) c.addFilter(on); }
    static void finish() { if (on == null) return; for (LoggerConfig c : all()) c.removeFilter(on); on = null; }
    static java.util.Set<LoggerConfig> all() { var c = ((LoggerContext) LogManager.getContext(false)).getConfiguration(); java.util.Set<LoggerConfig> s = new java.util.HashSet<>(c.getLoggers().values()); s.add(c.getRootLogger()); return s; }
}
