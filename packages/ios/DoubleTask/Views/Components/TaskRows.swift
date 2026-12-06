import SwiftUI

/// The round checkbox: empty, in progress (dot), or done (check).
struct StatusCircle: View {
    let status: TaskStatus
    let who: Who
    var dashed = false

    var body: some View {
        let color = Palette.color(who)
        ZStack {
            if dashed {
                Circle().strokeBorder(Color(.separator), style: StrokeStyle(lineWidth: 2, dash: [3, 3]))
            } else {
                switch status {
                case .done:
                    Circle().fill(color)
                    Image(systemName: "checkmark")
                        .font(.system(size: 13, weight: .heavy))
                        .foregroundStyle(.white)
                        .transition(.scale.combined(with: .opacity))
                case .doing:
                    Circle().fill(color.opacity(0.15))
                    Circle().strokeBorder(color, lineWidth: 2)
                    Circle().fill(color).frame(width: 10, height: 10)
                case .todo:
                    Circle().strokeBorder(Color(.tertiaryLabel), lineWidth: 2)
                }
            }
        }
        .frame(width: 26, height: 26)
        .animation(.spring(duration: 0.3, bounce: 0.4), value: status)
    }
}

/// "In progress · 12m", "Done 11:42 · took 25m", plus the chips for carried-over, repeating and extra tasks.
struct TaskMeta: View {
    let task: TaskItem
    let who: Who

    var body: some View {
        if hasContent {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 6) { items }
                VStack(alignment: .leading, spacing: 3) { items }
            }
            .font(.caption)
            .foregroundStyle(.secondary)
        }
    }

    private var hasContent: Bool {
        task.isDoing || (task.isDone && task.completedAt != nil) || task.late || task.repeat != nil || task.carriedFrom != nil
            || (task.carriedTo != nil && !task.isDone)
    }

    @ViewBuilder private var items: some View {
        if task.isDoing, let startedAt = task.startedAt {
            Ticking(interval: 15) { now in
                HStack(spacing: 4) {
                    Circle().fill(Palette.color(who)).frame(width: 6, height: 6)
                    Text("In progress · \(Format.duration(now.ms - startedAt))")
                }
                .foregroundStyle(.primary)
                .fontWeight(.medium)
            }
        } else if task.isDone, let completedAt = task.completedAt {
            let took = task.startedAt.map { completedAt - $0 } ?? 0
            Text("Done \(Format.time(completedAt))\(took > 60_000 ? " · took \(Format.duration(took))" : "")")
        }
        if let from = task.carriedFrom {
            Chip(text: "From \(Format.dayFrom(from, from: task.date))", systemImage: "arrow.turn.down.right")
                .accessibilityHint("Not finished on \(Format.longDate(from)), so it moved on. It counts toward the streak, but you can remove it any time.")
        }
        if let to = task.carriedTo, !task.isDone {
            Text("Moved on to \(to == DayKey.adding(1, to: task.date) ? "the next day" : Format.dayFrom(to, from: task.date))")
        }
        if let rule = task.repeat {
            Label(RepeatCopy.describe(rule, start: task.carriedFrom ?? task.date), systemImage: "repeat")
                .labelStyle(TightLabelStyle())
                .lineLimit(1)
        }
        if task.late {
            Chip(text: "Extra", color: .orange)
                .accessibilityHint("Added after the 10 PM deadline, so it doesn't count toward the streak.")
        }
    }
}

struct TightLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 3) {
            configuration.icon.imageScale(.small)
            configuration.title
        }
    }
}

/// One of my tasks. On Today it has work controls; on Plan it has planning controls.
struct TaskRow: View {
    enum Mode { case today, plan }

    @Environment(AppModel.self) private var model
    let task: TaskItem
    let mode: Mode
    /// Whether it may be renamed or removed: the plan isn't locked, or it's an extra or carried over.
    let canEdit: Bool

