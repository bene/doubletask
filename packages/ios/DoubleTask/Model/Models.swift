import Foundation

// Mirrors packages/shared/src/types.ts. Timestamps are epoch milliseconds, days are `yyyy-MM-dd` keys.

nonisolated enum TaskStatus: String, Codable, Hashable, Sendable {
    case todo, doing, done
}

nonisolated struct TaskItem: Codable, Identifiable, Hashable, Sendable {
    let id: String
    var date: String
    var title: String
    var status: TaskStatus
    var position: Int
    /// Added after the plan for its day was locked: doesn't count toward streaks.
    var late: Bool
    /// The repeating task this is an occurrence of.
    var seriesId: String?
    /// How that repeating task repeats.
    var `repeat`: Repeat?
    /// Not finished on an earlier day, so it moved here: the first day it was planned for.
    var carriedFrom: String?
    /// On an unfinished past task: the day it moved on to.
    var carriedTo: String?
    var startedAt: Double?
    var completedAt: Double?
    var createdAt: Double

    var isDone: Bool { status == .done }
    var isDoing: Bool { status == .doing }
}

nonisolated struct Prefs: Codable, Hashable, Sendable {
    var notifyStart: Bool
    var notifyFinish: Bool
    var notifyCheer: Bool
    var notifyReminder: Bool
}

nonisolated struct PublicUser: Codable, Hashable, Identifiable, Sendable {
    let id: String
    var name: String
    var timezone: String
    var color: String
    var createdAt: Double
}

nonisolated struct Me: Codable, Hashable, Sendable {
    let id: String
    var name: String
    var timezone: String
    var color: String
    var createdAt: Double
    var email: String
    /// False until the address is confirmed. Always true when the server can't send email.
    var emailVerified: Bool
    var inviteCode: String
    var prefs: Prefs
    var buddy: PublicUser?
    var pairedAt: Double?
}

nonisolated struct DayBoard: Codable, Hashable, Sendable {
    var date: String
    var tasks: [TaskItem]
    /// When the plan for this day locks (10 PM the evening before).
    var lockAt: Double
    /// Whether planned tasks can still be added and removed.
    var editable: Bool
}

nonisolated struct StreakInfo: Codable, Hashable, Sendable {
    var current: Int
    var longest: Int
    var todayComplete: Bool
    /// The streak is alive but today isn't complete yet.
    var atRisk: Bool
}

nonisolated struct PersonOverview: Codable, Hashable, Sendable {
    var user: PublicUser
    var today: DayBoard
    var tomorrow: DayBoard
    var streak: StreakInfo
    var online: Bool
    /// When they last had the app open: while online, when they came online.
    var lastSeenAt: Double?
}

nonisolated struct Overview: Codable, Hashable, Sendable {
    var me: PersonOverview
    var buddy: PersonOverview?
    var duoStreak: Int
    var serverTime: Double
}

nonisolated struct DayStat: Codable, Hashable, Sendable {
    let date: String
    let planned: Int
    let done: Int

    var isPerfect: Bool { planned > 0 && done >= planned }
}

nonisolated struct History: Codable, Hashable, Sendable {
    var user: PublicUser
    var today: String
    var days: [DayStat]
    var streak: StreakInfo
    var totalDone: Int
    var perfectDays: Int
}

nonisolated struct Series: Codable, Identifiable, Hashable, Sendable {
    let id: String
    var title: String
    var `repeat`: Repeat
    var startDate: String
    /// The next day it lands on, from today on; nil once it has ended.
    var next: String?
}

nonisolated enum ActivityType: String, Codable, Sendable {
    case taskStarted = "task_started"
    case taskFinished = "task_finished"
    case allDone = "all_done"
    case cheer, nudge, paired, unpaired
}

nonisolated struct ActivityItem: Codable, Identifiable, Hashable, Sendable {
    struct Meta: Codable, Hashable, Sendable {
        var done: Int?
        var total: Int?
        var streak: Int?
    }

    let id: String
    let type: ActivityType
    let actorId: String
    let actorName: String
    let taskTitle: String?
    let emoji: String?
    let meta: Meta?
    let createdAt: Double
    var read: Bool

    var isCheerable: Bool { type == .taskStarted || type == .taskFinished || type == .allDone }
}

nonisolated struct InvitePreview: Codable, Sendable {
    let name: String
    let color: String
    /// False when the inviter already has a buddy.
    let available: Bool
}

/// Live events from `GET /api/events`.
nonisolated enum ServerEvent: Decodable, Sendable {
    case hello
    case tasks(userId: String)
    case activity(ActivityItem)
    case buddy
    case presence(userId: String, online: Bool, lastSeenAt: Double)
    case unknown

    private enum CodingKeys: String, CodingKey { case type, userId, activity, online, lastSeenAt }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        switch try c.decode(String.self, forKey: .type) {
        case "hello": self = .hello
        case "tasks": self = .tasks(userId: try c.decode(String.self, forKey: .userId))
        case "activity": self = .activity(try c.decode(ActivityItem.self, forKey: .activity))
        case "buddy": self = .buddy
        case "presence":
            self = .presence(
                userId: try c.decode(String.self, forKey: .userId),
                online: try c.decode(Bool.self, forKey: .online),
                lastSeenAt: try c.decode(Double.self, forKey: .lastSeenAt)
            )
        default: self = .unknown
        }
    }
}

nonisolated enum Limits {
    static let titleMax = 140
    static let tasksPerDay = 25
    static let nameMax = 40
    static let passwordMin = 8
}

nonisolated let cheerEmojis = ["👏", "🔥", "💪", "🎉", "☕️", "🫶"]

/// Hour (local time) the plan for the following day locks.
nonisolated let planDeadlineHour = 22

extension Array where Element == TaskItem {
    /// Planned tasks only: extras don't count toward the streak.
    var planned: [TaskItem] { filter { !$0.late } }
    var doneCount: Int { filter(\.isDone).count }
    /// At least one planned task, and every planned task done.
    var isPerfect: Bool {
        let planned = self.planned
        return !planned.isEmpty && planned.allSatisfy(\.isDone)
    }
}
