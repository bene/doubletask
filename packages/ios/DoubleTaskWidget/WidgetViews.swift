import SwiftUI
import WidgetKit

/// Streak count with a flame, like the app's streak badge.
struct StreakLabel: View {
    let count: Int

    var body: some View {
        HStack(spacing: 2) {
            Image(systemName: "flame.fill").foregroundStyle(count > 0 ? Palette.flame : .secondary)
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
        VStack(spacing: 8) {
            LogoMark().frame(width: 34, height: 34)
            Text(message).font(.caption).multilineTextAlignment(.center).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var message: String {
        if case .signedOut = state { return "Open DoubleTask and sign in to see your progress." }
        return "Couldn't load your progress. We'll try again soon."
    }
}

/// Small "offline" marker when showing a cached response.
struct StaleBadge: View {
    var body: some View {
        Image(systemName: "icloud.slash")
            .font(.caption2)
            .foregroundStyle(.secondary)
            .accessibilityLabel("Offline — showing your last update")
    }
}
