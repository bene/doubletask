import SwiftUI

/// Initials in the person's color, with an optional online dot and a pulse while they're working.
struct Avatar: View {
    let name: String
    let who: Who
    var size: CGFloat = 40
    var online: Bool?
    var working = false

    @State private var pulse = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Text(Format.initials(name))
            .font(.brand(size * 0.38, .extraBold))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(
                Circle().fill(
                    LinearGradient(
                        colors: who == .me ? Palette.logoViolet : Palette.logoCoral,
                        startPoint: .topLeading, endPoint: .bottomTrailing
                    )
                )
            )
            .background {
                if working && !reduceMotion {
                    Circle()
                        .stroke(Palette.color(who).opacity(pulse ? 0 : 0.5), lineWidth: pulse ? size * 0.22 : 2)
                        .scaleEffect(pulse ? 1.35 : 1)
                        .animation(.easeOut(duration: 1.6).repeatForever(autoreverses: false), value: pulse)
                        .onAppear { pulse = true }
                        .onDisappear { pulse = false }
                }
            }
            .overlay(alignment: .bottomTrailing) {
                if let online {
                    Circle()
                        .fill(online ? Color.green : Color(.systemGray3))
                        .frame(width: size * 0.28, height: size * 0.28)
                        .overlay(Circle().stroke(Palette.surface, lineWidth: max(2, size * 0.05)))
                        .accessibilityLabel(online ? "\(name) is online" : "\(name) is offline")
                }
            }
            .accessibilityElement(children: .combine)
    }
}

/// Flame and count; lights up once the streak is alive.
struct StreakBadge: View {
    let streak: StreakInfo
    var name: String?
    var compact = false

    var body: some View {
        let alive = streak.current > 0
        HStack(spacing: 3) {
            Image(systemName: "flame.fill")
                .foregroundStyle(alive ? Palette.flame : .secondary)
                .symbolEffect(.pulse, options: .repeating, isActive: streak.atRisk)
            Text("\(streak.current)")
                .font(.brand(compact ? 13 : 15, .extraBold, relativeTo: .subheadline))
                .monospacedDigit()
                .contentTransition(.numericText())
        }
        .font(compact ? .caption : .subheadline)
        .padding(.horizontal, compact ? 8 : 10)
        .padding(.vertical, compact ? 3 : 5)
        .background(alive ? Palette.flame.opacity(0.15) : Color(.tertiarySystemFill), in: Capsule())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    private var accessibilityText: String {
        let whose = name.map { "\($0)'s" } ?? "Your"
        guard streak.current > 0 else { return "\(name.map { "\($0) has" } ?? "You have") no streak yet" }
        return "\(whose) streak: \(Format.plural(streak.current, "perfect day"))\(streak.atRisk ? ", finish today to keep it going" : "")"
    }
}

/// A raised surface for content that isn't a list row.
struct CardBackground: ViewModifier {
    var padding: CGFloat = 16
    var tint: Color?

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(Palette.surface)
                    .overlay {
                        if let tint {
                            RoundedRectangle(cornerRadius: 24, style: .continuous)
                                .fill(LinearGradient(colors: [tint.opacity(0.16), tint.opacity(0.02)], startPoint: .topLeading, endPoint: .bottomTrailing))
                        }
                    }
                    .shadow(color: .black.opacity(0.05), radius: 12, y: 4)
            }
    }
}

extension View {
    func card(padding: CGFloat = 16, tint: Color? = nil) -> some View {
        modifier(CardBackground(padding: padding, tint: tint))
    }

    /// A row in a branded list: card-colored background.
    func surfaceRow() -> some View {
        listRowBackground(Palette.surface)
    }

    /// A row that draws its own background (cards, banners) inside a list.
    func bareRow() -> some View {
        listRowInsets(EdgeInsets())
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
    }

    /// The tinted app background behind lists and scroll views.
    func appBackground() -> some View {
        scrollContentBackground(.hidden)
            .background(Palette.background.ignoresSafeArea())
    }
}

/// Small rounded label: "Extra", "From Mon".
struct Chip: View {
    let text: String
    var color: Color = .secondary
    var systemImage: String?

    var body: some View {
        HStack(spacing: 3) {
            if let systemImage { Image(systemName: systemImage).imageScale(.small) }
            Text(text)
        }
        .font(.caption2.weight(.semibold))
        .foregroundStyle(color == .secondary ? Color.secondary : color)
        .padding(.horizontal, 7)
        .padding(.vertical, 2)
        .background((color == .secondary ? Color(.tertiarySystemFill) : color.opacity(0.15)), in: Capsule())
    }
}

/// The dashed "nothing here yet" box.
struct EmptyBox<Actions: View>: View {
    let systemImage: String
    let title: String
    let message: String
    var tint: Color = .secondary
    @ViewBuilder var actions: () -> Actions

    var body: some View {
        VStack(spacing: 8) {
            Image(systemName: systemImage)
                .font(.title2)
                .foregroundStyle(tint == .secondary ? Color.secondary : tint)
            Text(title).font(.brandHeadline)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            actions().padding(.top, 4)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 22)
        .padding(.horizontal, 16)
        .background {
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(Color(.separator), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
        }
    }
}

extension EmptyBox where Actions == EmptyView {
    init(systemImage: String, title: String, message: String, tint: Color = .secondary) {
        self.init(systemImage: systemImage, title: title, message: message, tint: tint) { EmptyView() }
    }
}

/// An alert-like banner row: icon, text and an optional button.
struct Banner<Trailing: View>: View {
    let systemImage: String
    let title: String
    var message: String?
    var tint: Color = Palette.accent
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            Image(systemName: systemImage)
                .font(.title3)
                .foregroundStyle(tint)
                .frame(width: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold))
                if let message {
                    Text(message).font(.footnote).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 4)
            trailing()
        }
        .padding(14)
        .background(tint.opacity(0.12), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// Re-renders every `interval` seconds with the current time.
struct Ticking<Content: View>: View {
    var interval: TimeInterval = 1
    @ViewBuilder var content: (Date) -> Content

    var body: some View {
        // A fixed start: a schedule built from `.now` differs on every render, which restarts the timeline in a loop.
        TimelineView(.periodic(from: .distantPast, by: interval)) { context in
            content(context.date)
        }
    }
}

extension Date {
    var ms: Double { timeIntervalSince1970 * 1000 }
}
