import SwiftUI

struct PlanView: View {
    @Environment(AppModel.self) private var model
    @State private var editMode = EditMode.inactive

    var body: some View {
        NavigationStack {
            Group {
                if let overview = model.overview {
                    content(overview)
                } else {
                    LoadingList()
                }
            }
            .appBackground()
            .navigationTitle("Plan")
            .navigationSubtitle(model.overview.map { "Tomorrow · \(Format.longDate($0.me.tomorrow.date))" } ?? "Tomorrow")
            .refreshable { await model.refreshAll() }
            .environment(\.editMode, $editMode)
            .toolbar {
                if (model.overview?.me.tomorrow.tasks.count ?? 0) > 1 {
                    ToolbarItem(placement: .topBarLeading) {
                        Button(editMode.isEditing ? "Done" : "Reorder", systemImage: editMode.isEditing ? "checkmark" : "arrow.up.arrow.down") {
                            withAnimation { editMode = editMode.isEditing ? .inactive : .active }
                        }
                    }
                }
                ActivityToolbarItem()
            }
        }
    }

    @ViewBuilder private func content(_ overview: Overview) -> some View {
        let board = overview.me.tomorrow
        List {
            if model.showsSyncBanner {
                Section { SyncBanner() }
                    .bareRow()
            }
            if let draft = model.planDraft {
                Section {
                    Banner(systemImage: "square.and.arrow.down", title: "Shared to DoubleTask", message: "Edit it if you like, then press Return to add it to your plan.") {
                        Button("Dismiss", systemImage: "xmark") { model.planDraft = nil }
                            .labelStyle(.iconOnly)
                            .buttonStyle(.glass)
                    }
                }
                .bareRow()
                .id(draft)
            }

            Section { DeadlineCard(board: board) }
                .bareRow()

            Section {
                AddTaskField(
                    date: board.date,
                    placeholder: board.editable ? "What will you do tomorrow?" : "Add an extra task for tomorrow…",
                    initialValue: model.planDraft,
                    autoFocus: model.planDraft != nil
                )
                .id(model.planDraft ?? "")
                .surfaceRow()
                .onSubmit { model.planDraft = nil }

                if board.tasks.isEmpty {
                    EmptyBox(
                        systemImage: "sparkles", title: "A fresh page",
                        message: "Start with the most important thing. Tip: share a link or text from any app to DoubleTask and it lands right here.",
                        tint: Palette.accent
                    )
                    .padding(.vertical, 4)
                    .surfaceRow()
                }

                ForEach(board.tasks) { task in
                    TaskRow(task: task, mode: .plan, canEdit: board.editable || task.late || task.carriedFrom != nil)
                }
                .onMove { from, to in
                    var ids = board.tasks.map(\.id)
                    ids.move(fromOffsets: from, toOffset: to)
                    model.reorder(date: board.date, ids: ids)
                }
                .deleteDisabled(true)
            } header: {
                Text("Your plan")
            } footer: {
                VStack(alignment: .leading, spacing: 8) {
                    if !board.tasks.isEmpty {
                        Text("\(Format.plural(board.tasks.count, "task")) · drag to set the order you'll tackle them")
                    }
                    CarryOverNote(me: overview.me)
                }
            }

            RepeatsSection(today: overview.me.today.date)

            if let buddy = overview.buddy {
                BuddyPlanSection(buddy: buddy)
            }
        }
        .listSectionSpacing(14)
        .animation(.snappy, value: board.tasks)
    }
}

/// How long until the plan locks, or that it has.
private struct DeadlineCard: View {
    let board: DayBoard

    /// The bar fills over the day, from midnight until the 10 PM lock.
    private let window = Double(planDeadlineHour) * 3_600_000

