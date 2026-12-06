import ActivityKit
import Foundation

/// The Live Activity shown on the Lock Screen and in the Dynamic Island while you work on a task.
/// The app starts it when you start a task and ends it when you finish or pause; the widget extension draws it.
nonisolated struct FocusActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable, Sendable {
        var taskTitle: String
        var startedAt: Date
        /// Today's planned tasks, extras included.
        var done: Int
        var total: Int
        var buddyName: String?
        /// What your buddy is working on, as of the app's last update.
        var buddyTask: String?
        var buddyStartedAt: Date?
    }

    /// Set when the activity starts; identifies the task so a restart of the same task reuses it.
    var taskId: String
}
