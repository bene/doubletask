import Foundation

/// Mirrors `WidgetData` in packages/shared/src/types.ts, served by `GET /api/widget`.
nonisolated struct WidgetData: Codable, Sendable {
    struct Day: Codable, Sendable {
        let date: String
        let planned: Int
        let done: Int
    }

    struct Person: Codable, Sendable {
        let name: String
        /// Their local date: each person's "today" follows their own time zone.
        let today: String
        let planned: Int
        let done: Int
        let doing: String?
        let streak: Int
        let days: [Day]

        var progress: Double { planned == 0 ? 0 : min(1, Double(done) / Double(planned)) }
        var isPerfect: Bool { planned > 0 && done >= planned }
    }

    let me: Person
    let buddy: Person?
    let duoStreak: Int
    let serverTime: Double
}
