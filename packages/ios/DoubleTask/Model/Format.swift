import Foundation

/// Display copy for days, times and durations, matching packages/web/src/lib/format.ts.
enum Format {
    private static func dayFormatter(_ template: String) -> DateFormatter {
        let f = DateFormatter()
        f.timeZone = TimeZone(identifier: "UTC")
        f.setLocalizedDateFormatFromTemplate(template)
        return f
    }

    private static let long = dayFormatter("EEEEMMMMd")
    private static let short = dayFormatter("EEEMMMd")
    private static let weekdayShort = dayFormatter("EEE")
    private static let monthDay = dayFormatter("MMMd")
    private static let monthOnly = dayFormatter("MMM")
    private static let monthDayLong = dayFormatter("MMMMd")
    private static let fullDate = dayFormatter("EEEMMMdyyyy")

    /// "Saturday, December 6"
    static func longDate(_ day: String) -> String { long.string(from: DayKey.date(day)) }
    /// "Sat, Dec 6"
    static func shortDate(_ day: String) -> String { short.string(from: DayKey.date(day)) }
    /// "Sat, Dec 6, 2026"
    static func fullDate(_ day: String) -> String { fullDate.string(from: DayKey.date(day)) }
    /// "Dec"
    static func month(_ day: String) -> String { monthOnly.string(from: DayKey.date(day)) }
    /// "Sat"
    static func weekday(_ day: String) -> String { weekdayShort.string(from: DayKey.date(day)) }
    /// "December 6"
    static func dayOfYear(_ day: String) -> String { monthDayLong.string(from: DayKey.date(day)) }

    /// Another day, seen from `from`: "yesterday", "Mon", "Nov 28".
    static func dayFrom(_ day: String, from: String) -> String {
        let days = DayKey.diff(from, day)
        if days == 1 { return "yesterday" }
        if days == -1 { return "tomorrow" }
        if abs(days) < 7 { return weekdayShort.string(from: DayKey.date(day)) }
        return monthDay.string(from: DayKey.date(day))
    }

    /// Today and tomorrow by name, other days as "Mon, Dec 7".
    static func upcoming(_ day: String, today: String) -> String {
        switch DayKey.diff(day, today) {
        case 0: "Today"
        case 1: "Tomorrow"
        default: shortDate(day)
        }
    }

    /// "11:42 AM", in the device's time zone.
    static func time(_ ms: Double) -> String {
        Date(timeIntervalSince1970: ms / 1000).formatted(date: .omitted, time: .shortened)
    }

    /// "1h 05m", "12m", "45s"
    static func duration(_ ms: Double) -> String {
        let total = max(0, Int(ms / 1000))
        let h = total / 3600, m = (total % 3600) / 60
        if h > 0 { return "\(h)h \(String(format: "%02d", m))m" }
        if m > 0 { return "\(m)m" }
        return "\(total)s"
    }

    /// Stopwatch style: "1:02:09", "12:09"
    static func clock(_ ms: Double) -> String {
        let total = max(0, Int(ms / 1000))
        let h = total / 3600, m = (total % 3600) / 60, s = total % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
    }

    /// "3h 12m" countdown with a coarse-to-fine resolution.
    static func countdown(_ ms: Double) -> String {
        if ms <= 0 { return "now" }
        let mins = Int((ms / 60_000).rounded(.up))
        if mins < 60 { return "\(mins) min" }
        let h = mins / 60, m = mins % 60
        return m > 0 ? "\(h)h \(m)m" : "\(h)h"
    }

    static func relative(_ ms: Double, now: Date = .now) -> String {
        let date = Date(timeIntervalSince1970: ms / 1000)
        if abs(date.timeIntervalSince(now)) < 45 { return "just now" }
        return date.formatted(.relative(presentation: .named, unitsStyle: .wide))
    }

    /// "online now", "last seen 5 minutes ago"; "away" if we've never seen them.
    static func presence(online: Bool, lastSeenAt: Double?, now: Date = .now) -> String {
        if online { return "online now" }
        guard let lastSeenAt else { return "away" }
        return "last seen \(relative(min(lastSeenAt, now.timeIntervalSince1970 * 1000), now: now))"
    }

    static func greeting(hour: Int) -> String {
        if hour < 5 { return "Burning the midnight oil" }
        if hour < 12 { return "Good morning" }
        if hour < 18 { return "Good afternoon" }
        return "Good evening"
    }

    static func plural(_ n: Int, _ one: String, _ many: String? = nil) -> String {
        "\(n) \(n == 1 ? one : (many ?? one + "s"))"
    }

    static func initials(_ name: String) -> String {
        name.split(whereSeparator: \.isWhitespace).prefix(2).compactMap(\.first).map { String($0).uppercased() }.joined()
    }

    static func timeZoneName(_ id: String) -> String {
        id.replacingOccurrences(of: "_", with: " ")
    }
}

/// Copy for an activity, shared by the in-app feed and toasts (see packages/shared/src/activity.ts).
extension ActivityItem {
    var copy: (icon: String, title: String, body: String) {
        let name = actorName
        let task = taskTitle.map { "“\($0)”" } ?? "a task"
        let progress = (meta?.total ?? 0) > 0 ? "\(meta?.done ?? 0) of \(meta!.total!) done today." : ""
        switch type {
        case .taskStarted:
            return ("▶️", "\(name) started \(task)", "Working side by side — start one of yours too.")
        case .taskFinished:
            return ("✅", "\(name) finished \(task)", progress.isEmpty ? "One more off the list." : progress)
        case .allDone:
            let streak = meta?.streak ?? 0
            return ("🔥", "\(name) finished everything today!", streak > 1 ? "That's a \(streak)-day streak. Your turn?" : "A perfect day. Your turn?")
        case .cheer:
            let emoji = self.emoji ?? "👏"
            return (emoji, "\(name) sent you \(emoji)", taskTitle != nil ? "For \(task)" : "Keep going — you've got this.")
        case .nudge:
            return ("⏰", "\(name) nudged you to plan tomorrow", "Your plan locks at 10 PM — add your tasks now.")
        case .paired:
            return ("🤝", "You're paired with \(name)", "Plan tomorrow together before 10 PM.")
        case .unpaired:
            return ("👋", "\(name) ended your buddy pairing", "Invite a new buddy to keep going.")
        }
    }
}
