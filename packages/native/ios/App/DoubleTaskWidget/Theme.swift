import SwiftUI

enum Who {
    case me, buddy
}

/// The app's palette (packages/web/src/styles.css), converted from OKLCH to sRGB.
enum Palette {
    static let background = adaptive(light: 0xFFFFFF, dark: 0x16161E)

    /// Heatmap ramps, mixed in OKLab from each person's color toward the empty cell — as `heatColor` does on the web.
    private static let ramps: [Who: (light: [UInt32], dark: [UInt32])] = [
        .me: (
            light: [0xE7E7ED, 0xC9C9F0, 0xABA9F2, 0x8D85F1, 0x6E53ED],
            dark: [0x23232B, 0x393955, 0x535084, 0x706ABC, 0x968BFF]
        ),
        .buddy: (
            light: [0xE7E7ED, 0xECCDC7, 0xEEB2A0, 0xED9274, 0xE9693A],
            dark: [0x23232B, 0x4E3937, 0x7D5143, 0xB46B4D, 0xFA8C58]
        ),
    ]

    static func color(_ who: Who) -> Color { heat(who, level: 4) }

    static func heat(_ who: Who, level: Int) -> Color {
        let ramp = ramps[who]!
        let i = max(0, min(4, level))
        return adaptive(light: ramp.light[i], dark: ramp.dark[i])
    }

    /// 0 = nothing planned, 1 = planned but nothing done, … 4 = every planned task done. Same as `levelOf` on the web.
    static func level(_ day: WidgetData.Day?) -> Int {
        guard let day, day.planned > 0 else { return 0 }
        let ratio = Double(day.done) / Double(day.planned)
        if ratio >= 1 { return 4 }
        if ratio >= 0.5 { return 3 }
        if ratio > 0 { return 2 }
        return 1
    }

    private static func adaptive(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
}

private extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

/// Streak count with a flame, like `StreakFlame` in the app.
struct StreakLabel: View {
    let count: Int

    var body: some View {
        HStack(spacing: 2) {
            Image(systemName: "flame.fill").foregroundStyle(count > 0 ? .orange : .secondary)
            Text("\(count)").monospacedDigit()
        }
        .font(.caption.weight(.semibold))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(count)-day streak")
    }
}

/// Shown instead of the data when there's nothing to show.
struct MessageView: View {
    let state: WidgetState

    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: icon).font(.title2).foregroundStyle(Palette.color(.me))
            Text(message).font(.caption).multilineTextAlignment(.center).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var icon: String {
        if case .signedOut = state { return "person.crop.circle.badge.questionmark" }
        return "wifi.exclamationmark"
    }

    private var message: String {
        if case .signedOut = state { return "Open DoubleTask and sign in to see your progress." }
        return "Couldn't load your progress. We'll try again soon."
    }
}

/// Small "Offline" marker when showing a cached response.
struct StaleBadge: View {
    var body: some View {
        Image(systemName: "icloud.slash")
            .font(.caption2)
            .foregroundStyle(.secondary)
            .accessibilityLabel("Offline — showing your last update")
    }
}
