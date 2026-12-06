import Foundation

/// `yyyy-MM-dd` day keys, as the API uses them. A day key is a date on someone's calendar, in their own
/// time zone, so all arithmetic happens in UTC where no DST change can shift a day.
nonisolated enum DayKey {
    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }()

    private static let parser: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    /// Today on the device's calendar.
    static func string(from date: Date, in timeZone: TimeZone = .current) -> String {
        var local = Calendar(identifier: .gregorian)
        local.timeZone = timeZone
        let parts = local.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    /// Noon UTC on that day: format it with a UTC formatter to show the day without time-zone drift.
    static func date(_ key: String) -> Date {
        parser.date(from: key)?.addingTimeInterval(12 * 3600) ?? .now
    }

    static func adding(_ days: Int, to key: String) -> String {
        guard let date = parser.date(from: key), let moved = calendar.date(byAdding: .day, value: days, to: date) else {
            return key
        }
        return parser.string(from: moved)
    }

    /// Whole days from `b` to `a` (positive when `a` is later).
    static func diff(_ a: String, _ b: String) -> Int {
        guard let da = parser.date(from: a), let db = parser.date(from: b) else { return 0 }
        return Int((da.timeIntervalSince(db) / 86_400).rounded())
    }

    /// 0 = Sunday … 6 = Saturday, like `Date.getUTCDay()` on the server.
    static func weekday(_ key: String) -> Int {
        guard let date = parser.date(from: key) else { return 0 }
        return calendar.component(.weekday, from: date) - 1
    }

    /// 0 = Monday … 6 = Sunday.
    static func weekdayFromMonday(_ key: String) -> Int {
        (weekday(key) + 6) % 7
    }

    static func parts(_ key: String) -> (year: Int, month: Int, day: Int) {
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return (1970, 1, 1) }
        return (p[0], p[1], p[2])
    }

    static func daysInMonth(year: Int, month: Int) -> Int {
        let date = calendar.date(from: DateComponents(year: year, month: month, day: 1))!
        return calendar.range(of: .day, in: .month, for: date)!.count
    }
}
