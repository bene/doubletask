import SwiftUI
import WidgetKit

/// What's still due today, with your buddy's progress alongside.
struct TodayWidget: Widget {
    let kind = "TodayWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider(refreshInterval: 15 * 60)) { entry in
            TodayWidgetView(entry: entry)
                .containerBackground(Palette.surface, for: .widget)
                .widgetURL(URL(string: "doubletask://today?view=me"))
        }
        .configurationDisplayName("Today")
        .description("Your tasks still due today, and how your buddy is doing.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DoubleTaskEntry

    var body: some View {
        switch entry.state {
        case let .loaded(data, stale):
            TodayLayout(data: data, stale: stale, family: family)
        default:
            MessageView(state: entry.state)
        }
    }
}

/// The loaded widget, given its family rather than reading it from the environment.
struct TodayLayout: View {
    let data: WidgetData
    let stale: Bool
    let family: WidgetFamily

    var body: some View {
        switch family {
        case .systemSmall:
            VStack(alignment: .leading, spacing: 8) {
                TodayHeader(me: data.me, stale: stale, showsStreak: false)
                DueList(person: data.me, size: .small)
            }
        case .systemLarge:
            VStack(alignment: .leading, spacing: 10) {
                TodayHeader(me: data.me, stale: stale, showsStreak: true)
                DueList(person: data.me, size: .large)
                Divider()
                BuddyStrip(buddy: data.buddy, duoStreak: data.duoStreak)
            }
        default:
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    TodayHeader(me: data.me, stale: stale, showsStreak: true)
                    DueList(person: data.me, size: .medium)
                }
                Divider()
                BuddyColumn(buddy: data.buddy, duoStreak: data.duoStreak)
                    .frame(width: 92)
            }
        }
    }
}

// MARK: - Header

/// "Today", my streak, and my planned tasks done so far.
private struct TodayHeader: View {
    let me: WidgetData.Person
    let stale: Bool
    let showsStreak: Bool

    var body: some View {
        HStack(spacing: 6) {
            Text("Today")
                .font(.brand(16, .extraBold, relativeTo: .headline))
                .foregroundStyle(Palette.accent)
                .fixedSize()
            if stale { StaleBadge() }
            if showsStreak { StreakLabel(count: me.streak).fixedSize() }
            Spacer(minLength: 4)
            if me.planned > 0 {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 6) {
                        Text("\(me.done)/\(me.planned)")
                            .font(.brand(13, .bold, relativeTo: .caption))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                            .fixedSize()
                        ring
                    }
                    ring
                }
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(me.planned > 0 ? "Today: \(me.done) of \(me.planned) planned tasks done" : "Today")
    }

    private var ring: some View {
        ProgressRing(progress: me.progress, who: .me, lineWidth: 3) {
            if me.isPerfect {
                Image(systemName: "checkmark").font(.system(size: 7, weight: .black)).foregroundStyle(Palette.accent)
            }
        }
        .frame(width: 18, height: 18)
    }
}

// MARK: - Due tasks

/// My unfinished tasks, as many as fit, with a count of the rest.
private struct DueList: View {
    enum Size { case small, medium, large }

    let person: WidgetData.Person
    let size: Size