    @State private var editing = false
    @State private var draft = ""
    @State private var pickingRepeat = false
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 12) {
            if mode == .today {
                Button {
                    model.toggleDone(task)
                } label: {
                    StatusCircle(status: task.status, who: .me)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(task.isDone ? "Mark as not done" : "Mark as done")
            } else {
                StatusCircle(status: .todo, who: .me, dashed: true)
            }

            VStack(alignment: .leading, spacing: 3) {
                if editing {
                    TextField("Task name", text: $draft)
                        .focused($focused)
                        .submitLabel(.done)
                        .onSubmit(save)
                        .onChange(of: focused) { _, isFocused in if !isFocused { save() } }
                        .onAppear { focused = true }
                } else {
                    Text(task.title)
                        .font(.body.weight(.medium))
                        .strikethrough(task.isDone, color: .secondary)
                        .foregroundStyle(task.isDone ? .secondary : .primary)
                        .lineLimit(3)
                }
                TaskMeta(task: task, who: .me)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            if mode == .today && !task.isDone {
                Button {
                    model.toggleDoing(task)
                } label: {
                    Image(systemName: task.isDoing ? "pause.fill" : "play.fill")
                        .font(.footnote.weight(.bold))
                        .frame(width: 34, height: 34)
                        .foregroundStyle(task.isDoing ? .white : Palette.accent)
                        .background(task.isDoing ? Palette.accent : Palette.soft(.me), in: Circle())
                        .contentTransition(.symbolEffect(.replace))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(task.isDoing ? "Pause" : "Start — your buddy gets notified")
            }
        }
        .padding(.vertical, 4)
        .listRowBackground(task.isDoing ? Palette.soft(.me).mix(with: Palette.surface, by: 0.4) : Palette.surface)
        .contentShape(Rectangle())
        .swipeActions(edge: .leading, allowsFullSwipe: true) {
            if mode == .today {
                Button {
                    model.toggleDone(task)
                } label: {
                    Label(task.isDone ? "Not Done" : "Done", systemImage: task.isDone ? "arrow.uturn.backward" : "checkmark")
                }
                .tint(task.isDone ? .gray : .green)
                if !task.isDone {
                    Button {
                        model.toggleDoing(task)
                    } label: {
                        Label(task.isDoing ? "Pause" : "Start", systemImage: task.isDoing ? "pause.fill" : "play.fill")
                    }
                    .tint(Palette.accent)
                }
            }
        }
        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
            if canEdit {
                Button(role: .destructive) {
                    model.delete(task)
                } label: {
                    Label("Remove", systemImage: "trash")
                }
            }
            Button {
                pickingRepeat = true
            } label: {
                Label("Repeat", systemImage: "repeat")
            }
            .tint(.indigo)
        }
        .contextMenu { menu }
        .sheet(isPresented: $pickingRepeat) {
            RepeatEditor(anchor: task.date, value: task.repeat, title: task.title) { model.setRepeat(task, $0) }
        }
    }

    @ViewBuilder private var menu: some View {
        if mode == .today {
            Button {
                model.toggleDone(task)
            } label: {
                Label(task.isDone ? "Mark as Not Done" : "Mark as Done", systemImage: task.isDone ? "circle" : "checkmark.circle")
            }
            if !task.isDone {
                Button {
                    model.toggleDoing(task)
                } label: {
                    Label(task.isDoing ? "Pause" : "Start", systemImage: task.isDoing ? "pause" : "play")
                }
            }
        }
        Button {
            draft = task.title
            editing = true
        } label: {
            Label("Rename", systemImage: "pencil")
        }
        .disabled(!canEdit)
        Button {
            pickingRepeat = true
        } label: {
            Label(task.repeat == nil ? "Repeat…" : "Change Repeat…", systemImage: "repeat")
        }
        Divider()
        if canEdit {
            Button(role: .destructive) {
                model.delete(task)
            } label: {
                Label("Remove", systemImage: "trash")
            }
        } else {
            Section("The plan locked at 10 PM — planned tasks stay on the list.") {
                Label("Remove", systemImage: "lock").disabled(true)
            }
        }
    }

    private func save() {
        guard editing else { return }
        editing = false
        model.rename(task, to: draft)
    }
}

/// One of my buddy's tasks: read-only, with a cheer for what they're on or just finished.
struct BuddyTaskRow: View {
    let task: TaskItem
    let buddyName: String
    var who: Who = .buddy
    var interactive = true

    var body: some View {
        HStack(spacing: 12) {
            StatusCircle(status: task.status, who: who)
                .accessibilityLabel(task.isDone ? "Done" : task.isDoing ? "In progress" : "Not started")
            VStack(alignment: .leading, spacing: 3) {
                Text(task.title)
                    .font(.body.weight(.medium))
                    .strikethrough(task.isDone, color: .secondary)
                    .foregroundStyle(task.isDone ? .secondary : .primary)
                    .lineLimit(3)
                TaskMeta(task: task, who: who)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if interactive && (task.isDoing || task.isDone) {
                CheerButton(taskId: task.id, label: "Cheer \(buddyName) on for “\(task.title)”")
            }
        }
        .padding(.vertical, 4)
        .listRowBackground(task.isDoing ? Palette.soft(who).mix(with: Palette.surface, by: 0.4) : Palette.surface)
    }
}
