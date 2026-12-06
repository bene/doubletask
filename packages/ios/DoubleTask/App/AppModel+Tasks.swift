import SwiftUI

/// How a task edit treats its repeat: leave it alone, or set it (nil stops repeating).
enum RepeatChange {
    case keep
    case set(Repeat?)
}

extension AppModel {
    // MARK: - Optimistic helpers

    /// Applies `change` to my today and tomorrow boards.
    private func patchMyBoards(_ change: (inout DayBoard) -> Void) {
        guard var next = overview else { return }
        change(&next.me.today)
        change(&next.me.tomorrow)
        overview = next
    }

    private func revert(to previous: Overview?, after error: Error) {
        if let previous { overview = previous }
        toasts.error(error)
    }

    private func refreshAfterWrite() {
        Task {
            await loadOverview()
            await loadHistory(.me)
        }
    }

    // MARK: - Tasks

    /// Adds a task. With `repeat`, it becomes a repeating task starting that day. `seriesId` puts back a
    /// removed occurrence of a repeating task (undo).
    func addTask(date: String, title: String, repeat rule: Repeat? = nil, seriesId: String? = nil) {
        let title = String(title.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Limits.titleMax))
        guard !title.isEmpty else { return }
        let id = UUID().uuidString.lowercased()
        let previous = overview

        if let rule, !rule.occurs(on: date, start: date) {
            // The rule skips the day it was added for, so it starts on its next day instead.
            let next = rule.nextOccurrence(start: date, from: date)
            let summary = RepeatCopy.describe(rule, start: date).replacingOccurrences(of: "Every", with: "every", options: .anchored)
            toasts.show("“\(title)” repeats \(summary)", message: next.map { "It starts \(Format.shortDate($0))." }, symbol: "repeat")
        } else {
            patchMyBoards { board in
                guard board.date == date else { return }
                board.tasks.append(TaskItem(
                    id: id, date: date, title: title, status: .todo,
                    position: (board.tasks.map(\.position).max() ?? 0) + 1,
                    late: !board.editable, seriesId: seriesId, repeat: rule,
                    carriedFrom: nil, carriedTo: nil, startedAt: nil, completedAt: nil,
                    createdAt: Date.now.timeIntervalSince1970 * 1000
                ))
            }
        }
        Haptics.tap()

