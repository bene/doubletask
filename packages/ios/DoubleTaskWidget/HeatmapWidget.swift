import SwiftUI
import WidgetKit

/// Both calendar heatmaps, like the Progress tab.
struct HeatmapWidget: Widget {
    let kind = "HeatmapWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider(refreshInterval: 30 * 60)) { entry in
            HeatmapWidgetView(entry: entry)
                .containerBackground(Palette.surface, for: .widget)
                .widgetURL(URL(string: "doubletask://progress"))
        }
        .configurationDisplayName("Heatmaps")
        .description("Your and your buddy's streak calendars.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct HeatmapWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DoubleTaskEntry

    var body: some View {
        switch entry.state {
        case let .loaded(data, stale):
            switch family {
            case .systemSmall:
                VStack(spacing: 8) {
                    CompactPersonHeatmap(person: data.me, who: .me, stale: stale)
                    CompactPersonHeatmap(person: data.buddy, who: .buddy)
                }
            case .systemLarge:
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 4) {
                        Text("Streaks").font(.brand(13, .bold, relativeTo: .caption)).foregroundStyle(.secondary)
                        if stale { StaleBadge() }
                        Spacer(minLength: 0)
                        if data.buddy != nil {
                            Text("Together").font(.caption).foregroundStyle(.secondary)
                            StreakLabel(count: data.duoStreak)
                        }
                    }
                    PersonHeatmap(person: data.me, who: .me, maxCell: 14)
                    PersonHeatmap(person: data.buddy, who: .buddy, maxCell: 14)
                    Legend()
                }
            default:
                HStack(spacing: 14) {
                    PersonHeatmap(person: data.me, who: .me, maxCell: 11, stale: stale)
                    PersonHeatmap(person: data.buddy, who: .buddy, maxCell: 11)
                }
            }
        default:
            MessageView(state: entry.state)
        }
    }
}

private struct PersonHeatmap: View {
    let person: WidgetData.Person?
    let who: Who
    let maxCell: CGFloat
    var stale = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Circle().fill(Palette.color(who)).frame(width: 7, height: 7)
                Text(person?.name ?? "Buddy").font(.caption.weight(.semibold)).lineLimit(1)
                if stale { StaleBadge() }
                Spacer(minLength: 0)
                if let person { StreakLabel(count: person.streak) }
            }
            if let person {
                HeatmapGrid(days: person.days, today: person.today, who: who, maxCell: maxCell)
            } else {
                Text("Invite a buddy to see their streaks here.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }
}

/// Small widget: the name shrinks to an initial in a side column so the grid gets the full height.
private struct CompactPersonHeatmap: View {
    let person: WidgetData.Person?
    let who: Who
    var stale = false

    var body: some View {
        HStack(alignment: .top, spacing: 6) {
            VStack(spacing: 3) {
                Text(String((person?.name ?? "?").prefix(1)).uppercased())
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.white)
                    .frame(width: 18, height: 18)
                    .background(Palette.color(who), in: Circle())
                if let person {
                    VStack(spacing: 0) {
                        Image(systemName: "flame.fill").foregroundStyle(person.streak > 0 ? Palette.flame : .secondary)
                        Text("\(person.streak)").monospacedDigit()
                    }
                    .font(.caption2.weight(.semibold))
                }
                if stale { StaleBadge() }
            }
            .frame(width: 22)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(person.map { "\($0.name), \($0.streak)-day streak" } ?? "No buddy yet")

            if let person {
                HeatmapGrid(days: person.days, today: person.today, who: who, maxCell: 8)
            } else {
                Text("Invite a buddy")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }
}

/// GitHub-style grid: one column per week (Monday first), today's week on the right.
/// As many weeks as fit the space the widget gives it.
struct HeatmapGrid: View {
    let days: [WidgetData.Day]
    let today: String
    let who: Who
    let maxCell: CGFloat

    var body: some View {
        GeometryReader { geo in
            let gap = maxCell > 12 ? 3.0 : 2.0
            let cell = max(4, min(maxCell, (geo.size.height - 6 * gap) / 7))
            let weeks = max(1, Int((geo.size.width + gap) / (cell + gap)))
            let width = CGFloat(weeks) * (cell + gap) - gap
            let byDate = Dictionary(days.map { ($0.date, $0) }, uniquingKeysWith: { _, last in last })
            let start = DayKey.adding(-DayKey.weekdayFromMonday(today) - (weeks - 1) * 7, to: today)

            Canvas { context, _ in
                for week in 0..<weeks {
                    for weekday in 0..<7 {
                        let date = DayKey.adding(week * 7 + weekday, to: start)
                        if date > today { continue }
                        let rect = CGRect(
                            x: geo.size.width - width + CGFloat(week) * (cell + gap),
                            y: CGFloat(weekday) * (cell + gap),
                            width: cell,
                            height: cell
                        )
                        let shape = Path(roundedRect: rect, cornerRadius: cell * 0.23)
                        let day = byDate[date]
                        let level = Palette.level(planned: day?.planned ?? 0, done: day?.done ?? 0)
                        context.fill(shape, with: .color(Palette.heat(who, level: level)))
                        if date == today {
                            context.stroke(shape.strokedPath(StrokeStyle(lineWidth: 1.5)), with: .color(.primary.opacity(0.6)))
                        }
                    }
                }
            }
        }
        .accessibilityElement()
        .accessibilityLabel(accessibilityText)
    }

    private var accessibilityText: String {
        let perfect = days.filter { Palette.level(planned: $0.planned, done: $0.done) == 4 }.count
        return "\(perfect) perfect days recently"
    }
}

private struct Legend: View {
    var body: some View {
        HStack(spacing: 4) {
            Spacer(minLength: 0)
            swatch(0)
            Text("No plan").padding(.trailing, 8)
            Text("Less")
            ForEach(1..<5) { swatch($0) }
            Text("All done")
        }
        .font(.caption2)
        .foregroundStyle(.secondary)
        .accessibilityHidden(true)
    }

    private func swatch(_ level: Int) -> some View {
        RoundedRectangle(cornerRadius: 2).fill(Palette.heat(.me, level: level)).frame(width: 9, height: 9)
    }
}

#Preview(as: .systemSmall) {
    HeatmapWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
}

#Preview(as: .systemMedium) {
    HeatmapWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
}

#Preview(as: .systemLarge) {
    HeatmapWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: true))
}