    var body: some View {
        Group {
            if person.due.isEmpty {
                NothingDue(person: person, size: size)
            } else {
                // The longest list that fits: this follows the widget's size and the reader's text size.
                ViewThatFits(in: .vertical) {
                    ForEach(Array((1...min(person.due.count, 12)).reversed()), id: \.self) { shown in
                        rows(shown)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func rows(_ shown: Int) -> some View {
        VStack(alignment: .leading, spacing: size == .large ? 9 : 6) {
            ForEach(person.due.prefix(shown)) { task in
                DueRow(task: task, today: person.today, size: size)
            }
            if shown < person.due.count {
                Text("+\(person.due.count - shown) more")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
                    .padding(.leading, size.circle + size.gap)
            }
        }
    }
}

private extension DueList.Size {
    var circle: CGFloat { self == .large ? 18 : 15 }
    var gap: CGFloat { self == .large ? 10 : 7 }
}

private struct DueRow: View {
    let task: WidgetData.DueTask
    let today: String
    let size: DueList.Size

    var body: some View {
        HStack(spacing: size.gap) {
            DueCircle(doing: task.isDoing)
                .frame(width: size.circle, height: size.circle)
            Text(task.title)
                .font(size == .large ? .subheadline.weight(.medium) : .footnote.weight(.medium))
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            tag
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    /// On the large widget, what the app shows under the title; elsewhere only the carried-over arrow.
    @ViewBuilder private var tag: some View {
        if size == .large {
            if task.isDoing {
                Text("In progress").font(.caption.weight(.medium)).foregroundStyle(Palette.accent)
            } else if task.late {
                Text("Extra").font(.caption.weight(.medium)).foregroundStyle(.orange)
            } else if let from = task.carriedFrom {
                Label("From \(WidgetFormat.dayFrom(from, from: today))", systemImage: "arrow.turn.down.right")
                    .labelStyle(WidgetTightLabelStyle())
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        } else if task.carriedFrom != nil, !task.isDoing {
            Image(systemName: "arrow.turn.down.right")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
    }

    private var accessibilityText: String {
        var parts = [task.title]
        if task.isDoing { parts.append("in progress") }
        if task.late { parts.append("extra") }
        if let from = task.carriedFrom { parts.append("carried over from \(WidgetFormat.dayFrom(from, from: today))") }
        return parts.joined(separator: ", ")
    }
}

/// The app's round checkbox, empty or in progress.
private struct DueCircle: View {
    let doing: Bool

    var body: some View {
        ZStack {
            if doing {
                Circle().fill(Palette.soft(.me))
                Circle().strokeBorder(Palette.accent, lineWidth: 1.5)
                Circle().fill(Palette.accent).scaleEffect(0.42)
            } else {
                Circle().strokeBorder(Color(.tertiaryLabel), lineWidth: 1.5)
            }
        }
    }
}

/// Instead of the list: everything's done, or nothing was planned.
private struct NothingDue: View {
    let person: WidgetData.Person
    let size: DueList.Size

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: symbol)
                .font(size == .small ? .title2 : .title)
                .foregroundStyle(person.isPerfect ? Palette.accent : .secondary)
                .padding(.bottom, 2)
            Text(title)
                .font(.brand(15, .bold, relativeTo: .subheadline))
            Text(message)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(3)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    // With an empty list, a plan is either finished or missing, unless the data predates `due` (an older
    // server, or a snapshot cached before this version): then only the count is known.

    private var symbol: String {
        if person.isPerfect { return "checkmark.circle.fill" }
        return person.planned == 0 ? "calendar.badge.plus" : "checklist"
    }

    private var title: String {
        if person.isPerfect { return "All done today" }
        return person.planned == 0 ? "No plan for today" : "\(person.planned - person.done) left today"
    }

    private var message: String {
        if person.isPerfect { return "Nothing left to do. Nice work!" }
        return person.planned == 0 ? "Plan tomorrow in the app before 10 PM." : "Open the app to see them."
    }
}

// MARK: - Buddy

/// Medium widget: my buddy's progress, down the side.
private struct BuddyColumn: View {
    let buddy: WidgetData.Person?
    let duoStreak: Int

    var body: some View {
        if let buddy {
            Link(destination: URL(string: "doubletask://buddy")!) {
                VStack(alignment: .leading, spacing: 6) {
                    BuddyRing(buddy: buddy, size: 34)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(buddy.name).font(.brand(14, .bold, relativeTo: .subheadline)).lineLimit(1)
                        BuddyStatus(buddy: buddy, lineLimit: 2)
                    }
                    Spacer(minLength: 0)
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 4) {
                            Text("Together").font(.caption2).foregroundStyle(.secondary)
                            StreakLabel(count: duoStreak)
                        }
                        StreakLabel(count: duoStreak)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                // Links take the tint, which `.primary` would follow.
                .foregroundStyle(Color.primary)
            }
            .accessibilityElement(children: .combine)
        } else {
            NoBuddy()
        }
    }
}

/// Large widget: my buddy's progress, along the bottom.
private struct BuddyStrip: View {
    let buddy: WidgetData.Person?
    let duoStreak: Int

    var body: some View {
        if let buddy {
            Link(destination: URL(string: "doubletask://buddy")!) {
                HStack(spacing: 10) {
                    BuddyRing(buddy: buddy, size: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Text(buddy.name).font(.brand(15, .bold, relativeTo: .subheadline)).lineLimit(1)
                            StreakLabel(count: buddy.streak)
                        }
                        BuddyStatus(buddy: buddy, lineLimit: 1)
                    }
                    Spacer(minLength: 4)
                    VStack(alignment: .trailing, spacing: 2) {
                        Text("Together").font(.caption2).foregroundStyle(.secondary)
                        StreakLabel(count: duoStreak)
                    }
                }
                // Links take the tint, which `.primary` would follow.
                .foregroundStyle(Color.primary)
            }
            .accessibilityElement(children: .combine)
        } else {
            HStack(spacing: 8) {
                Image(systemName: "person.badge.plus").font(.title3).foregroundStyle(Palette.buddy)
                VStack(alignment: .leading, spacing: 1) {
                    Text("No buddy yet").font(.subheadline.weight(.semibold))
                    Text("Invite one in the app to keep each other going.").font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }
}

/// Their ring, with their count or a check inside.
private struct BuddyRing: View {
    let buddy: WidgetData.Person
    let size: CGFloat

    var body: some View {
        ProgressRing(progress: buddy.progress, who: .buddy, lineWidth: 4) {
            Group {
                if buddy.isPerfect {
                    Image(systemName: "checkmark").font(.caption.weight(.heavy)).foregroundStyle(Palette.buddy)
                } else if buddy.planned > 0 {
                    Text("\(buddy.done)/\(buddy.planned)").font(.brand(10, .extraBold, relativeTo: .caption2)).monospacedDigit()
                } else {
                    Text("–").font(.caption).foregroundStyle(.secondary)
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.large)
        }
        .frame(width: size, height: size)
    }
}

private struct NoBuddy: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: "person.badge.plus").font(.title3).foregroundStyle(Palette.buddy)
            Text("No buddy yet").font(.caption.weight(.semibold))
            Text("Invite one in the app.").font(.caption2).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

/// What they're working on, or else how their day is going.
private struct BuddyStatus: View {
    let buddy: WidgetData.Person
    let lineLimit: Int

    var body: some View {
        if let doing = buddy.doing {
            Label(doing, systemImage: "play.fill")
                .labelStyle(WidgetTightLabelStyle())
                .font(.caption.weight(.medium))
                .foregroundStyle(Palette.buddy)
                .lineLimit(lineLimit)
        } else {
            Text(text).font(.caption).foregroundStyle(.secondary).monospacedDigit().lineLimit(lineLimit)
        }
    }

    private var text: String {
        if buddy.isPerfect { return "All done today" }
        return buddy.planned > 0 ? "\(buddy.done) of \(buddy.planned) done" : "Nothing planned"
    }
}

// MARK: - Formatting

private struct WidgetTightLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            configuration.icon.imageScale(.small)
            configuration.title
        }
    }
}

private enum WidgetFormat {
    private static let weekday: DateFormatter = {
        let f = DateFormatter()
        f.timeZone = TimeZone(identifier: "UTC")
        f.setLocalizedDateFormatFromTemplate("EEE")
        return f
    }()

    private static let monthDay: DateFormatter = {
        let f = DateFormatter()
        f.timeZone = TimeZone(identifier: "UTC")
        f.setLocalizedDateFormatFromTemplate("MMMd")
        return f
    }()

    /// Another day, seen from `from`: "yesterday", "Mon", "Nov 28". Same as `Format.dayFrom` in the app.
    static func dayFrom(_ day: String, from: String) -> String {
        let days = DayKey.diff(from, day)
        if days == 1 { return "yesterday" }
        if abs(days) < 7 { return weekday.string(from: DayKey.date(day)) }
        return monthDay.string(from: DayKey.date(day))
    }
}

// MARK: - Previews

#Preview(as: .systemSmall) {
    TodayWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
    DoubleTaskEntry(date: .now, state: .loaded(.previewAllDone, stale: false))
}

#Preview(as: .systemMedium) {
    TodayWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
    DoubleTaskEntry(date: .now, state: .loaded(.previewAllDone, stale: true))
    DoubleTaskEntry(date: .now, state: .signedOut)
}

#Preview(as: .systemLarge) {
    TodayWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
    DoubleTaskEntry(date: .now, state: .loaded(.previewAllDone, stale: false))
}