    var body: some View {
        Ticking(interval: 15) { now in
            let left = board.lockAt - now.ms
            if board.editable {
                let urgent = left < 3_600_000
                VStack(alignment: .leading, spacing: 10) {
                    HStack(alignment: .firstTextBaseline) {
                        Text("Locks in \(Text(Format.countdown(left)).foregroundStyle(urgent ? .red : Palette.accent))")
                            .font(.brandHeadline)
                        Spacer()
                        Text("at \(Format.time(board.lockAt))").font(.subheadline).foregroundStyle(.secondary)
                    }
                    .monospacedDigit()
                    ProgressView(value: min(1, max(0, 1 - left / window)))
                        .tint(urgent ? .red : Palette.accent)
                    Text("Add everything you want to get done. At 10 PM the plan locks — finish all planned tasks to grow your streak.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .card(tint: urgent ? .red : Palette.accent)
            } else {
                let count = board.tasks.planned.count
                Banner(
                    systemImage: "lock.fill",
                    title: "Plan locked at 10 PM",
                    message: count > 0
                        ? "\(Format.plural(count, "task")) locked in. Planned tasks can't be removed anymore — you've got this."
                        : "Nothing was planned in time, so this day can't extend your streak. Extras are still welcome.",
                    tint: .secondary
                ) { EmptyView() }
            }
        }
    }
}

/// Today's unfinished tasks move on to tomorrow at midnight, unless they're already on its list.
private struct CarryOverNote: View {
    let me: PersonOverview

    var body: some View {
        let tomorrow = me.tomorrow.tasks
        let open = me.today.tasks.filter { task in
            !task.isDone && !tomorrow.contains { next in
                next.title.trimmingCharacters(in: .whitespaces).lowercased() == task.title.trimmingCharacters(in: .whitespaces).lowercased()
                    || (task.seriesId != nil && next.seriesId == task.seriesId)
            }
        }
        if let first = open.first {
            let names = open.count == 1 ? "“\(first.title)”" : "“\(first.title)” and \(Format.plural(open.count - 1, "more task"))"
            Label(
                "\(names) from today will move here at midnight if \(open.count == 1 ? "it isn't" : "they aren't") done. Carried-over tasks count toward the streak, but you can remove them any time.",
                systemImage: "arrow.turn.down.right"
            )
        }
    }
}

/// Every repeating task, with when it comes up next. Tap one to change or stop it.
private struct RepeatsSection: View {
    @Environment(AppModel.self) private var model
    let today: String
    @State private var editing: Series?

    var body: some View {
        if !model.series.isEmpty {
            Section {
                ForEach(model.series) { series in
                    Button {
                        editing = series
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "repeat")
                                .font(.footnote.weight(.bold))
                                .foregroundStyle(Palette.accent)
                                .frame(width: 28, height: 28)
                                .background(Palette.soft(.me), in: Circle())
                            VStack(alignment: .leading, spacing: 2) {
                                Text(series.title).font(.body.weight(.medium)).foregroundStyle(.primary).lineLimit(1)
                                Text(RepeatCopy.describe(series.repeat, start: series.startDate))
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(1)
                            }
                            Spacer(minLength: 8)
                            Text(series.next.map { Format.upcoming($0, today: today) } ?? "Ended")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.secondary)
                        }
                    }
                    .surfaceRow()
                    .swipeActions {
                        Button("Stop", systemImage: "stop.circle", role: .destructive) {
                            model.updateSeries(series, repeat: nil)
                        }
                    }
                }
            } header: {
                Text("Repeating")
            } footer: {
                Text("These land on your plan by themselves. Tap one to change it, or swipe to stop it.")
            }
            .sheet(item: $editing) { series in
                RepeatEditor(anchor: series.startDate, from: today, value: series.repeat, title: series.title) {
                    model.updateSeries(series, repeat: $0)
                }
            }
        }
    }
}

private struct BuddyPlanSection: View {
    @Environment(AppModel.self) private var model
    let buddy: PersonOverview
    @State private var nudging = false

    var body: some View {
        let name = buddy.user.name
        let board = buddy.tomorrow
        Section {
            if board.tasks.isEmpty {
                EmptyBox(systemImage: "moon.stars", title: "Nothing yet", message: "\(name) hasn't planned tomorrow yet.") {
                    if board.editable {
                        Button {
                            nudging = true
                            Task {
                                await model.nudge()
                                nudging = false
                            }
                        } label: {
                            Label("Nudge \(name)", systemImage: "bell.and.waves.left.and.right")
                        }
                        .buttonStyle(.glass)
                        .disabled(nudging)
                    }
                }
                .padding(.vertical, 4)
                .surfaceRow()
            }
            ForEach(board.tasks) { task in
                BuddyTaskRow(task: task, buddyName: name, interactive: false)
            }
        } header: {
            HStack(spacing: 8) {
                Avatar(name: name, who: .buddy, size: 22, online: nil)
                Text("\(name)'s plan")
            }
        } footer: {
            Text(board.tasks.isEmpty
                ? (board.editable ? "Locks at \(Format.time(board.lockAt)) your time." : "Locked.")
                : "\(Format.plural(board.tasks.count, "task")) \(board.editable ? "so far" : "locked in")")
        }
    }
}
