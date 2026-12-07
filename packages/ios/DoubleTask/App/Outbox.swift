import Foundation

/// A change to my own tasks. It shows on my boards the moment it's made, and keeps showing on top of what the
/// server says until the server has it (see `AppModel+Sync.swift`).
nonisolated enum TaskChange: Codable, Hashable, Sendable {
    /// With `rule`, it becomes a repeating task starting that day. `seriesId` puts back a removed occurrence (undo).
    case add(id: String, date: String, title: String, rule: Repeat?, seriesId: String?, at: Double)
    /// With `setsRepeat`, `rule` is the new repeat; nil stops repeating.
    case update(id: String, status: TaskStatus?, title: String?, setsRepeat: Bool, rule: Repeat?, at: Double)
    case delete(id: String)
    /// `ids` is the day's full new order.
    case reorder(date: String, ids: [String])

    /// The API call that makes the change on the server. The server takes each of them twice without harm,
    /// which matters when a request went through but its answer got lost.
    var request: (method: String, path: String, body: [String: Any]?) {
        switch self {
        case let .add(id, date, title, rule, seriesId, _):
            var body: [String: Any] = ["id": id, "date": date, "title": title]
            if let rule { body["repeat"] = rule.json }
            if let seriesId { body["seriesId"] = seriesId }
            return ("POST", "/tasks", body)
        case let .update(id, status, title, setsRepeat, rule, _):
            var body: [String: Any] = [:]
            if let status { body["status"] = status.rawValue }
            if let title { body["title"] = title }
            if setsRepeat { body["repeat"] = rule.map { $0.json as Any } ?? NSNull() }
            return ("PATCH", "/tasks/\(id)", body)
        case let .delete(id):
            return ("DELETE", "/tasks/\(id)", nil)
        case let .reorder(_, ids):
            return ("POST", "/tasks/reorder", ["ids": ids])
        }
    }

    var taskId: String? {
        switch self {
        case let .add(id, _, _, _, _, _), let .update(id, _, _, _, _, _), let .delete(id): id
        case .reorder: nil
        }
    }

    /// Whether the list of repeating tasks may look different afterwards.
    var touchesRepeats: Bool {
        switch self {
        case let .add(_, _, _, rule, seriesId, _): rule != nil || seriesId != nil
        case let .update(_, _, title, setsRepeat, _, _): setsRepeat || title != nil
        case .delete, .reorder: false
        }
    }

    func applied(to overview: Overview) -> Overview {
        var next = overview
        apply(to: &next.me.today)
        apply(to: &next.me.tomorrow)
        return next
    }

    /// Shows the change on a day's board, as the server will make it. Applying it again changes nothing more,
    /// so it can go on top of an overview that already has it.
    func apply(to board: inout DayBoard) {
        switch self {
        case let .add(id, date, title, rule, seriesId, at):
            guard board.date == date, !board.tasks.contains(where: { $0.id == id }) else { return }
            // A repeat that skips the day it was added for starts on its next day instead.
            if let rule, !rule.occurs(on: date, start: date) { return }
            board.tasks.append(TaskItem(
                id: id, date: date, title: title, status: .todo,
                position: (board.tasks.map(\.position).max() ?? 0) + 1,
                late: !board.editable, seriesId: seriesId, repeat: rule,
                carriedFrom: nil, carriedTo: nil, startedAt: nil, completedAt: nil, createdAt: at
            ))

        case let .update(id, status, title, setsRepeat, rule, at):
            guard board.tasks.contains(where: { $0.id == id }) else { return }
            board.tasks = board.tasks.map { task in
                guard task.id == id else {
                    // Starting a task pauses whatever else was in progress (as the server does).
                    var other = task
                    if status == .doing && task.status == .doing { other.status = .todo }
                    return other
                }
                var next = task
                if let title { next.title = title }
                if setsRepeat {
                    next.repeat = rule
                    if rule == nil { next.seriesId = nil }
                }
                if let status, status != task.status {
                    next.status = status
                    if status == .doing { next.startedAt = next.startedAt ?? at }
                    if status == .done {
                        next.startedAt = next.startedAt ?? at
                        next.completedAt = at
                    } else {
                        next.completedAt = nil
                    }
                }
                return next
            }

        case let .delete(id):
            board.tasks.removeAll { $0.id == id }

        case let .reorder(date, ids):
            guard board.date == date else { return }
            board.tasks = board.tasks
                .map { task in
                    var task = task
                    task.position = (ids.firstIndex(of: task.id) ?? ids.count) + 1
                    return task
                }
                .sorted { ($0.position, $0.createdAt) < ($1.position, $1.createdAt) }
        }
    }
}

/// A change waiting in the outbox.
nonisolated struct PendingChange: Codable, Identifiable, Sendable {
    let id: UUID
    let change: TaskChange
    /// When it was made (epoch ms). The server judges it by the day and the plan deadline as they were then, so a
    /// task finished offline before midnight counts for its day even if it only syncs the next morning.
    let madeAt: Double?
    /// Times the server answered with an error it may get over (5xx).
    var failures = 0
    /// It had to wait for the connection, so whoever made it has moved on: if the server refuses it later,
    /// say which task it was.
    var deferred = false
}

/// My changes the server doesn't have yet, in the order they were made. Kept on disk, so changes made offline
/// survive the app being closed.
@Observable final class Outbox {
    private(set) var entries: [PendingChange]

    private static var file: URL {
        URL.applicationSupportDirectory.appending(path: "outbox.json")
    }

    init() {
        let stored = (try? Data(contentsOf: Self.file)).flatMap { try? JSONDecoder().decode([PendingChange].self, from: $0) }
        entries = stored ?? []
    }

    var isEmpty: Bool { entries.isEmpty }
    var count: Int { entries.count }

    func append(_ change: TaskChange, madeAt: Double) -> UUID {
        let entry = PendingChange(id: UUID(), change: change, madeAt: madeAt)
        entries.append(entry)
        save()
        return entry.id
    }

    func remove(_ id: UUID) {
        entries.removeAll { $0.id == id }
        save()
    }

    /// Counts a failed attempt; returns how many there have been.
    func recordFailure(_ id: UUID) -> Int {
        guard let i = entries.firstIndex(where: { $0.id == id }) else { return 0 }
        entries[i].failures += 1
        save()
        return entries[i].failures
    }

    func markDeferred() {
        guard entries.contains(where: { !$0.deferred }) else { return }
        for i in entries.indices { entries[i].deferred = true }
        save()
    }

    func clear() {
        entries = []
        Self.clearStored()
    }

    static func clearStored() {
        try? FileManager.default.removeItem(at: file)
    }

    private func save() {
        guard !entries.isEmpty else { return Self.clearStored() }
        do {
            try FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
            try JSONEncoder().encode(entries).write(to: Self.file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            #if DEBUG
            print("[outbox] Couldn't save: \(error)")
            #endif
        }
    }
}
