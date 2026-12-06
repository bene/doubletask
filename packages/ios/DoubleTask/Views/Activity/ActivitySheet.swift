import SwiftUI

/// Everything your buddy did that concerns you, newest first, grouped by day.
struct ActivitySheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    /// For "5 minutes ago".
    @State private var now = Date.now

    var body: some View {
        NavigationStack {
            Group {
                if !model.activityLoaded && model.activity.isEmpty {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if model.activity.isEmpty {
                    ContentUnavailableView(
                        "Nothing yet",
                        systemImage: "bell.slash",
                        description: Text("When your buddy starts or finishes a task, it shows up here.")
                    )
                } else {
                    List {
                        ForEach(groups, id: \.title) { group in
                            Section(group.title) {
                                ForEach(group.items) { item in
                                    ActivityRow(item: item, now: now)
                                }
                            }
                        }
                    }
                }
            }
            .appBackground()
            .navigationTitle("Activity")
            .navigationBarTitleDisplayMode(.inline)
            .refreshable { await model.loadActivity() }
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done", systemImage: "checkmark") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Palette.background)
        .task { await model.loadActivity() }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(30))
                now = .now
            }
        }
    }

    private var groups: [(title: String, items: [ActivityItem])] {
        let calendar = Calendar.current
        var result: [(title: String, items: [ActivityItem])] = []
        for item in model.activity {
            let date = Date(timeIntervalSince1970: item.createdAt / 1000)
            let title: String
            if calendar.isDateInToday(date) {
                title = "Today"
            } else if calendar.isDateInYesterday(date) {
                title = "Yesterday"
            } else {
                title = date.formatted(.dateTime.weekday(.wide).month().day())
            }
            if result.last?.title == title {
                result[result.count - 1].items.append(item)
            } else {
                result.append((title, [item]))
            }
        }
        return result
    }
}

private struct ActivityRow: View {
    @Environment(AppModel.self) private var model
    let item: ActivityItem
    let now: Date

    var body: some View {
        let copy = item.copy
        HStack(alignment: .top, spacing: 12) {
            Text(copy.icon)
                .font(.title3)
                .frame(width: 40, height: 40)
                .background(item.read ? Palette.surfaceSecondary : Palette.soft(.buddy), in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(copy.title).font(.subheadline.weight(.semibold))
                Text(copy.body).font(.footnote).foregroundStyle(.secondary)
                Text(Format.relative(item.createdAt, now: now)).font(.caption).foregroundStyle(.tertiary)
            }
            Spacer(minLength: 0)
            if !item.read {
                Circle()
                    .fill(Palette.buddy)
                    .frame(width: 9, height: 9)
                    .padding(.top, 6)
                    .accessibilityLabel("Unread")
            }
        }
        .padding(.vertical, 3)
        .listRowBackground(Palette.surface)
        .accessibilityElement(children: .combine)
        .swipeActions(edge: .leading) {
            if item.isCheerable {
                let emoji = item.type == .taskStarted ? "💪" : "👏"
                Button("Send \(emoji)") {
                    model.cheer(emoji, taskId: nil)
                }
                .tint(Palette.buddy)
            }
        }
    }
}
