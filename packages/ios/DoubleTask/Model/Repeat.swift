import Foundation

// A port of packages/shared/src/repeat.ts. The server has the final say; the app uses this to
// describe rules, preview their next days and offer presets.

nonisolated enum RepeatFreq: String, Codable, CaseIterable, Hashable, Sendable {
    case daily, weekly, monthly, yearly

    var unit: String {
        switch self {
        case .daily: "day"
        case .weekly: "week"
        case .monthly: "month"
        case .yearly: "year"
        }
    }

    var label: String { rawValue.capitalized }
}

/// When a repeating task comes back. Every rule is anchored on the day the repeat starts.
nonisolated struct Repeat: Codable, Hashable, Sendable {
    struct Ordinal: Codable, Hashable, Sendable {
        /// 1–5, or -1 for the last one.
        var nth: Int
        /// 0 = Sunday … 6 = Saturday; nil means any day ("the last day").
        var weekday: Int?

        enum CodingKeys: String, CodingKey { case nth, weekday }

        init(nth: Int, weekday: Int?) {
            self.nth = nth
            self.weekday = weekday
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            nth = try c.decode(Int.self, forKey: .nth)
            weekday = try c.decodeIfPresent(Int.self, forKey: .weekday)
        }

        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encode(nth, forKey: .nth)
            // The server wants an explicit null for "any day".
            try c.encode(weekday, forKey: .weekday)
        }
    }

    var freq: RepeatFreq
    /// Every `interval` days / weeks / months / years.
    var interval: Int = 1
    /// Weekly: the days it lands on, 0 = Sunday … 6 = Saturday.
    var weekdays: [Int]?
    /// Monthly: days of the month, 1–31. Months that are too short use their last day.
    var monthDays: [Int]?
    /// Monthly, instead of `monthDays`: "the second Tuesday", "the last day".
    var ordinal: Ordinal?
    /// Last day it can land on, inclusive.
    var until: String?

    static let maxInterval = 99
}

nonisolated extension Repeat {
    /// Whether a task repeating like this since `start` lands on `date`.
    func occurs(on date: String, start: String) -> Bool {
        if date < start { return false }
        if let until, date > until { return false }
        let s = DayKey.parts(start)
        let p = DayKey.parts(date)
        switch freq {
        case .daily:
            return DayKey.diff(date, start) % interval == 0
        case .weekly:
            let weeks = DayKey.diff(Self.monday(of: date), Self.monday(of: start)) / 7
            let days = (weekdays?.isEmpty == false ? weekdays! : [DayKey.weekday(start)])
            return weeks % interval == 0 && days.contains(DayKey.weekday(date))
        case .monthly:
            if ((p.year - s.year) * 12 + (p.month - s.month)) % interval != 0 { return false }
            let last = DayKey.daysInMonth(year: p.year, month: p.month)
            if let ordinal {
                guard let weekday = ordinal.weekday else {
                    return ordinal.nth == -1 ? p.day == last : p.day == ordinal.nth
                }
                if DayKey.weekday(date) != weekday { return false }
                return ordinal.nth == -1 ? p.day + 7 > last : Int((Double(p.day) / 7).rounded(.up)) == ordinal.nth
            }
            let days = monthDays?.isEmpty == false ? monthDays! : [s.day]
            return days.contains { min($0, last) == p.day }
        case .yearly:
            return (p.year - s.year) % interval == 0 && p.month == s.month
                && p.day == min(s.day, DayKey.daysInMonth(year: p.year, month: p.month))
        }
    }

    /// The first day on or after `from` that it lands on, or nil if it has ended.
    func nextOccurrence(start: String, from: String) -> String? {
        var date = from > start ? from : start
        let horizon = (freq == .yearly ? 366 * interval : 366 * 8) + 7
        let limit = DayKey.adding(horizon, to: date)
        while date <= limit {
            if let until, date > until { return nil }
            if occurs(on: date, start: start) { return date }
            date = DayKey.adding(1, to: date)
        }
        return nil
    }

    /// The next few days it lands on, to check a rule means what you think.
    func upcoming(start: String, from: String, count: Int = 3) -> [String] {
        var out: [String] = []
        var cursor: String? = from
        while let date = cursor, out.count < count {
            cursor = nextOccurrence(start: start, from: date)
            if let found = cursor {
                out.append(found)
                cursor = DayKey.adding(1, to: found)
            }
        }
        return out
    }

    /// Fill in the anchor-derived defaults, so two rules that mean the same thing compare equal.
    func resolved(start: String) -> Repeat {
        var out = Repeat(freq: freq, interval: interval, until: until)
        if freq == .weekly {
            out.weekdays = weekdays?.isEmpty == false ? Array(Set(weekdays!)).sorted() : [DayKey.weekday(start)]
        }
        if freq == .monthly {
            if let ordinal {
                out.ordinal = ordinal
            } else {
                out.monthDays = monthDays?.isEmpty == false ? Array(Set(monthDays!)).sorted() : [DayKey.parts(start).day]
            }
        }
        return out
    }

    static func same(_ a: Repeat?, _ b: Repeat?, start: String) -> Bool {
        switch (a, b) {
        case (nil, nil): true
        case let (a?, b?): a.resolved(start: start) == b.resolved(start: start)
        default: false
        }
    }

    private static func monday(of date: String) -> String {
        DayKey.adding(-DayKey.weekdayFromMonday(date), to: date)
    }
}

