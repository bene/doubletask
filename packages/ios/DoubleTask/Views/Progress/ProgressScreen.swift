import SwiftUI

/// Streaks side by side, and a year of days for each of you. Tap a day to see what was on it.
struct ProgressScreen: View {
    @Environment(AppModel.self) private var model
    @State private var selected: SelectedDay?

    var body: some View {
        NavigationStack {
            ScrollView {
                if let overview = model.overview {
                    VStack(spacing: 16) {
                        StreakTiles(overview: overview)
                        HistoryCard(who: .me, selected: $selected)
                        if overview.buddy != nil {
                            HistoryCard(who: .buddy, selected: $selected)
                        }
                    }
                    .padding(.horizontal)
                    .padding(.bottom, 24)
                    .frame(maxWidth: 760)
                    .frame(maxWidth: .infinity)
                }
            }
            .appBackground()
            .navigationTitle("Progress")
            .navigationSubtitle("Streaks & history")
            .refreshable {
                await model.refreshAll()
                await model.loadHistory(.me)
                await model.loadHistory(.buddy)
            }
            .toolbar { ActivityToolbarItem() }
            .sheet(item: $selected) { day in
                DayDetailSheet(day: day)
            }
        }
    }
}

struct SelectedDay: Identifiable, Hashable {
    let who: Who
    let date: String
    let name: String
    var id: String { "\(who.rawValue)-\(date)" }
}

// MARK: - Streak tiles

private struct StreakTiles: View {
    let overview: Overview

    var body: some View {
        let me = overview.me
        VStack(spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                StatTile(
                    who: .me, label: "Your streak", value: me.streak.current,
                    footnote: footnote(me.streak, whose: "Your")
                )
                if let buddy = overview.buddy {
                    StatTile(
                        who: .buddy, label: "\(buddy.user.name)'s streak", value: buddy.streak.current,
                        footnote: footnote(buddy.streak, whose: "Their")
                    )
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            DuoTile(count: overview.duoStreak, paired: overview.buddy != nil)
        }
    }

    private func footnote(_ streak: StreakInfo, whose: String) -> String {
        if streak.todayComplete { return "Today's done ✓" }
        if streak.atRisk { return "Finish today to make it \(streak.current + 1)" }
        return "\(whose) best: \(Format.plural(streak.longest, "day"))"
    }
}

private struct StatTile: View {
    let who: Who
    let label: String
    let value: Int
    let footnote: String

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "flame.fill")
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(Palette.color(who))
                    .frame(width: 28, height: 28)
                    .background(Palette.soft(who), in: Circle())
                Text(label)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                    .minimumScaleFactor(0.9)
            }
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text("\(value)")
                    .font(.brand(40, .extraBold, relativeTo: .largeTitle))
                    .contentTransition(.numericText(value: Double(value)))
                Text(value == 1 ? "day" : "days")
                    .font(.headline)
                    .foregroundStyle(.secondary)
            }
            .monospacedDigit()
            Text(footnote)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .lineLimit(2, reservesSpace: true)
        }
        .frame(maxHeight: .infinity, alignment: .top)
        .card(tint: Palette.color(who))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label): \(Format.plural(value, "day")). \(footnote)")
    }
}

/// The days you both finished everything.
private struct DuoTile: View {
    let count: Int
    let paired: Bool

    var body: some View {
        HStack(spacing: 14) {
            ZStack {
                Circle().fill(Palette.flame.opacity(0.16))
                Image(systemName: count > 0 ? "trophy.fill" : "person.2.fill")
                    .font(.title3)
                    .foregroundStyle(Palette.flame)
                    .symbolEffect(.bounce, value: count)
            }
            .frame(width: 48, height: 48)
            VStack(alignment: .leading, spacing: 2) {
                Text("Duo streak").font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
                Text(count > 0 ? "Days you both nailed it" : paired ? "Both finish everything on the same day to start one" : "Pair with a buddy to start one")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Spacer(minLength: 8)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text("\(count)")
                    .font(.brand(34, .extraBold, relativeTo: .largeTitle))
                    .contentTransition(.numericText(value: Double(count)))
                Text(count == 1 ? "day" : "days").font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
            }
            .monospacedDigit()
        }
        .card(tint: Palette.flame)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Duo streak: \(Format.plural(count, "day"))")
    }
}

// MARK: - History

private struct HistoryCard: View {
    @Environment(AppModel.self) private var model
    let who: Who
    @Binding var selected: SelectedDay?
    @State private var showsList = false

