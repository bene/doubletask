import Foundation

/// The server's limits (`LIMITS` in packages/shared), for the app and the share extension.
nonisolated enum Limits {
    static let titleMax = 140
    static let tasksPerDay = 25
    static let nameMax = 40
    static let passwordMin = 8
}

/// Hour (local time) the plan for the following day locks.
nonisolated let planDeadlineHour = 22