// MARK: - Human copy ("Every 2 weeks on Monday and Thursday")

nonisolated enum RepeatCopy {
    static let weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    static let monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]
    static let ordinalNames: [Int: String] = [1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", -1: "last"]
    /// Monday first, like the summaries.
    static let week = [1, 2, 3, 4, 5, 6, 0]

    static func ordinalSuffix(_ n: Int) -> String {
        let teen = (11...13).contains(n % 100)
        let suffix = teen ? "th" : ([1: "st", 2: "nd", 3: "rd"][n % 10] ?? "th")
        return "\(n)\(suffix)"
    }

    static func list(_ items: [String]) -> String {
        guard items.count > 1 else { return items.first ?? "" }
        return items.dropLast().joined(separator: ", ") + " and " + items.last!
    }

    private static func every(_ interval: Int, _ unit: String) -> String {
        interval == 1 ? "Every \(unit)" : interval == 2 ? "Every other \(unit)" : "Every \(interval) \(unit)s"
    }

    private static func weekdaysCopy(_ days: [Int]) -> String {
        let key = days.map(String.init).joined()
        if key == "12345" { return "weekday" }
        if key == "06" { return "weekend" }
        if key == "0123456" { return "day" }
        let short = days.count > 2
        let ordered = days.sorted { ($0 + 6) % 7 < ($1 + 6) % 7 }
        return list(ordered.map { short ? String(weekdayNames[$0].prefix(3)) : weekdayNames[$0] })
    }

    static func shortDate(_ date: String) -> String {
        let p = DayKey.parts(date)
        return "\(monthNames[p.month - 1].prefix(3)) \(p.day)"
    }

    /// "Every weekday", "Every 2 weeks on Mon, Wed and Fri", "Every month on the last Friday", …
    static func describe(_ rule: Repeat, start: String) -> String {
        let r = rule.resolved(start: start)
        var text: String
        switch r.freq {
        case .daily:
            text = every(r.interval, "day")
        case .weekly:
            let days = weekdaysCopy(r.weekdays!)
            if r.interval == 1 {
                text = days == "day" ? "Every day" : "Every \(days)"
            } else if r.interval == 2 && r.weekdays!.count == 1 {
                text = "Every other \(days)"
            } else {
                let on = days == "day" ? "every day" : days == "weekday" ? "weekdays" : days == "weekend" ? "weekends" : days
                text = "\(every(r.interval, "week")) on \(on)"
            }
        case .monthly:
            let when: String
            if let ordinal = r.ordinal {
                let day = ordinal.weekday.map { weekdayNames[$0] } ?? "day"
                when = "the \(ordinalNames[ordinal.nth] ?? "") \(day)"
            } else {
                when = "the \(list(r.monthDays!.map(ordinalSuffix)))"
            }
            text = "\(every(r.interval, "month")) on \(when)"
        case .yearly:
            text = "\(every(r.interval, "year")) on \(shortDate(start))"
        }
        if let until = r.until { text += ", until \(shortDate(until))" }
        return text
    }

    /// The quick choices, like Reminders: they follow the day the repeat starts on.
    static func presets(anchor: String) -> [(id: String, label: String, rule: Repeat?)] {
        let weekday = DayKey.weekday(anchor)
        let rules: [(String, Repeat?)] = [
            ("never", nil),
            ("daily", Repeat(freq: .daily)),
            ("weekdays", Repeat(freq: .weekly, weekdays: [1, 2, 3, 4, 5])),
            ("weekends", Repeat(freq: .weekly, weekdays: [0, 6])),
            ("weekly", Repeat(freq: .weekly, weekdays: [weekday])),
            ("biweekly", Repeat(freq: .weekly, interval: 2, weekdays: [weekday])),
            ("monthly", Repeat(freq: .monthly, monthDays: [DayKey.parts(anchor).day])),
            ("yearly", Repeat(freq: .yearly)),
        ]
        return rules.map { id, rule in (id, rule.map { describe($0, start: anchor) } ?? "Never", rule) }
    }
}