    var body: some View {
        Group {
            if let history = model.histories[who] {
                let name = history.user.name
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 12) {
                        Avatar(name: name, who: who, size: 36)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(who == .me ? "Your year" : "\(name)'s year").font(.brandHeadline)
                            Text("\(Format.plural(history.perfectDays, "perfect day")) · \(Format.plural(history.totalDone, "task")) done · best streak \(history.streak.longest)")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }
                    }
                    Heatmap(days: history.days, today: history.today, who: who, selected: selected?.who == who ? selected?.date : nil) { date in
                        Haptics.tap()
                        selected = SelectedDay(who: who, date: date, name: name)
                    }
                    HeatmapLegend(who: who)
                    Divider()
                    DisclosureGroup(isExpanded: $showsList.animation()) {
                        RecentDays(history: history, who: who) { date in
                            selected = SelectedDay(who: who, date: date, name: name)
                        }
                        .padding(.top, 6)
                    } label: {
                        Text("Last 14 days").font(.subheadline.weight(.semibold))
                    }
                    .tint(.secondary)
                }
            } else {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 12) {
                        Circle().fill(Color(.tertiarySystemFill)).frame(width: 36, height: 36)
                        RoundedRectangle(cornerRadius: 6).fill(Color(.tertiarySystemFill)).frame(width: 140, height: 14)
                    }
                    RoundedRectangle(cornerRadius: 12).fill(Color(.tertiarySystemFill)).frame(height: 150)
                }
                .task { await model.loadHistory(who) }
            }
        }
        .card()
    }
}

/// A GitHub-style calendar: one column per week (Monday first), today in the last column. Shows as many weeks as
/// fit the width, between two months and a year, with cells sized to fill it.
private struct Heatmap: View {
    let days: [DayStat]
    let today: String
    let who: Who
    var selected: String?
    let onSelect: (String) -> Void

    @State private var width: CGFloat = 0
    @ScaledMetric(relativeTo: .caption) private var targetCell: CGFloat = 16
    private let gap: CGFloat = 4
    private let labelWidth: CGFloat = 28

