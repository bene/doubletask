import SwiftUI

struct TodayView: View {
    @Environment(AppModel.self) private var model
    /// The greeting and the evening plan reminder follow the clock. (A `TimelineView` around the list and its
    /// navigation title sends the navigation bar into a layout loop, so this is a plain state.)
    @State private var now = Date.now

    var body: some View {
        NavigationStack {
            Group {
                if let overview = model.overview {
                    content(overview, now: now)
                } else {
                    LoadingList()
                }
            }
            .navigationTitle(title(now: now))
            .navigationSubtitle(model.overview.map { Format.longDate($0.me.today.date) } ?? "")
            .appBackground()
            .refreshable { await model.refreshAll() }
            .toolbar {
                if let streak = model.overview?.me.streak {
                    ToolbarItem(placement: .topBarLeading) {
                        StreakBadge(streak: streak).fixedSize()
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
                ActivityToolbarItem()
            }
        }
        .task {
            while !Task.isCancelled {
                now = .now
                try? await Task.sleep(for: .seconds(30))
            }
        }
    }

    private func title(now: Date) -> String {
        let greeting = Format.greeting(hour: Calendar.current.component(.hour, from: now))
        guard let name = model.me?.name.split(separator: " ").first else { return greeting }
        return "\(greeting), \(name)"
    }

    @ViewBuilder private func content(_ overview: Overview, now: Date) -> some View {
        @Bindable var model = model
        List {
            if model.showsSyncBanner {
                Section { SyncBanner() }
                    .bareRow()
            }
            if let me = model.me, !me.emailVerified {
                Section { VerifyEmailBanner(email: me.email) }
                    .bareRow()
            }
            PlanReminder(tomorrow: overview.me.tomorrow, now: now)

            if let buddy = overview.buddy {
                Section {
                    BuddyLiveCard(buddy: buddy) {
                        withAnimation { model.todaySegment = .buddy }
                    }
                }
                .bareRow()

                Section {
                    Picker("Whose tasks", selection: $model.todaySegment.animation()) {
                        Text("You").tag(Who.me)
                        Text(buddy.user.name).tag(Who.buddy)
                    }
                    .pickerStyle(.segmented)
                }
                .bareRow()
            }

            if model.todaySegment == .buddy, let buddy = overview.buddy {
                BuddyTasksSection(buddy: buddy)
            } else {
                MyTasksSection(me: overview.me)
            }
        }
        .listSectionSpacing(14)
        .animation(.snappy, value: overview.me.today.tasks)
    }
}

/// Your tasks, with a progress ring and a line of coaching.
private struct MyTasksSection: View {
    @Environment(AppModel.self) private var model
    let me: PersonOverview
    @State private var addingExtra = false

    var body: some View {
        let board = me.today
        Section {
            ProgressHeader(me: me).surfaceRow()

            if board.tasks.isEmpty {
                Group {
                    if board.editable {
                        EmptyBox(
                            systemImage: "sparkles", title: "Welcome aboard! Let's plan today",
                            message: "Since you just joined, today is open for planning. From now on, plans lock at 10 PM the night before.",
                            tint: Palette.accent
                        )
                    } else {
                        EmptyBox(
                            systemImage: "calendar.badge.clock", title: "No plan for today",
                            message: "Plans lock at 10 PM the night before. Plan tomorrow now so your streak can start — and add extras below if you like."
                        ) {
                            Button("Plan Tomorrow", systemImage: "calendar.badge.plus") { model.tab = .plan }
                                .buttonStyle(.glassProminent)
                        }
                    }
                }
                .padding(.vertical, 4)
                .surfaceRow()
            }

            ForEach(board.tasks) { task in
                TaskRow(task: task, mode: .today, canEdit: board.editable || task.late || task.carriedFrom != nil)
            }

            if board.editable {
                AddTaskField(date: board.date, placeholder: "Add a task for today…").surfaceRow()
            } else if addingExtra {
                AddTaskField(date: board.date, placeholder: "Add an extra task…", autoFocus: true).surfaceRow()
            } else {
                Button {
                    withAnimation { addingExtra = true }
                } label: {
                    Label("Add an Extra Task", systemImage: "plus")
                }
                .foregroundStyle(Palette.accent)
                .surfaceRow()
            }
        } footer: {
            if !board.editable && addingExtra {
                Text("Extras are added after the deadline, so they don't count toward your streak.")
            }
        }
    }
}

private struct ProgressHeader: View {
    let me: PersonOverview

    var body: some View {
        let tasks = me.today.tasks
        HStack(spacing: 14) {
            ProgressRing(progress: tasks.isEmpty ? 0 : Double(tasks.doneCount) / Double(tasks.count), who: .me, lineWidth: 5) {
                HStack(spacing: 0) {
                    Text("\(tasks.doneCount)").font(.brand(15, .extraBold, relativeTo: .subheadline))
                    Text("/\(tasks.count)").font(.brand(13, .bold, relativeTo: .caption)).foregroundStyle(.secondary)
                }
                .monospacedDigit()
                .contentTransition(.numericText())
            }
            .frame(width: 56, height: 56)
            .accessibilityLabel("You: \(tasks.doneCount) of \(tasks.count) done")
            VStack(alignment: .leading, spacing: 2) {
                Text("Your tasks").font(.brandTitle3)
                Text(coachLine).font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 6)
    }

    private var coachLine: String {
        let planned = me.today.tasks.planned
        let left = planned.filter { !$0.isDone }.count
        let streak = me.streak
        if planned.isEmpty { return "Nothing planned — extras don't count toward your streak." }
        if left == 0 {
            let count = streak.todayComplete ? streak.current : streak.current + 1
            return count > 1 ? "Perfect day! You're on a \(count)-day streak 🔥" : "Perfect day! Your streak has begun 🔥"
        }
        if streak.atRisk { return "\(left) to go to keep your \(streak.current)-day streak alive." }
        return "\(left) to go — finish them all to start a streak."
    }
}

private struct BuddyTasksSection: View {
    let buddy: PersonOverview

    var body: some View {
        let name = buddy.user.name
        let tasks = buddy.today.tasks
        Section {
            if tasks.isEmpty {
                EmptyBox(systemImage: "moon.zzz", title: "Nothing here today", message: "\(name) has nothing planned. Maybe help them plan tomorrow?")
                    .padding(.vertical, 4)
                    .surfaceRow()
            }
            ForEach(tasks) { task in
                BuddyTaskRow(task: task, buddyName: name)
            }
        } header: {
            Text("\(name)'s tasks")
        } footer: {
            if !tasks.isEmpty {
                Text("\(tasks.doneCount) of \(tasks.count) done · cheer them on as they go")
            }
        }
    }
}

/// Evening nudge to plan tomorrow while it's still possible.
private struct PlanReminder: View {
    @Environment(AppModel.self) private var model
    let tomorrow: DayBoard
    let now: Date

    var body: some View {
        let left = tomorrow.lockAt - now.ms
        if tomorrow.editable && tomorrow.tasks.isEmpty && left > 0 && left <= 5 * 3_600_000 {
            Section {
                Banner(
                    systemImage: "calendar.badge.clock",
                    title: "Tomorrow isn't planned yet — locks in \(Format.countdown(left))",
                    message: "Add your tasks before 10 PM so your buddy knows what you're up to.",
                    tint: left < 3_600_000 ? .red : .orange
                ) {
                    Button("Plan") { model.tab = .plan }
                        .buttonStyle(.glassProminent)
                        .tint(left < 3_600_000 ? .red : .orange)
                }
            }
            .bareRow()
        }
    }
}

/// Until the address is confirmed, a reminder at the top of Today. The live stream drops it once the link is opened.
struct VerifyEmailBanner: View {
    @Environment(AppModel.self) private var model
    let email: String
    @State private var sending = false

    var body: some View {
        Banner(systemImage: "envelope.badge", title: "Confirm your email", message: "We sent a link to \(email).") {
            Button {
                sending = true
                Task {
                    await model.resendVerification()
                    sending = false
                }
            } label: {
                if sending { ProgressView() } else { Text("Resend") }
            }
            .buttonStyle(.glass)
            .disabled(sending)
        }
    }
}

/// Placeholder rows while the first overview loads.
struct LoadingList: View {
    var body: some View {
        List {
            Section {
                ForEach(0..<4, id: \.self) { _ in
                    HStack(spacing: 12) {
                        Circle().fill(Color(.tertiarySystemFill)).frame(width: 26, height: 26)
                        RoundedRectangle(cornerRadius: 6).fill(Color(.tertiarySystemFill)).frame(height: 14)
                    }
                    .padding(.vertical, 6)
                    .surfaceRow()
                }
            }
        }
        .redacted(reason: .placeholder)
    }
}