        var body: [String: Any] = ["id": id, "date": date, "title": title]
        if let rule { body["repeat"] = rule.json }
        if let seriesId { body["seriesId"] = seriesId }
        Task {
            do {
                let _: Ignored = try await api.post("/tasks", body)
                if rule != nil { await loadSeries() }
            } catch {
                revert(to: previous, after: error)
            }
            await loadOverview()
        }
    }

    func setStatus(_ task: TaskItem, _ status: TaskStatus) {
        updateTask(task, status: status)
    }

    func toggleDone(_ task: TaskItem) {
        updateTask(task, status: task.isDone ? .todo : .done)
    }

    func toggleDoing(_ task: TaskItem) {
        updateTask(task, status: task.isDoing ? .todo : .doing)
    }

    func rename(_ task: TaskItem, to title: String) {
        let title = String(title.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Limits.titleMax))
        guard !title.isEmpty, title != task.title else { return }
        updateTask(task, title: title)
    }

    func setRepeat(_ task: TaskItem, _ rule: Repeat?) {
        updateTask(task, repeat: .set(rule))
    }

    func updateTask(_ task: TaskItem, status: TaskStatus? = nil, title: String? = nil, repeat change: RepeatChange = .keep) {
        let previous = overview
        let wasPerfect = previous?.me.today.tasks.isPerfect ?? false
        let now = Date.now.timeIntervalSince1970 * 1000

        withAnimation(.snappy) {
            patchMyBoards { board in
                guard board.tasks.contains(where: { $0.id == task.id }) else { return }
                board.tasks = board.tasks.map { t in
                    guard t.id == task.id else {
                        // Starting a task pauses whatever else was in progress (as the server does).
                        var other = t
                        if status == .doing && t.status == .doing { other.status = .todo }
                        return other
                    }
                    var next = t
                    if let title { next.title = title }
                    if case let .set(rule) = change {
                        next.repeat = rule
                        if rule == nil { next.seriesId = nil }
                    }
                    if let status, status != t.status {
                        next.status = status
                        if status == .doing { next.startedAt = next.startedAt ?? now }
                        if status == .done {
                            next.startedAt = next.startedAt ?? now
                            next.completedAt = now
                        } else {
                            next.completedAt = nil
                        }
                    }
                    return next
                }
            }
        }

        if status == .done {
            if !wasPerfect, let after = overview, after.me.today.tasks.isPerfect {
                let streak = after.me.streak.todayComplete ? after.me.streak.current : after.me.streak.current + 1
                celebrate()
                toasts.show(ToastCenter.Toast(
                    icon: .emoji("🔥"),
                    title: streak > 1 ? "Perfect day! \(streak)-day streak" : "Perfect day! Your streak begins",
                    message: "Every planned task done. Your buddy just got the news.",
                    style: .success, duration: .seconds(6)
                ))
            } else {
                Haptics.success()
            }
        } else if status != nil {
            Haptics.tap()
        }
        if let overview { system.overviewChanged(overview) }

        var body: [String: Any] = [:]
        if let status { body["status"] = status.rawValue }
        if let title { body["title"] = title }
        if case let .set(rule) = change { body["repeat"] = rule.map { $0.json as Any } ?? NSNull() }
        Task {
            do {
                let _: Ignored = try await api.patch("/tasks/\(task.id)", body)
            } catch {
                revert(to: previous, after: error)
            }
            refreshAfterWrite()
            if case .set = change { await loadSeries() } else if title != nil { await loadSeries() }
        }
    }

    func delete(_ task: TaskItem) {
        let previous = overview
        withAnimation(.snappy) {
            patchMyBoards { board in board.tasks.removeAll { $0.id == task.id } }
        }
        Haptics.tap()
        Task {
            do {
                try await api.delete("/tasks/\(task.id)")
                var toast = ToastCenter.Toast(
                    icon: .symbol("trash"), title: "Removed “\(task.title)”",
                    message: task.seriesId != nil ? "Just this once — it still repeats." : nil, duration: .seconds(5)
                )
                toast.action = .init(label: "Undo") {
                    self.addTask(date: task.date, title: task.title, seriesId: task.seriesId)
                    self.toasts.dismiss()
                }
                toasts.show(toast)
            } catch {
                revert(to: previous, after: error)
            }
            await loadOverview()
        }
    }

    /// Reorders a day's tasks; `ids` is the full new order.
    func reorder(date: String, ids: [String]) {
        let previous = overview
        patchMyBoards { board in
            guard board.date == date else { return }
            board.tasks = board.tasks
                .map { t in var t = t; t.position = (ids.firstIndex(of: t.id) ?? ids.count) + 1; return t }
                .sorted { ($0.position, $0.createdAt) < ($1.position, $1.createdAt) }
        }
        Task {
            do {
                let _: Ignored = try await api.post("/tasks/reorder", ["ids": ids])
            } catch {
                revert(to: previous, after: error)
            }
            await loadOverview()
        }
    }

    // MARK: - Repeating tasks

    /// Changes how a repeating task repeats, or stops it with nil.
    func updateSeries(_ series: Series, repeat rule: Repeat?) {
        let previous = self.series
        withAnimation {
            if let rule {
                self.series = self.series.map { $0.id == series.id ? Series(id: $0.id, title: $0.title, repeat: rule, startDate: $0.startDate, next: $0.next) : $0 }
            } else {
                self.series.removeAll { $0.id == series.id }
            }
        }
        Task {
            do {
                if let rule {
                    let _: Ignored = try await api.patch("/series/\(series.id)", ["repeat": rule.json])
                } else {
                    try await api.delete("/series/\(series.id)")
                    toasts.show("Stopped repeating", message: "Tasks already on your list stay there.", symbol: "repeat")
                }
            } catch {
                self.series = previous
                toasts.error(error)
            }
            await loadSeries()
            await loadOverview()
        }
    }

    // MARK: - Buddy

    func cheer(_ emoji: String, taskId: String?) {
        Haptics.soft()
        var body: [String: Any] = ["emoji": emoji]
        if let taskId { body["taskId"] = taskId }
        Task {
            do {
                let _: Ignored = try await api.post("/cheer", body)
            } catch {
                toasts.error(error)
            }
        }
    }

    func nudge() async {
        do {
            let _: Ignored = try await api.post("/nudge")
            toasts.success("Nudge sent ⏰")
        } catch {
            toasts.warning(error.localizedDescription)
        }
    }
}