    var body: some View {
        let available = max(0, width - labelWidth - 6)
        let weeks = max(9, min(53, Int((available + gap) / (targetCell + gap))))
        let cell = max(6, (available - CGFloat(weeks - 1) * gap) / CGFloat(weeks))
        let byDate = Dictionary(days.map { ($0.date, $0) }, uniquingKeysWith: { first, _ in first })
        let start = DayKey.adding(-DayKey.weekdayFromMonday(today) - (weeks - 1) * 7, to: today)
        let columns = (0..<weeks).map { w in (0..<7).map { DayKey.adding(w * 7 + $0, to: start) } }

        HStack(alignment: .top, spacing: 6) {
            VStack(alignment: .leading, spacing: gap) {
                Color.clear.frame(height: 14)
                ForEach(0..<7, id: \.self) { row in
                    Text(row % 2 == 0 && row < 6 ? RepeatCopy.weekdayNames[(row + 1) % 7].prefix(3) : "")
                        .font(.system(size: 9, weight: .medium))
                        .foregroundStyle(.secondary)
                        .frame(height: cell)
                }
            }
            .frame(width: labelWidth, alignment: .leading)
            .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: gap) {
                ZStack(alignment: .topLeading) {
                    ForEach(monthLabels(columns), id: \.col) { label in
                        Text(label.text)
                            .font(.system(size: 9, weight: .medium))
                            .foregroundStyle(.secondary)
                            .fixedSize()
                            .offset(x: CGFloat(label.col) * (cell + gap))
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 14, maxHeight: 14, alignment: .topLeading)
                .accessibilityHidden(true)

                HStack(spacing: gap) {
                    ForEach(columns, id: \.first) { column in
                        VStack(spacing: gap) {
                            ForEach(column, id: \.self) { date in
                                cellView(date, stat: byDate[date], size: cell)
                            }
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        .opacity(width > 0 ? 1 : 0)
    }

    @ViewBuilder private func cellView(_ date: String, stat: DayStat?, size: CGFloat) -> some View {
        let future = date > today
        let shape = RoundedRectangle(cornerRadius: size * 0.24, style: .continuous)
        shape
            .fill(Palette.heat(who, level: Palette.level(planned: stat?.planned ?? 0, done: stat?.done ?? 0)))
            .frame(width: size, height: size)
            .overlay {
                if date == selected {
                    shape.strokeBorder(Color.primary, lineWidth: 2)
                } else if date == today {
                    shape.strokeBorder(Color.primary.opacity(0.55), lineWidth: 1.5)
                }
            }
            .opacity(future ? 0 : 1)
            .contentShape(Rectangle().inset(by: -gap / 2))
            .onTapGesture { if !future { onSelect(date) } }
            .accessibilityElement()
            .accessibilityLabel(describe(date, stat))
            .accessibilityAddTraits(.isButton)
            .accessibilityHidden(future)
    }

    private func describe(_ date: String, _ stat: DayStat?) -> String {
        let label = Format.fullDate(date)
        guard let stat, stat.planned > 0 else { return "\(label): nothing planned" }
        if stat.done >= stat.planned { return "\(label): all \(stat.planned) done" }
        return "\(label): \(stat.done) of \(stat.planned) done"
    }

    /// A label over each column where a month starts, and over the first column if there's room.
    private func monthLabels(_ columns: [[String]]) -> [(col: Int, text: String)] {
        var labels: [(col: Int, text: String)] = []
        for (i, column) in columns.enumerated() {
            if let first = column.first(where: { $0.hasSuffix("-01") }) { labels.append((i, Format.month(first))) }
        }
        if labels.first.map({ $0.col >= 3 }) ?? true, let first = columns.first?.first {
            labels.insert((0, Format.month(first)), at: 0)
        }
        return labels
    }
}

private struct HeatmapLegend: View {
    let who: Who

    var body: some View {
        HStack(spacing: 14) {
            HStack(spacing: 5) {
                swatch(0)
                Text("No plan")
            }
            Spacer(minLength: 0)
            HStack(spacing: 3) {
                Text("Less").padding(.trailing, 2)
                ForEach(1...4, id: \.self) { swatch($0) }
                Text("All done").padding(.leading, 2)
            }
        }
        .font(.caption2)
        .foregroundStyle(.secondary)
        .accessibilityHidden(true)
    }

    private func swatch(_ level: Int) -> some View {
        RoundedRectangle(cornerRadius: 3, style: .continuous)
            .fill(Palette.heat(who, level: level))
            .frame(width: 11, height: 11)
    }
}

private struct RecentDays: View {
    let history: History
    let who: Who
    let onSelect: (String) -> Void

    var body: some View {
        let byDate = Dictionary(history.days.map { ($0.date, $0) }, uniquingKeysWith: { first, _ in first })
        VStack(spacing: 0) {
            ForEach(0..<14, id: \.self) { i in
                let date = DayKey.adding(-i, to: history.today)
                let stat = byDate[date]
                Button {
                    onSelect(date)
                } label: {
                    HStack(spacing: 10) {
                        Text(i == 0 ? "Today" : i == 1 ? "Yesterday" : Format.shortDate(date))
                            .frame(maxWidth: .infinity, alignment: .leading)
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(Palette.heat(who, level: Palette.level(planned: stat?.planned ?? 0, done: stat?.done ?? 0)))
                            .frame(width: 10, height: 10)
                        Text((stat?.planned ?? 0) > 0 ? "\(stat!.done) / \(stat!.planned)" : "—")
                            .monospacedDigit()
                            .frame(width: 52, alignment: .leading)
                        result(date, stat)
                            .frame(width: 92, alignment: .trailing)
                    }
                    .font(.subheadline)
                    .padding(.vertical, 9)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                if i < 13 { Divider() }
            }
        }
    }

    @ViewBuilder private func result(_ date: String, _ stat: DayStat?) -> some View {
        if stat?.isPerfect == true {
            Label("Perfect", systemImage: "checkmark")
                .labelStyle(TightLabelStyle())
                .fontWeight(.semibold)
                .foregroundStyle(Palette.color(who))
        } else if date == history.today {
            Text("In progress").foregroundStyle(.secondary)
        } else if (stat?.planned ?? 0) > 0 {
            Text("Missed").foregroundStyle(.secondary)
        } else {
            Text("No plan").foregroundStyle(.tertiary)
        }
    }
}

// MARK: - Day detail

private struct DayDetailSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let day: SelectedDay

    @State private var board: DayBoard?
    @State private var failed: String?

    var body: some View {
        NavigationStack {
            Group {
                if let board {
                    if board.tasks.isEmpty {
                        ContentUnavailableView("Nothing planned", systemImage: "calendar", description: Text("Nothing was planned this day."))
                    } else {
                        List {
                            Section {
                                ForEach(board.tasks) { task in
                                    BuddyTaskRow(task: task, buddyName: day.name, who: day.who, interactive: false)
                                }
                            } footer: {
                                if board.tasks.isPerfect { Text("A perfect day 🔥") }
                            }
                        }
                        .appBackground()
                    }
                } else if let failed {
                    ContentUnavailableView {
                        Label("Couldn't load this day", systemImage: "wifi.exclamationmark")
                    } description: {
                        Text(failed)
                    } actions: {
                        Button("Try Again") { Task { await load() } }
                            .buttonStyle(.glass)
                    }
                } else {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .navigationTitle(Format.longDate(day.date))
            .navigationSubtitle(subtitle)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Palette.background)
        .task(id: model.daysVersion) { await load() }
    }

    private var subtitle: String {
        let whose = day.who == .me ? "Your day" : "\(day.name)'s day"
        guard let board, !board.tasks.isEmpty else { return whose }
        return "\(whose) · \(board.tasks.doneCount) of \(board.tasks.count) done"
    }

    private func load() async {
        failed = nil
        do {
            board = try await model.loadDay(day.who, date: day.date)
        } catch {
            if board == nil { failed = error.localizedDescription }
        }
    }
}
