import Foundation
import WidgetKit

/// Mirrors `WidgetData` in packages/shared/src/types.ts (served by GET /api/widget).
struct WidgetData: Codable {
    struct Day: Codable {
        let date: String
        let planned: Int
        let done: Int
    }

    struct Person: Codable {
        let name: String
        let today: String
        let planned: Int
        let done: Int
        let doing: String?
        let streak: Int
        let days: [Day]

        var firstName: String { name.split(separator: " ").first.map(String.init) ?? name }
        var progress: Double { planned == 0 ? 0 : min(1, Double(done) / Double(planned)) }
        var isPerfect: Bool { planned > 0 && done >= planned }
    }

    let me: Person
    let buddy: Person?
    let duoStreak: Int
    let serverTime: Double
}

enum WidgetState {
    case signedOut
    /// `stale` when the request failed and this is the last cached response.
    case loaded(WidgetData, stale: Bool)
    case failed
}

struct DoubleTaskEntry: TimelineEntry {
    let date: Date
    let state: WidgetState
}

enum WidgetAPI {
    static func load() async -> WidgetState {
        guard let base = WidgetStore.apiUrl, let token = WidgetStore.token else { return .signedOut }
        var request = URLRequest(url: base.appending(path: "api/widget"))
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.timeoutInterval = 15
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            if status == 401 { return .signedOut }
            if (200..<300).contains(status), let decoded = try? JSONDecoder().decode(WidgetData.self, from: data) {
                WidgetStore.snapshot = data
                return .loaded(decoded, stale: false)
            }
        } catch {}
        if let cached = WidgetStore.snapshot, let decoded = try? JSONDecoder().decode(WidgetData.self, from: cached) {
            return .loaded(decoded, stale: true)
        }
        return .failed
    }
}

struct Provider: TimelineProvider {
    /// How long until WidgetKit should ask again. The app also triggers reloads whenever data changes.
    let refreshInterval: TimeInterval

    func placeholder(in context: Context) -> DoubleTaskEntry {
        DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
    }

    func getSnapshot(in context: Context, completion: @escaping (DoubleTaskEntry) -> Void) {
        if context.isPreview { return completion(placeholder(in: context)) }
        Task { completion(DoubleTaskEntry(date: .now, state: await WidgetAPI.load())) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DoubleTaskEntry>) -> Void) {
        Task {
            let entry = DoubleTaskEntry(date: .now, state: await WidgetAPI.load())
            // Refresh right after midnight too, when "today" rolls over.
            let midnight = Calendar.current.startOfDay(for: .now.addingTimeInterval(86_400)).addingTimeInterval(60)
            let next = min(Date.now.addingTimeInterval(refreshInterval), midnight)
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }
}

// MARK: - Preview data

extension WidgetData {
    static let preview: WidgetData = {
        let today = DayKey.string(from: .now)
        func history(seed: Int) -> [Day] {
            (1...180).map { offset in
                let planned = (offset * seed) % 5 + 1
                let done = (offset * 7 + seed) % 4 == 0 ? planned / 2 : planned
                return Day(date: DayKey.adding(-offset, to: today), planned: planned, done: done)
            }.reversed()
        }
        return WidgetData(
            me: Person(name: "Alex", today: today, planned: 5, done: 3, doing: "Write the project update", streak: 6,
                       days: history(seed: 3) + [Day(date: today, planned: 5, done: 3)]),
            buddy: Person(name: "Sam", today: today, planned: 4, done: 4, doing: nil, streak: 12,
                          days: history(seed: 5) + [Day(date: today, planned: 4, done: 4)]),
            duoStreak: 4,
            serverTime: Date.now.timeIntervalSince1970 * 1000
        )
    }()
}

/// `yyyy-MM-dd` day keys, matching the API. Calendar math in UTC so DST never shifts a day.
enum DayKey {
    private static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }()

    private static let formatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    /// The device's local date as a day key.
    static func string(from date: Date) -> String {
        let parts = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func adding(_ days: Int, to key: String) -> String {
        guard let date = formatter.date(from: key), let moved = calendar.date(byAdding: .day, value: days, to: date) else {
            return key
        }
        return formatter.string(from: moved)
    }

    /// 0 = Monday … 6 = Sunday.
    static func weekdayFromMonday(_ key: String) -> Int {
        guard let date = formatter.date(from: key) else { return 0 }
        return (calendar.component(.weekday, from: date) + 5) % 7
    }
}
