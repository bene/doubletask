import SwiftUI
import UIKit

/// Whose side of the pair something belongs to. Each side has its own color everywhere.
nonisolated enum Who: String, Codable, Hashable, Sendable {
    case me, buddy
}

/// The app's palette (packages/web/src/styles.css), converted from OKLCH to sRGB.
nonisolated enum Palette {
    /// Violet: you.
    static let accent = adaptive(light: 0x6E53ED, dark: 0x968BFF)
    /// Coral: your buddy. Always shown next to their name, never on its own.
    static let buddy = adaptive(light: 0xE9693A, dark: 0xFA8C58)
    /// Streaks.
    static let flame = adaptive(light: 0xF77200, dark: 0xFF992B)

    static let background = adaptive(light: 0xF7F6FC, dark: 0x0F0D17)
    /// Cards and list rows on top of `background`.
    static let surface = adaptive(light: 0xFFFFFF, dark: 0x1B1925)
    /// Wells inside a card: chips, input fields, empty states.
    static let surfaceSecondary = adaptive(light: 0xF0EEF8, dark: 0x25222F)

    /// Heatmap ramps, mixed in OKLab from each person's color toward the empty cell, as `heatColor` does on the web.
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

    static func color(_ who: Who) -> Color { who == .me ? accent : buddy }

    /// A light wash of the person's color, for backgrounds behind their content.
    static func soft(_ who: Who) -> Color { color(who).opacity(0.14) }

    static func heat(_ who: Who, level: Int) -> Color {
        let ramp = ramps[who]!
        let i = max(0, min(4, level))
        return adaptive(light: ramp.light[i], dark: ramp.dark[i])
    }

    /// 0 = nothing planned, 1 = planned but nothing done, … 4 = every planned task done. Same as `levelOf` on the web.
    static func level(planned: Int, done: Int) -> Int {
        guard planned > 0 else { return 0 }
        let ratio = Double(done) / Double(planned)
        if ratio >= 1 { return 4 }
        if ratio >= 0.5 { return 3 }
        if ratio > 0 { return 2 }
        return 1
    }

    /// The logo's two circles.
    static let logoViolet = [Color(hex: 0x8B6CFF), Color(hex: 0x5B34F0)]
    static let logoCoral = [Color(hex: 0xFFAB7A), Color(hex: 0xFF7442)]

    private static func adaptive(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
}

nonisolated extension Color {
    init(hex: UInt32) {
        self.init(UIColor(hex: hex))
    }
}

nonisolated extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

// MARK: - Type

/// Plus Jakarta Sans, the brand typeface, for headings and big numbers. Body text stays in SF Pro.
/// Sizes follow Dynamic Type through `relativeTo`.
nonisolated enum BrandFont {
    enum Weight: String {
        case semibold = "PlusJakartaSans-SemiBold"
        case bold = "PlusJakartaSans-Bold"
        case extraBold = "PlusJakartaSans-ExtraBold"
    }

    static func font(_ size: CGFloat, _ weight: Weight = .bold, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(weight.rawValue, size: size, relativeTo: style)
    }

    /// For UIKit chrome (navigation bar titles).
    static func uiFont(_ size: CGFloat, _ weight: Weight, relativeTo style: UIFont.TextStyle) -> UIFont {
        let base = UIFont(name: weight.rawValue, size: size) ?? .systemFont(ofSize: size, weight: .bold)
        return UIFontMetrics(forTextStyle: style).scaledFont(for: base)
    }
}

extension Font {
    static func brand(_ size: CGFloat, _ weight: BrandFont.Weight = .bold, relativeTo style: Font.TextStyle = .body) -> Font {
        BrandFont.font(size, weight, relativeTo: style)
    }

    /// Screen and card headings.
    static let brandTitle = brand(28, .extraBold, relativeTo: .title)
    static let brandTitle2 = brand(22, .extraBold, relativeTo: .title2)
    static let brandTitle3 = brand(19, .bold, relativeTo: .title3)
    static let brandHeadline = brand(17, .bold, relativeTo: .headline)
}
