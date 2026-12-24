import Foundation

/// Mirrors `WidgetData` in packages/shared/src/types.ts, served by `GET /api/widget`.
nonisolated struct WidgetData: Codable, Sendable {
    struct Day: Codable, Sendable {
        let date: String
        let planned: Int
        let done: Int
    }

    /// A task still to do today.
    struct DueTask: Codable, Sendable, Identifiable {
        enum Status: String, Codable, Sendable { case todo, doing }

        let id: String
        let title: String
        let status: Status
        /// Added after the plan was locked: doesn't count toward the streak.
        let late: Bool
        /// Moved here unfinished from an earlier day: the first day it was planned for.
        let carriedFrom: String?

        var isDoing: Bool { status == .doing }
    }

    struct Person: Codable, Sendable {
        let name: String
        /// Their local date: each person's "today" follows their own time zone.
        let today: String
        let planned: Int
        let done: Int
        let doing: String?
        /// Today's unfinished tasks, extras included: the one in progress first, then in list order.
        let due: [DueTask]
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

nonisolated extension WidgetData.Person {
    /// `due` is newer than the rest: a snapshot cached before it, or an older server, leaves it out.
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decode(String.self, forKey: .name)
        today = try c.decode(String.self, forKey: .today)
        planned = try c.decode(Int.self, forKey: .planned)
        done = try c.decode(Int.self, forKey: .done)
        doing = try c.decodeIfPresent(String.self, forKey: .doing)
        due = try c.decodeIfPresent([WidgetData.DueTask].self, forKey: .due) ?? []
        streak = try c.decode(Int.self, forKey: .streak)
        days = try c.decode([WidgetData.Day].self, forKey: .days)
    }
}
