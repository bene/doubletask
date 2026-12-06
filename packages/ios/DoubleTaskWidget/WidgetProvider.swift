import Foundation
import WidgetKit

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

/// Widgets fetch `GET /api/widget` themselves, with the session the app keeps in the App Group.
enum WidgetAPI {
    static func load() async -> WidgetState {
        guard let base = SessionStore.apiUrl, let token = SessionStore.token else { return .signedOut }
        var request = URLRequest(url: base.appending(path: "api/widget"))
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.timeoutInterval = 15
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            if status == 401 { return .signedOut }
            if (200..<300).contains(status), let decoded = try? JSONDecoder().decode(WidgetData.self, from: data) {
                SessionStore.snapshot = data
                return .loaded(decoded, stale: false)
            }
        } catch {}
        if let cached = SessionStore.snapshot, let decoded = try? JSONDecoder().decode(WidgetData.self, from: cached) {
            return .loaded(decoded, stale: true)
        }
        return .failed
    }
}

struct Provider: TimelineProvider {
    /// How long until WidgetKit should ask again. The app also reloads the widgets whenever its data changes.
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
