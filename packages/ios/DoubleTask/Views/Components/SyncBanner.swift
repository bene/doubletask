import SwiftUI

/// While the server can't be reached, or changes are waiting to be sent: what happens to your changes.
/// Show it where `model.showsSyncBanner` says so.
struct SyncBanner: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let waiting = model.outbox.count
        if model.isOffline {
            Banner(
                systemImage: "wifi.slash",
                title: "You're offline",
                message: waiting > 0
                    ? "\(Format.plural(waiting, "change")) will sync when you're back online."
                    : "Keep going: changes you make sync when you're back online.",
                tint: .secondary
            ) { EmptyView() }
            .accessibilityElement(children: .combine)
        } else {
            Banner(
                systemImage: "exclamationmark.arrow.triangle.2.circlepath",
                title: "\(Format.plural(waiting, "change")) not synced yet",
                message: "DoubleTask couldn't save \(waiting == 1 ? "it" : "them") just now and will try again.",
                tint: .orange
            ) {
                Button("Retry") { model.flush() }
                    .buttonStyle(.glass)
            }
        }
    }
}
