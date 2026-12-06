import ActivityKit
import SwiftUI
import WidgetKit

/// Lock Screen and Dynamic Island timer for the task you're working on, with your buddy alongside.
struct FocusLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: FocusActivityAttributes.self) { context in
            LockScreenView(state: context.state)
                .padding(16)
                .activityBackgroundTint(Palette.surface.opacity(0.85))
                .activitySystemActionForegroundColor(Palette.accent)
                .widgetURL(URL(string: "doubletask://focus"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label {
                        Text("You're on").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    } icon: {
                        Image(systemName: "play.fill").foregroundStyle(Palette.accent)
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    ElapsedTimer(since: context.state.startedAt)
                        .font(.brand(17, .extraBold, relativeTo: .headline))
                        .foregroundStyle(Palette.accent)
                        .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.taskTitle)
                        .font(.brand(16, .bold, relativeTo: .headline))
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack {
                        BuddyLine(state: context.state)
                        Spacer(minLength: 8)
                        Text("\(context.state.done)/\(context.state.total) done")
                            .font(.caption.weight(.semibold))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(systemName: "play.fill").foregroundStyle(Palette.accent)
            } compactTrailing: {
                ElapsedTimer(since: context.state.startedAt)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Palette.accent)
                    .frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "timer").foregroundStyle(Palette.accent)
            }
            .widgetURL(URL(string: "doubletask://focus"))
            .keylineTint(Palette.accent)
        }
    }
}

/// Counts up from `since`, updated by the system every second.
private struct ElapsedTimer: View {
    let since: Date

    var body: some View {
        Text(timerInterval: since...Date.distantFuture, countsDown: false)
            .monospacedDigit()
            .multilineTextAlignment(.trailing)
    }
}

private struct BuddyLine: View {
    let state: FocusActivityAttributes.ContentState

    var body: some View {
        if let name = state.buddyName {
            HStack(spacing: 6) {
                Circle().fill(Palette.buddy).frame(width: 7, height: 7)
                if let task = state.buddyTask {
                    Text("\(name) is on \(Text(task).fontWeight(.semibold))").lineLimit(1)
                } else {
                    Text("\(name) is taking a break").lineLimit(1)
                }
            }
            .font(.caption)
            .foregroundStyle(.secondary)
        }
    }
}

private struct LockScreenView: View {
    let state: FocusActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("You're on").font(.caption.weight(.semibold)).foregroundStyle(Palette.accent)
                    Text(state.taskTitle)
                        .font(.brand(18, .extraBold, relativeTo: .headline))
                        .lineLimit(2)
                }
                Spacer(minLength: 12)
                ElapsedTimer(since: state.startedAt)
                    .font(.brand(28, .extraBold, relativeTo: .title))
                    .frame(maxWidth: 120, alignment: .trailing)
            }
            HStack {
                BuddyLine(state: state)
                Spacer(minLength: 8)
                ProgressRing(progress: state.total > 0 ? Double(state.done) / Double(state.total) : 0, who: .me, lineWidth: 3)
                    .frame(width: 18, height: 18)
                Text("\(state.done)/\(state.total)")
                    .font(.caption.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
            }
        }
    }
}

#Preview("Lock Screen", as: .content, using: FocusActivityAttributes(taskId: "preview")) {
    FocusLiveActivity()
} contentStates: {
    FocusActivityAttributes.ContentState(
        taskTitle: "Write the project update", startedAt: .now.addingTimeInterval(-754), done: 2, total: 5,
        buddyName: "Sam", buddyTask: "Inbox zero", buddyStartedAt: .now.addingTimeInterval(-300)
    )
}
