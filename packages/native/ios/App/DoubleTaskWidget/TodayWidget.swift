import SwiftUI
import WidgetKit

/// Today's progress for you and your buddy, side by side.
struct TodayWidget: Widget {
    let kind = "TodayWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider(refreshInterval: 15 * 60)) { entry in
            TodayWidgetView(entry: entry)
                .containerBackground(Palette.background, for: .widget)
                .widgetURL(URL(string: "doubletask://"))
        }
        .configurationDisplayName("Today")
        .description("You and your buddy's progress today.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DoubleTaskEntry

    var body: some View {
        switch entry.state {
        case let .loaded(data, stale):
            VStack(alignment: .leading, spacing: family == .systemSmall ? 8 : 10) {
                HStack(spacing: 4) {
                    Text("Today").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    if stale { StaleBadge() }
                    Spacer(minLength: 0)
                    if data.buddy != nil {
                        Text("Together").font(.caption).foregroundStyle(.secondary)
                        StreakLabel(count: data.duoStreak)
                    }
                }
                if family == .systemSmall {
                    HStack(alignment: .top, spacing: 10) {
                        RingBadge(person: data.me, who: .me)
                        RingBadge(person: data.buddy, who: .buddy)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    HStack(alignment: .top, spacing: 12) {
                        PersonSummary(person: data.me, who: .me)
                        Divider()
                        PersonSummary(person: data.buddy, who: .buddy)
                    }
                    .frame(maxHeight: .infinity)
                }
            }
        default:
            MessageView(state: entry.state)
        }
    }
}

struct ProgressRing: View {
    let progress: Double
    let who: Who
    var lineWidth: CGFloat = 6

    var body: some View {
        ZStack {
            Circle().stroke(Palette.heat(who, level: 0), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: progress)
                .stroke(Palette.color(who), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .padding(lineWidth / 2)
    }
}

/// Small widget: a ring with the count inside and the name below.
private struct RingBadge: View {
    let person: WidgetData.Person?
    let who: Who

    var body: some View {
        VStack(spacing: 6) {
            ZStack {
                ProgressRing(progress: person?.progress ?? 0, who: who)
                center.font(.system(.subheadline, design: .rounded).weight(.bold)).monospacedDigit()
            }
            // Shrinks to fit on the smallest widget sizes.
            .aspectRatio(1, contentMode: .fit)
            .frame(maxWidth: 58)
            Text(person?.firstName ?? "Buddy")
                .font(.caption2.weight(.medium))
                .lineLimit(1)
                .foregroundStyle(person == nil ? .secondary : .primary)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    @ViewBuilder private var center: some View {
        if let person, person.isPerfect {
            Image(systemName: "checkmark").foregroundStyle(Palette.color(who))
        } else if let person, person.planned > 0 {
            Text("\(person.done)/\(person.planned)")
        } else {
            Text("–").foregroundStyle(.secondary)
        }
    }

    private var accessibilityText: String {
        guard let person else { return "No buddy yet" }
        return "\(person.firstName): \(person.done) of \(person.planned) done"
    }
}

/// Medium widget: ring, name, count, and what they're doing right now.
private struct PersonSummary: View {
    let person: WidgetData.Person?
    let who: Who

    var body: some View {
        if let person {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 8) {
                    ZStack {
                        ProgressRing(progress: person.progress, who: who, lineWidth: 5)
                        if person.isPerfect {
                            Image(systemName: "checkmark").font(.caption.weight(.bold)).foregroundStyle(Palette.color(who))
                        }
                    }
                    .frame(width: 40, height: 40)
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: 4) {
                            Text(person.firstName).font(.subheadline.weight(.semibold)).lineLimit(1)
                            Spacer(minLength: 0)
                            StreakLabel(count: person.streak)
                        }
                        Text(person.planned > 0 ? "\(person.done) of \(person.planned) done" : "Nothing planned")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .monospacedDigit()
                    }
                }
                status(for: person)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Image(systemName: "person.badge.plus").font(.title3).foregroundStyle(Palette.color(who))
                Text("No buddy yet").font(.subheadline.weight(.semibold))
                Text("Invite one in the app.").font(.caption).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder private func status(for person: WidgetData.Person) -> some View {
        if let doing = person.doing {
            Label(doing, systemImage: "play.fill")
                .font(.caption.weight(.medium))
                .foregroundStyle(Palette.color(who))
                .lineLimit(2)
        } else if person.isPerfect {
            Label("All done today", systemImage: "sparkles").font(.caption).foregroundStyle(.secondary)
        }
    }
}

#Preview(as: .systemSmall) {
    TodayWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
}

#Preview(as: .systemMedium) {
    TodayWidget()
} timeline: {
    DoubleTaskEntry(date: .now, state: .loaded(.preview, stale: false))
    DoubleTaskEntry(date: .now, state: .signedOut)
}
