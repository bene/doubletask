import SwiftUI

/// How a task edit treats its repeat: leave it alone, or set it (nil stops repeating).
enum RepeatChange {
    case keep
    case set(Repeat?)
}

extension AppModel {
    // MARK: - Tasks
    //
    // Each change shows right away and goes to the server through the outbox (AppModel+Sync.swift), which
    // keeps it while offline and takes it back off the boards if the server refuses it.

    /// Adds a task. With `repeat`, it becomes a repeating task starting that day. `seriesId` puts back a
    /// removed occurrence of a repeating task (undo).
    func addTask(date: String, title: String, repeat rule: Repeat? = nil, seriesId: String? = nil) {
        let title = String(title.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Limits.titleMax))
        guard !title.isEmpty else { return }

        if let rule, !rule.occurs(on: date, start: date) {
            // The rule skips the day it was added for, so it starts on its next day instead.
            let next = rule.nextOccurrence(start: date, from: date)
            let summary = RepeatCopy.describe(rule, start: date).replacingOccurrences(of: "Every", with: "every", options: .anchored)
            toasts.show("“\(title)” repeats \(summary)", message: next.map { "It starts \(Format.shortDate($0))." }, symbol: "repeat")
        }
        Haptics.tap()
        commit(.add(id: UUID().uuidString.lowercased(), date: date, title: title, rule: rule, seriesId: seriesId, at: Date.now.ms))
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
        let wasPerfect = overview?.me.today.tasks.isPerfect ?? false
        var setsRepeat = false
        var rule: Repeat?
        if case let .set(next) = change {
            setsRepeat = true
            rule = next
        }
        commit(.update(id: task.id, status: status, title: title, setsRepeat: setsRepeat, rule: rule, at: Date.now.ms), animation: .snappy)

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
    }

    func delete(_ task: TaskItem) {
        Haptics.tap()
        commit(.delete(id: task.id), animation: .snappy) { [weak self] result in
            guard let self else { return }
            let message: String?
            switch result {
            case .refused: return
            case .queued: message = "It syncs when you're back online."
            case .sent: message = task.seriesId != nil ? "Just this once — it still repeats." : nil
            }
            var toast = ToastCenter.Toast(icon: .symbol("trash"), title: "Removed “\(task.title)”", message: message, duration: .seconds(5))
            toast.action = .init(label: "Undo") {
                self.addTask(date: task.date, title: task.title, seriesId: task.seriesId)
                self.toasts.dismiss()
            }
            toasts.show(toast)
        }
    }

    /// Reorders a day's tasks; `ids` is the full new order.
    func reorder(date: String, ids: [String]) {
        commit(.reorder(date: date, ids: ids))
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
